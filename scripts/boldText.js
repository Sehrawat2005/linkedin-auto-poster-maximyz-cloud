// LinkedIn has no rich-text formatting - markdown asterisks render as literal
// characters. But it does render raw Unicode as-is, and the Mathematical
// Alphanumeric Symbols block (U+1D400+) has bold variants of every letter/digit
// that display as genuinely bold text everywhere (LinkedIn, Telegram, etc.)
// without needing any formatting support.
const UPPER_BASE = 0x1d400; // Mathematical Bold Capital A
const LOWER_BASE = 0x1d41a; // Mathematical Bold Small a
const DIGIT_BASE = 0x1d7ce; // Mathematical Bold Digit Zero

function toBoldUnicode(str) {
  let out = "";
  for (const ch of str) {
    const code = ch.codePointAt(0);
    if (code >= 65 && code <= 90) out += String.fromCodePoint(UPPER_BASE + (code - 65));
    else if (code >= 97 && code <= 122) out += String.fromCodePoint(LOWER_BASE + (code - 97));
    else if (code >= 48 && code <= 57) out += String.fromCodePoint(DIGIT_BASE + (code - 48));
    else out += ch; // punctuation/spaces have no bold variant - leave as-is
  }
  return out;
}

// The model marks the headline and key phrases with **double asterisks** in its
// raw output - this is the one place every draft passes through before being
// sent or published.
//
// Bold Unicode is NOT used here. Two live posts on the Maximyz Cloud company
// Page cut off mid-sentence around the ~140-character feed-preview mark with
// no "...see more" link at all - the text was intact in page-admin draft view
// (confirmed via API diagnostic), so storage is fine, but LinkedIn's Company
// Page feed card fails to render its usual "...see more" expander when bold
// Unicode sits in that preview window, silently hard-cutting the post instead.
// The personal-profile feed card does not have this bug (confirmed working
// there), so this strip-only behavior is specific to this (company) repo.
function applyBoldMarkers(text) {
  return text.replace(/\*\*(.+?)\*\*/g, "$1");
}

// Inverse of toBoldUnicode - needed when something downstream (the image text
// overlay) wants plain ASCII rather than the fancy bold glyphs, e.g. because an
// image-rendering font may not cover the Mathematical Alphanumeric block.
function fromBoldUnicode(str) {
  let out = "";
  for (const ch of str) {
    const code = ch.codePointAt(0);
    if (code >= UPPER_BASE && code <= UPPER_BASE + 25) out += String.fromCodePoint(65 + (code - UPPER_BASE));
    else if (code >= LOWER_BASE && code <= LOWER_BASE + 25) out += String.fromCodePoint(97 + (code - LOWER_BASE));
    else if (code >= DIGIT_BASE && code <= DIGIT_BASE + 9) out += String.fromCodePoint(48 + (code - DIGIT_BASE));
    else out += ch;
  }
  return out;
}

module.exports = { toBoldUnicode, applyBoldMarkers, fromBoldUnicode };
