# LinkedIn Auto Poster — Maximyz Cloud (company page)

Fork of the personal `linkedin-auto-poster` bot, retargeted to post as the
**Maximyz Cloud company page** instead of a personal profile. Generates a
human-sounding LinkedIn post + image (text via Groq's free API, image via
Pollinations.ai's free API), sends it to Telegram for review, and publishes to the
company page only after someone taps **Approve**. Tap **Reject** and it
finds/generates a different one instead. Fully free: no paid APIs, no paid hosting.

Kept as a completely separate repo/bot from the personal profile one - different
secrets, different Telegram bot, different LinkedIn token/scope, so neither can
ever post to the wrong account.

## How the approval flow works

1. Once a day, a GitHub Actions workflow **picks a topic itself** (see below) and
   generates a draft (text + image), sending it to Telegram with **Approve ✅** /
   **Reject ❌** buttons under the message.
2. A second workflow checks every 5 minutes for a tap (typing `APPROVE`/`REJECT`, or
   `ok`/`no`, also still works as a fallback):
   - **Approve** → publishes the post + image to the Maximyz Cloud company page.
   - **Reject** → discards the draft and generates a fresh one.
3. State (what's pending review, what's already been covered) lives in `pending.json`
   and `history.json`, committed back to the repo by the workflows.

### How topic selection works

1. **AWS news gets priority.** Each run first searches Hacker News for AWS stories from
   the last 3 days. If anything fresh and not-already-used turns up, the model picks the
   most interesting one and writes Maximyz Cloud's own take on it - not just a restatement
   of the headline.
2. **Otherwise, it's a case-study-style company post.** The model writes an illustrative
   (not a real named client) industry insight: a common problem businesses in that
   industry face, and how cloud/AWS/custom software solves it. The industry rotates
   through the list in `CASE_STUDY_INDUSTRIES` (`scripts/discoverTopic.js`) - e-commerce,
   healthcare, fintech, manufacturing, logistics, real estate, education, hospitality,
   legal, media, professional services, startups/SaaS - and the same industry is never
   used more than 2 posts in a row (tracked in `history.json`'s `usedIndustries`).
3. Every post - AWS or case-study - gets a guaranteed link to https://maximyzcloud.com
   worked in (the model is asked to include it naturally; `scripts/websiteLink.js`
   appends it if the model forgets, so it's never missing).
4. Every topic used gets recorded in `history.json` so nothing repeats.

### On-demand topics

When nothing is awaiting review, just send the bot any plain message describing a
topic (e.g. "how fintech companies handle PCI compliance in the cloud") and it will
draft a post on exactly that topic and send it for review the same way, bypassing the
AWS/case-study rotation entirely (and not counted in the industry rotation). These get
grounded the same lightweight way (a few real recent Hacker News headlines fed to the
model as context) and are also recorded in `history.json`.

**Scope of the grounding/discovery lookup:** this is a free, lightweight Hacker News
search, not a deep research engine. It's good for "is anything notable happening in
AWS/cloud/web dev right now," not for same-day breaking news or very niche topics
(digital marketing in particular has thin coverage on HN, so expect those drafts to
lean more on the model's own proposed angle than on a real headline).

**Note on the public repo:** since this repo needs to be public to stay within GitHub's
free Actions minutes at a 5-minute polling interval, `pending.json` (your draft post text,
before you approve it) is briefly visible to anyone browsing the repo until you approve or
reject it. No credentials are ever stored in the repo — API keys and tokens live only in
encrypted GitHub Secrets, which stay private even on a public repo.

## 1. Create a LinkedIn app (one-time, ~5-15 minutes - may need LinkedIn's review)

1. Go to https://www.linkedin.com/developers/apps and click **Create app**.
   - Link it to the **Maximyz Cloud** LinkedIn page. You must be an admin of that page.
2. In the app's **Products** tab, add:
   - **Share on LinkedIn** (self-serve, no review).
   - **Community Management API** — this is the product that grants
     `w_organization_social` (posting as the page). Unlike the other two, LinkedIn may
     require you to fill out a short access request form here before it's granted; this
     can take anywhere from instant to a few business days. You can still do steps 2-6
     below while waiting - just plug the token in once it's approved.
3. In the app's **Auth** tab:
   - Note your **Client ID** and **Client Secret**.
   - Under "Authorized redirect URLs for your app", add: `http://localhost:8080/callback`
4. Find your **company page ID**: as a page admin, open the page's admin view and read
   the numeric ID out of the URL, e.g. `linkedin.com/company/12345678/admin/` →
   `12345678` is the ID you need for `LINKEDIN_ORG_ID` below.

## 2. Get a LinkedIn access token (one-time, repeat every ~60 days)

LinkedIn access tokens for self-serve apps expire after 60 days and don't auto-refresh,
so you'll need to redo this step roughly every 2 months.

```
cd linkedin-auto-poster-maximyz-cloud
npm run auth
```

It will prompt for env vars — run it like:

```
LINKEDIN_CLIENT_ID=your_client_id LINKEDIN_CLIENT_SECRET=your_client_secret npm run auth
```

(On Windows PowerShell:
`$env:LINKEDIN_CLIENT_ID="xxx"; $env:LINKEDIN_CLIENT_SECRET="yyy"; npm run auth`)

It prints a URL — open it in your browser, log in, and approve. The script catches the
redirect automatically and prints your **access token** in the terminal. Copy it.

## 3. Get a free Groq API key

1. Go to https://console.groq.com/keys
2. Create an API key (free tier, generous daily limits).

## 4. Get a free Pollinations API key

Used for image generation (`model=flux` on `gen.pollinations.ai`) - anonymous access is
rate-limited to effectively one image, so a free key is required for reliable use.

1. Go to https://enter.pollinations.ai/keys
2. Create a free API key.

## 5. Create a Telegram bot for this company page (separate from the personal one)

1. Open Telegram, message **@BotFather**, and send `/newbot`.
2. Give it a display name (e.g. "Maximyz Cloud Posts") and a unique username ending in
   `bot` (e.g. `maximyzcloud_posts_bot` — BotFather will tell you if it's taken). This
   must be a different bot from the personal-profile one, so approvals can't cross over.
3. BotFather gives you a **bot token** — copy it.
4. Open a chat with your new bot and send it any message (e.g. "hi") so it knows about you.
5. Get your **chat ID** by visiting this URL in a browser (with your real token):
   `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates`
   Find `"chat":{"id":...}` in the JSON response — that number is your chat ID.

## 6. This repo is already pushed

`https://github.com/Sehrawat2005/linkedin-auto-poster-maximyz-cloud` — public, same
reasoning as the note above (keeps the 5-minute Actions polling within the free tier).

## 7. Add GitHub secrets

In the repo on GitHub: **Settings → Secrets and variables → Actions → New repository secret**

- `GROQ_API_KEY` — from step 3
- `POLLINATIONS_API_KEY` — from step 4
- `TELEGRAM_BOT_TOKEN` — from step 5
- `TELEGRAM_CHAT_ID` — from step 5
- `LINKEDIN_ACCESS_TOKEN` — from step 2
- `LINKEDIN_ORG_ID` — from step 1.4

## 8. (Optional) Adjust the industry list

Open `scripts/discoverTopic.js` and edit `CASE_STUDY_INDUSTRIES` to add, remove, or
reorder which business industries the case-study posts rotate through.

## 9. Done

- `.github/workflows/generate-and-send.yml` runs daily at 11:00 AM IST and sends a draft.
- `.github/workflows/check-approval.yml` runs every 5 minutes and acts on the reply.

Edit the `cron` lines to change timing, or go to the **Actions** tab on GitHub and click
**Run workflow** on either one to trigger it manually for testing.

## Re-authorizing every ~60 days

When publishing starts failing with a 401 error, your LinkedIn token has expired. Repeat
step 2 to get a new token, then update the `LINKEDIN_ACCESS_TOKEN` GitHub secret.

## Updating the LinkedIn API version

LinkedIn requires a `LinkedIn-Version` header (format `YYYYMM`) on every request, and each
version is only supported for about a year before being sunset. If publishing fails with a
`426 NONEXISTENT_VERSION` error, bump `LINKEDIN_VERSION` in `scripts/postToLinkedIn.js` to
the latest value listed at https://learn.microsoft.com/en-us/linkedin/marketing/versioning
