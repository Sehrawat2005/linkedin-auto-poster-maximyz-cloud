const WEBSITE_URL = "https://maximyzcloud.com";

// The model is asked to work the link in naturally, but this is the guarantee -
// every post that goes out carries the link regardless of whether it remembered.
function ensureWebsiteLink(postText) {
  if (postText.toLowerCase().includes("maximyzcloud.com")) return postText;

  const cta = `Learn more about how Maximyz Cloud can help: ${WEBSITE_URL}`;
  const lines = postText.split("\n");
  const hashtagLineIndex = lines.findIndex((l) => /^#\w+/.test(l.trim()));

  if (hashtagLineIndex === -1) return `${postText}\n\n${cta}`;

  lines.splice(hashtagLineIndex, 0, cta, "");
  return lines.join("\n");
}

module.exports = { WEBSITE_URL, ensureWebsiteLink };
