const { searchStories } = require("./hackerNews");
const { fetchRecentAnnouncements } = require("./awsWhatsNew");
const { formatPoolForCategory } = require("./hashtagPool");

const GROQ_MODEL = "openai/gpt-oss-120b";

// Fresh AWS news always wins - checked first, ahead of the case-study rotation
// below. Short window on purpose: this is supposed to be genuinely new, not a
// month-old story resurfacing.
const AWS_QUERY = "AWS";
const AWS_WINDOW_SECONDS = 3 * 24 * 3600;

// Case studies rotate across these industries so the page doesn't read as
// AWS-only or stuck on one vertical. See pickIndustry() for the no-more-than-2-
// in-a-row rule.
const CASE_STUDY_INDUSTRIES = [
  "e-commerce & retail",
  "healthcare",
  "financial services & fintech",
  "manufacturing",
  "logistics & supply chain",
  "real estate & property management",
  "education & e-learning",
  "hospitality & travel",
  "legal services",
  "media & entertainment",
  "professional services & consulting",
  "startups & SaaS",
];

// Official AWS announcements are tried first - real launches, straight from AWS,
// which is what "trending AWS news" on an official AWS Partner page should
// actually mean. Hacker News is only a fallback for if that feed is down or has
// nothing fresh in the window.
async function discoverAwsCandidates(usedObjectIds = []) {
  try {
    const official = await fetchRecentAnnouncements(AWS_WINDOW_SECONDS);
    const fresh = official.filter((h) => !usedObjectIds.includes(h.objectID));
    if (fresh.length > 0) return fresh;
  } catch (err) {
    console.warn(`AWS What's New feed failed (continuing): ${err.message}`);
  }

  try {
    const hits = await searchStories(AWS_QUERY, { windowSeconds: AWS_WINDOW_SECONDS, hitsPerPage: 8 });
    return hits.filter((h) => !usedObjectIds.includes(h.objectID));
  } catch (err) {
    console.warn(`Hacker News AWS search failed (continuing): ${err.message}`);
    return [];
  }
}

// Blocks an industry only once it's run twice in a row, and otherwise prefers
// whichever industries haven't come up recently - keeps the page from reading
// as fixated on one vertical without ever hard-banning a repeat.
function pickIndustry(usedIndustries = []) {
  const last = usedIndustries[usedIndustries.length - 1];
  const secondLast = usedIndustries[usedIndustries.length - 2];
  const blocked = last && last === secondLast ? last : null;

  const pool = CASE_STUDY_INDUSTRIES.filter((i) => i !== blocked);
  const recent = new Set(usedIndustries.slice(-(CASE_STUDY_INDUSTRIES.length - 1)));
  const fresh = pool.filter((i) => !recent.has(i));

  const choices = fresh.length ? fresh : pool;
  return choices[Math.floor(Math.random() * choices.length)];
}

function extractJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error(`Could not parse JSON from model output: ${text}`);
  }
}

const POST_STRUCTURE = `- Line 1: a short, punchy hook (under 12 words) that makes someone stop scrolling - a bold claim, a surprising detail, or a direct question. No generic openers like "In today's world". Wrap the whole hook in double asterisks, e.g. **Your hook here** - this is a special marker our system converts to real bold text, it is not markdown.
- Blank line after the hook.
- Body: 3-5 points, each its own short paragraph (1-2 sentences, short lines), each starting with a plain hyphen "-" (ASCII character, not an arrow or bullet symbol). Wrap 3-5 of the single most important words or short phrases across the body (a number, a product/tool name, the key insight) in double asterisks the same way, e.g. **this one thing**. Be selective - never wrap a whole sentence, only the words that matter most.
- Blank line between every paragraph - lots of white space, nothing longer than 2 sentences in a row.
- Closing line: one short line with a clear takeaway or a genuine question to invite comments.
- This is an official AWS Partner company page, not a personal account - readers who find this valuable should want to follow the page or reach out. Make the practical value of working with Maximyz Cloud clear somewhere in the post (without a hard sell or a generic "DM us!" line), and naturally work in a mention of Maximyz Cloud with a pointer to learn more at https://maximyzcloud.com - doesn't need to be the literal last line, just somewhere it reads naturally.
- Blank line, then 5-6 lowercase hashtags on their own line. Draw them primarily from the hashtag pool provided above - pick 2-3 from "broad" and 2-3 from "niche". You may swap in at most one highly specific hashtag outside the pool if it's a perfect fit for this exact topic. Vary your picks across posts instead of defaulting to the same set every time.
- Plain text only otherwise - no other markdown, no headers. Never use double asterisks anywhere except the bold hook/keywords described above (not around hashtags, not elsewhere).
- 180-280 words total, excluding hashtags.`;

function hashtagBlocks(category, usedHashtags = []) {
  const pool = formatPoolForCategory(category);
  const poolBlock = pool ? `\n\nHashtag pool for this category (broad = high-traffic, niche = more specific/less competition):\n${pool}` : "";
  const avoidBlock = usedHashtags.length
    ? `\n\nYou've used these hashtags recently - don't just default to the same 5-6 again. Pick a genuinely different mix this time (a couple of repeats are fine if they're truly the best fit, but vary it):\n${[
        ...new Set(usedHashtags),
      ]
        .slice(-25)
        .join(" ")}`
    : "";
  return `${poolBlock}${avoidBlock}`;
}

