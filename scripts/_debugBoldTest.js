// Throwaway diagnostic - NOT part of the app. Creates LinkedIn posts in
// DRAFT state (never visible on the public feed) to find out exactly what
// LinkedIn's API does with bold-Unicode text and hashtags, since the live
// post that broke was deleted before we could inspect it.
const { toBoldUnicode } = require("./boldText");

const LINKEDIN_VERSION = "202610";

async function createDraft(accessToken, authorUrn, text) {
  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
      "LinkedIn-Version": LINKEDIN_VERSION,
    },
    body: JSON.stringify({
      author: authorUrn,
      commentary: text,
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: "DRAFT",
      isReshareDisabledByAuthor: false,
    }),
  });
  if (!res.ok) throw new Error(`Create draft failed: ${res.status} ${await res.text()}`);
  return res.headers.get("x-restli-id");
}

async function fetchPost(accessToken, postId) {
  const res = await fetch(`https://api.linkedin.com/rest/posts/${encodeURIComponent(postId)}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-Restli-Protocol-Version": "2.0.0",
      "LinkedIn-Version": LINKEDIN_VERSION,
    },
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} ${body}`);
  return JSON.parse(body);
}

async function deletePost(accessToken, postId) {
  const res = await fetch(`https://api.linkedin.com/rest/posts/${encodeURIComponent(postId)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-Restli-Protocol-Version": "2.0.0",
      "LinkedIn-Version": LINKEDIN_VERSION,
    },
  });
  console.log(`  delete status: ${res.status}`);
}

async function runCase(label, accessToken, authorUrn, text) {
  console.log(`\n=== ${label} ===`);
  console.log("--- input ---");
  console.log(text);
  console.log(`--- input length (JS UTF-16 units): ${text.length} ---`);

  const postId = await createDraft(accessToken, authorUrn, text);
  console.log(`created: ${postId}`);

  const fetched = await fetchPost(accessToken, postId);
  const storedText = fetched.commentary;
  console.log("--- stored commentary (as returned by GET) ---");
  console.log(storedText);
  console.log(`--- stored length: ${storedText ? storedText.length : "N/A"} ---`);
  console.log(`--- MATCHES INPUT EXACTLY: ${storedText === text} ---`);

  await deletePost(accessToken, postId);
}

async function main() {
  const accessToken = process.env.LINKEDIN_ACCESS_TOKEN;
  const orgId = process.env.LINKEDIN_ORG_ID;
  const authorUrn = `urn:li:organization:${orgId}`;

  const boldHeadline = toBoldUnicode("Ready to supercharge AI workloads in new regions?");
  const boldKeyword = toBoldUnicode("G7 instances");

  const withBoldAndHashtags = `${boldHeadline}\n\n- ${boldKeyword} with NVIDIA RTX PRO 4500 GPUs are now live in multiple regions, delivering much faster inference than before.\n\n- For latency-sensitive workloads, hosting inference closer to end users cuts round-trip time.\n\n- The upgraded ${toBoldUnicode("graphics performance")} enables more complex visual AI without over-provisioning.\n\nWhat would you build with it?\n\n#aws\n#cloudcomputing\n#ec2\n#cloudnative\n#devops\n#ai`;

  const plainWithHashtags = withBoldAndHashtags
    .replace(boldHeadline, "Ready to supercharge AI workloads in new regions?")
    .replace(boldKeyword, "G7 instances")
    .replace(toBoldUnicode("graphics performance"), "graphics performance");

  const boldNoHashtags = withBoldAndHashtags.split("\n\n#")[0];

  await runCase("CASE 1: bold Unicode + hashtags (reproduces the broken post)", accessToken, authorUrn, withBoldAndHashtags);
  await runCase("CASE 2: plain text + hashtags (control)", accessToken, authorUrn, plainWithHashtags);
  await runCase("CASE 3: bold Unicode, no hashtags", accessToken, authorUrn, boldNoHashtags);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
