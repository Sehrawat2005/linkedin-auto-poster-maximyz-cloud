const FEED_URL = "https://aws.amazon.com/about-aws/whats-new/recent/feed/";

function decodeEntities(str) {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function stripTags(html) {
  // Entities must be decoded first - the feed's tags arrive escaped (&lt;p&gt;),
  // so stripping tags before decoding leaves the decoded tags behind untouched.
  return decodeEntities(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, tag) {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return match ? match[1] : "";
}

// Official AWS "What's New" RSS feed - real launches/updates straight from AWS,
// not just whatever Hacker News happens to have indexed under "AWS" (which skews
// toward third-party blog posts/opinion pieces, not actual product announcements).
// This is the primary source for AWS-priority posts; see discoverTopic.js for the
// Hacker News fallback used if this feed is unreachable or has nothing fresh.
async function fetchRecentAnnouncements(windowSeconds) {
  const res = await fetch(FEED_URL);
  if (!res.ok) throw new Error(`AWS What's New feed error ${res.status}`);
  const xml = await res.text();

  const since = windowSeconds ? Date.now() - windowSeconds * 1000 : null;
  const items = xml
    .split("<item>")
    .slice(1)
    .map((block) => block.split("</item>")[0]);

  return items
    .map((block) => {
      const title = decodeEntities(extractTag(block, "title")).trim();
      const url = extractTag(block, "link").trim();
      const pubDateRaw = extractTag(block, "pubDate").trim();
      const pubDate = pubDateRaw ? new Date(pubDateRaw) : null;
      const summary = stripTags(extractTag(block, "description")).slice(0, 400);
      const guid = extractTag(block, "guid").replace(/<[^>]*>/g, "").trim();
      return { title, url, pubDate, summary, objectID: guid || url };
    })
    .filter((item) => item.title && (!since || !item.pubDate || item.pubDate.getTime() >= since));
}

module.exports = { fetchRecentAnnouncements };