const VOICE = `Voice: write as the Maximyz Cloud company page, not as an individual - use "we"/"our", not "I". Confident and specific, not a corporate press release. No buzzwords like "synergy", "leverage", "unlock", "game-changer".`;

// Groq occasionally fails to produce valid JSON on a given attempt (rejected
// with json_validate_failed) - a one-off generation hiccup, not a real error,
// so retry once with a fresh generation before giving up.
async function callGroqJson(prompt, groqKey) {
  let lastErr;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
          // gpt-oss models spend tokens on hidden reasoning before the visible
          // answer - at the default "medium" effort that can eat the whole budget
          // before the model even starts the JSON, which Groq reports as
          // json_validate_failed ("max completion tokens reached"). Lowering
          // effort and raising the ceiling leaves enough room for the full post.
          reasoning_effort: "low",
          max_completion_tokens: 3000,
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Groq API error ${res.status}: ${body}`);
      }

      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error(`Groq returned no content: ${JSON.stringify(data)}`);

      return extractJson(content);
    } catch (err) {
      lastErr = err;
      console.warn(`Generation attempt ${attempt}/2 failed: ${err.message}`);
    }
  }
  throw lastErr;
}

async function generateAwsPost({ candidates, usedTopics = [], usedHashtags = [], groqKey }) {
  const candidateList = candidates
    .slice(0, 8)
    .map((c, i) => `${i + 1}. ${c.title}${c.summary ? ` — ${c.summary}` : ""}`)
    .join("\n");
  const avoidBlock = usedTopics.length
    ? `\n\nDo not repeat or closely resemble any of these topics already covered recently:\n${usedTopics
        .slice(-15)
        .map((t) => `- ${t}`)
        .join("\n")}`
    : "";

  const prompt = `You write LinkedIn posts for Maximyz Cloud's company page. Maximyz Cloud provides AWS/cloud engineering, custom software development, and digital solutions to businesses.

Here are real, recent official AWS announcements (title — summary):
${candidateList}

Pick exactly ONE - prioritize whichever is genuinely the most significant or exciting for a business/technical audience (a major new capability, a notable price/performance jump, a new service), not just whichever is easiest to write about. Give Maximyz Cloud's own practical take on it - what it actually means for businesses using AWS, not just a restatement of the announcement.${avoidBlock}${hashtagBlocks("AWS", usedHashtags)}

Respond with ONLY a JSON object (no markdown fences, no extra commentary) with exactly these keys:
{
  "topic": "a short description of the specific topic/angle you chose",
  "sourceIndex": the integer number from the list above you chose,
  "post": "the full LinkedIn post text"
}

The "post" value must follow this structure:
${POST_STRUCTURE}

${VOICE}`;

  const parsed = await callGroqJson(prompt, groqKey);
  const chosen = parsed.sourceIndex && candidates[parsed.sourceIndex - 1] ? candidates[parsed.sourceIndex - 1] : null;

  return {
    topic: parsed.topic,
    category: "AWS",
    industry: null,
    sourceTitle: chosen ? chosen.title : null,
    sourceUrl: chosen ? chosen.url : null,
    sourceObjectId: chosen ? chosen.objectID : null,
    postText: parsed.post,
  };
}

async function generateCaseStudyPost({ industry, usedTopics = [], usedHashtags = [], groqKey }) {
  const avoidBlock = usedTopics.length
    ? `\n\nDo not repeat or closely resemble any of these topics already covered recently:\n${usedTopics
        .slice(-15)
        .map((t) => `- ${t}`)
        .join("\n")}`
    : "";

  const prompt = `You write LinkedIn posts for Maximyz Cloud's company page. Maximyz Cloud provides AWS/cloud engineering, custom software development, and digital solutions to businesses.

Write a case-study-style post about the ${industry} industry: a common, realistic operational or technology problem businesses in this space face, and how modern cloud infrastructure, AWS, custom software, or digital transformation (the kind of work Maximyz Cloud does) solves it.

Important: this is an illustrative industry insight, not a real client case study. Do not name a real company, and do not invent specific statistics presented as audited fact - phrase outcomes as typical/plausible patterns ("a change like this can cut manual reporting time dramatically"), not as a verified real result with a client name attached.${avoidBlock}${hashtagBlocks(industry, usedHashtags)}

Respond with ONLY a JSON object (no markdown fences, no extra commentary) with exactly these keys:
{
  "topic": "a short description of the specific angle/problem you chose",
  "post": "the full LinkedIn post text"
}

The "post" value must follow this structure:
${POST_STRUCTURE}

${VOICE}`;

  const parsed = await callGroqJson(prompt, groqKey);

  return {
    topic: parsed.topic,
    category: industry,
    industry,
    sourceTitle: null,
    sourceUrl: null,
    sourceObjectId: null,
    postText: parsed.post,
  };
}

module.exports = {
  CASE_STUDY_INDUSTRIES,
  discoverAwsCandidates,
  pickIndustry,
  generateAwsPost,
  generateCaseStudyPost,
};
