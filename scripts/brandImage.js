const path = require("path");
const sharp = require("sharp");
const { getImageUrl } = require("./generateImage");
const { fromBoldUnicode } = require("./boldText");

const LOGO_PATH = path.join(__dirname, "..", "assets", "logo.png");

// Pollinations doesn't reliably render legible text into the image itself (true
// of every free text-to-image model), and asking it to draw our real logo would
// just produce a vague, wrong approximation. Both are solved the same way: draw
// them ourselves, pixel-accurate, as an overlay on top of the generated artwork.

function escapeXml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

// No real text-measurement available here, so this estimates wrap width from
// character count - bold sans-serif glyphs average roughly 0.56x their
// font-size in pixel width. Good enough for a short hook line; worst case a
// line runs a little long or short, not off-canvas.
function wrapText(text, maxCharsPerLine) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxCharsPerLine && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Extracts the post's hook line (always line 1) as plain text for the image
// overlay - strips the model's **marker** asterisks, and un-does the Unicode
// bold conversion in case this is called after sanitizePostText has already run.
function extractHeadline(postText) {
  const firstLine = (postText || "").trim().split("\n")[0] || "";
  return fromBoldUnicode(firstLine.replace(/\*\*/g, "")).trim();
}

async function getBrandedImageBuffer({ imagePrompt, headlineText, pollinationsKey }) {
  const imageUrl = getImageUrl(imagePrompt, pollinationsKey);
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error(`Failed to fetch generated image: ${res.status}`);
  const baseBytes = Buffer.from(await res.arrayBuffer());

  const base = sharp(baseBytes);
  const meta = await base.metadata();
  const width = meta.width;
  const height = meta.height;

  const overlays = [];

  if (headlineText) {
    const fontSize = Math.round(width * 0.05);
    const maxCharsPerLine = Math.round(width / (fontSize * 0.56));
    const lines = wrapText(headlineText, maxCharsPerLine).slice(0, 3);
    const lineHeight = Math.round(fontSize * 1.25);
    const bandHeight = lineHeight * lines.length + Math.round(fontSize * 1.6);
    const startY = height - bandHeight + Math.round(fontSize * 1.3);

    const textSvg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.75"/>
    </linearGradient>
  </defs>
  <rect x="0" y="${height - bandHeight}" width="${width}" height="${bandHeight}" fill="url(#fade)"/>
  <text x="${Math.round(width * 0.045)}" y="${startY}" font-family="Arial, Liberation Sans, DejaVu Sans, sans-serif" font-weight="700" font-size="${fontSize}" fill="#ffffff">${lines
      .map(
        (l, i) => `<tspan x="${Math.round(width * 0.045)}" dy="${i === 0 ? 0 : lineHeight}">${escapeXml(l)}</tspan>`
      )
      .join("")}</text>
</svg>`;
    overlays.push({ input: Buffer.from(textSvg) });
  }

  const logoTargetWidth = Math.round(width * 0.16);
  const logoBuffer = await sharp(LOGO_PATH).resize({ width: logoTargetWidth }).toBuffer();
  const logoMeta = await sharp(logoBuffer).metadata();
  const margin = Math.round(width * 0.03);
  const chipPad = Math.round(logoTargetWidth * 0.12);

  const chipSvg = `<svg width="${logoMeta.width + chipPad * 2}" height="${logoMeta.height + chipPad * 2}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" rx="${chipPad}" fill="#ffffff" fill-opacity="0.88"/>
</svg>`;
  overlays.push({
    input: Buffer.from(chipSvg),
    left: width - logoMeta.width - chipPad * 2 - margin,
    top: margin,
  });
  overlays.push({
    input: logoBuffer,
    left: width - logoMeta.width - chipPad - margin,
    top: margin + chipPad,
  });

  return base.composite(overlays).png().toBuffer();
}

module.exports = { getBrandedImageBuffer, extractHeadline };
