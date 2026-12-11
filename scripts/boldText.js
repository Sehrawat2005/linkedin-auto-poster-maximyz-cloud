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
// sent or published, converting those spans to real bold Unicode and stripping
// the markers so none ever leak out as literal asterisks.
function applyBoldMarkers(text) {
  return text.replace(/\*\*(.+?)\*\*/g, (_, inner) => toBoldUnicode(inner));
}

module.exports = { toBoldUnicode, applyBoldMarkers };
