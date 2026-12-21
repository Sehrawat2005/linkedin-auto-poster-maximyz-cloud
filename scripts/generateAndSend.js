const fs = require("fs");
const path = require("path");
const { generatePost } = require("./generatePost");
const { getTrendingContext } = require("./fetchTrendingContext");
const { discoverAwsCandidates, generateAwsPost, pickIndustry, generateCaseStudyPost } = require("./discoverTopic");
const { sendDraftForReview } = require("./sendDraft");

const PENDING_PATH = path.join(__dirname, "..", "pending.json");
const HISTORY_PATH = path.join(__dirname, "..", "history.json");

function loadHistory() {
  const history = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
  history.usedIndustries = history.usedIndustries || [];
  return history;
}

// Hashtags always sit on their own line at the end of the post - pull them from
// there rather than scanning the whole text, so a stray "#1" in a body point
// about e.g. pricing tiers doesn't get mistaken for a hashtag.
function extractHashtags(postText) {
  const lastLine = postText.trim().split("\n").pop() || "";
  return (lastLine.match(/#[a-z0-9_]+/gi) || []).map((h) => h.toLowerCase());
}

function recordHistory({ topic, sourceObjectId, industry, postText }) {
  const history = loadHistory();
  if (sourceObjectId) {
    history.usedObjectIds = [...(history.usedObjectIds || []), sourceObjectId].slice(-100);
  }
  history.usedTopics = [...(history.usedTopics || []), topic].slice(-40);
  if (industry) {
    history.usedIndustries = [...history.usedIndustries, industry].slice(-20);
  }
  const newHashtags = postText ? extractHashtags(postText) : [];
  if (newHashtags.length) {
    history.usedHashtags = [...(history.usedHashtags || []), ...newHashtags].slice(-60);
  }
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2) + "\n");
}

// AWS news takes priority whenever something fresh and unused turns up; otherwise
// this rotates through a case-study-style post for one of the business industries
// (never the same industry a 3rd post in a row - see pickIndustry in discoverTopic.js).
async function generateDiscoveryDraft({ groqKey, pollinationsKey, botToken, chatId, pending }) {
  const history = loadHistory();
  const awsCandidates = await discoverAwsCandidates(history.usedObjectIds || []);

  let result;
  if (awsCandidates.length > 0) {
    result = await generateAwsPost({
      candidates: awsCandidates,
      usedTopics: history.usedTopics || [],
      usedHashtags: history.usedHashtags || [],
      groqKey,
    });
    console.log(`AWS priority topic: "${result.topic}" (from: ${result.sourceTitle})`);
  } else {
    const industry = pickIndustry(history.usedIndustries);
    result = await generateCaseStudyPost({
      industry,
      usedTopics: history.usedTopics || [],
      usedHashtags: history.usedHashtags || [],
      groqKey,
    });
    console.log(`Case-study topic (${industry}): "${result.topic}"`);
  }

  await sendDraftForReview({
    ...result,
    source: "discovery",
    botToken,
    chatId,
    pending,
    groqKey,
    pollinationsKey,
    usedHashtags: history.usedHashtags || [],
  });
  // pending.postText is the final sanitized text (bold applied, website link
  // and hashtags guaranteed) - using that instead of result.postText ensures
  // any fallback hashtags ensureHashtags() had to add still get recorded.
  recordHistory({ topic: result.topic, sourceObjectId: result.sourceObjectId, industry: result.industry, postText: pending.postText });
}

async function generateCustomDraft({ topic, groqKey, pollinationsKey, botToken, chatId, pending }) {
  console.log(`Generating post for custom topic: "${topic}"`);
  const history = loadHistory();
  const headlines = await getTrendingContext(topic);
  const postText = await generatePost(topic, groqKey, headlines, history.usedHashtags || []);

  await sendDraftForReview({
    topic,
    category: null,
    sourceTitle: null,
    sourceUrl: null,
    sourceObjectId: null,
    postText,
    source: "custom",
    botToken,
    chatId,
    pending,
    groqKey,
    pollinationsKey,
    usedHashtags: history.usedHashtags || [],
  });

  recordHistory({ topic, sourceObjectId: null, postText: pending.postText });
}

async function main() {
  const groqKey = process.env.GROQ_API_KEY;
  const pollinationsKey = process.env.POLLINATIONS_API_KEY;
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!groqKey) throw new Error("Missing GROQ_API_KEY env var");
  if (!botToken) throw new Error("Missing TELEGRAM_BOT_TOKEN env var");
  if (!chatId) throw new Error("Missing TELEGRAM_CHAT_ID env var");

  const pending = JSON.parse(fs.readFileSync(PENDING_PATH, "utf8"));
  if (pending.status === "awaiting_review") {
    console.log("A draft is already awaiting your review on Telegram - skipping new generation.");
    return;
  }

  await generateDiscoveryDraft({ groqKey, pollinationsKey, botToken, chatId, pending });
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { generateDiscoveryDraft, generateCustomDraft };
