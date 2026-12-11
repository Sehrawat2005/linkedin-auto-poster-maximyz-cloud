const { formatAllPoolsForPrompt } = require("./hashtagPool");

const GROQ_MODEL = "openai/gpt-oss-120b";

async function generatePost(topic, apiKey, headlines = [], usedHashtags = []) {
  const contextBlock = headlines.length
    ? `\n\nFor grounding, here are a few recent real headlines from this space (use them for inspiration or context if relevant, don't just restate them, and don't invent facts beyond what's reasonable):\n${headlines.map((h) => `- ${h}`).join("\n")}`
    : "";

  const hashtagPoolBlock = `\n\nHashtag pool, by category (broad = high-traffic, niche = more specific/less competition) - pick whichever category's pool fits this topic best:\n${formatAllPoolsForPrompt()}`;

  const hashtagAvoidBlock = usedHashtags.length
    ? `\n\nYou've used these hashtags recently - don't just default to the same 5-6 again. Pick a genuinely different mix this time (a couple of repeats are fine if they're truly the best fit, but vary it):\n${[
        ...new Set(usedHashtags),
      ]
        .slice(-25)
        .join(" ")}`
    : "";

  const prompt = `Write a LinkedIn post for Maximyz Cloud's company page about this topic: "${topic}"${contextBlock}${hashtagPoolBlock}${hashtagAvoidBlock}

Structure it like a high-performing LinkedIn post, not a plain paragraph dump:
- Line 1: a short, punchy hook (under 12 words) that makes someone stop scrolling - a bold claim, a surprising detail, or a direct question. No generic openers like "In today's world" or "Let's talk about". Wrap the whole hook in double asterisks, e.g. **Your hook here** - this is a special marker our system converts to real bold text, it is not markdown.
- Blank line after the hook.
- Body: 3-5 points, each its own short paragraph (1-2 sentences, short lines). Start each one with a plain hyphen "-" (ASCII character, not an arrow or bullet symbol) so it scans as a list, not a wall of text. Wrap 3-5 of the single most important words or short phrases across the body (a number, a product/tool name, the key insight) in double asterisks the same way, e.g. **this one thing**. Be selective - never wrap a whole sentence, only the words that matter most.
- Blank line between every paragraph - lots of white space, nothing longer than 2 sentences in a row.
- Closing line: one short line that gives a clear takeaway or asks a genuine question to invite comments.
- Naturally work in a mention of Maximyz Cloud and a pointer to learn more at https://maximyzcloud.com.
- Blank line, then 5-6 lowercase hashtags on their own line. Draw them primarily from the hashtag pool above, for whichever category fits this topic best - pick 2-3 from "broad" and 2-3 from "niche". You may swap in at most one highly specific hashtag outside the pool if it's a perfect fit. Vary your picks across posts instead of defaulting to the same set every time.

Voice:
- Write as the Maximyz Cloud company page, not as an individual - use "we"/"our", not "I". Confident and specific, not a corporate press release or a motivational poster. No buzzwords like "synergy", "leverage", "unlock", "game-changer".
- 180-280 words total, excluding hashtags. Use the extra room for a real example, a concrete number, or a bit more depth on each point - don't just pad with filler.
- Plain text only otherwise - no other markdown, no headers. Never use double asterisks anywhere except the bold hook/keywords described above (not around hashtags, not elsewhere).
- Do not include any preamble like "Here's a post:" - output only the post text itself.`;

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [{ role: "user", content: prompt }],
      // See discoverTopic.js - keeps gpt-oss's hidden reasoning from eating the
      // token budget the actual post needs.
      reasoning_effort: "low",
      max_completion_tokens: 3000,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Groq API error ${res.status}: ${body}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error(`Groq returned no text: ${JSON.stringify(data)}`);
  }

  return text.trim();
}

module.exports = { generatePost };
