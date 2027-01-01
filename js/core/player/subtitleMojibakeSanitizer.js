/**
 * Sanitizes common character encoding artifacts where UTF-8 subtitle text was interpreted as
 * Windows-1252 or ISO-8859-1 text (for example, a garbled music note instead of a real one).
 */

// Longer patterns must precede their shorter fallback prefixes. Patterns use explicit code point
// escapes because several contain invisible C1 control bytes and non-breaking spaces.
const REPLACEMENTS = [
  ["\u00e2\u2122\u00aa", "\u266a"], // â™ª -> ♪
  ["\u00e2\u2122\u00ab", "\u266b"], // â™« -> ♫
  ["\u00e2\u20ac\u2122", "\u2019"], // â€™ -> ’
  ["\u00e2\u20ac\u02dc", "\u2018"], // â€˜ -> ‘
  ["\u00e2\u20ac\u0153", "\u201c"], // â€œ -> “
  ["\u00e2\u20ac\u009d", "\u201d"], // â€· -> ”
  ["\u00e2\u20ac\u009c", "\u201c"], // â€· -> “
  ["\u00e2\u20ac\u0098", "\u2018"], // â€· -> ‘
  ["\u00e2\u20ac\u0099", "\u2019"], // â€· -> ’
  ["\u00e2\u20ac\u201c", "\u2013"], // â€“ -> –
  ["\u00e2\u20ac\u201d", "\u2014"], // â€” -> —
  ["\u00e2\u20ac\u00a6", "\u2026"], // â€¦ -> …
  ["\u00c2\u00a0", " "], // Â␣ -> ␠
  ["\u00c2\u00bf", "\u00bf"], // Â¿ -> ¿
  ["\u00c2\u00a1", "\u00a1"], // Â¡ -> ¡
  ["\u00c2\u00ab", "\u00ab"], // Â« -> «
  ["\u00c2\u00bb", "\u00bb"], // Â» -> »
  ["\u00c2 ", " "], // Â␠ -> ␠
  ["\u00e2\u2122", "\u266a"], // â™ -> ♪
  ["\u00e2\u20ac", "\u201d"], // â€ -> ”
  ["\ufffd", ""] // � -> (removed)
];

// Windows-1252 characters for bytes 0x80-0x9F; every other continuation byte keeps its code point.
const CP1252_BYTES = new Map([
  ["\u20ac", 0x80],
  ["\u201a", 0x82],
  ["\u0192", 0x83],
  ["\u201e", 0x84],
  ["\u2026", 0x85],
  ["\u2020", 0x86],
  ["\u2021", 0x87],
  ["\u02c6", 0x88],
  ["\u2030", 0x89],
  ["\u0160", 0x8a],
  ["\u2039", 0x8b],
  ["\u0152", 0x8c],
  ["\u017d", 0x8e],
  ["\u2018", 0x91],
  ["\u2019", 0x92],
  ["\u201c", 0x93],
  ["\u201d", 0x94],
  ["\u2022", 0x95],
  ["\u2013", 0x96],
  ["\u2014", 0x97],
  ["\u02dc", 0x98],
  ["\u2122", 0x99],
  ["\u0161", 0x9a],
  ["\u203a", 0x9b],
  ["\u0153", 0x9c],
  ["\u017e", 0x9e],
  ["\u0178", 0x9f]
]);

// A UTF-8 sequence read back as Windows-1252. Two-byte sequences are limited to the
// \u00c2/\u00c3 leads so that real accented text followed by punctuation is left alone.
const CONT =
  "[\\u0080-\\u00bf\\u20ac\\u201a\\u0192\\u201e\\u2026\\u2020\\u2021\\u02c6\\u2030\\u0160\\u2039\\u0152\\u017d\\u2018\\u2019\\u201c\\u201d\\u2022\\u2013\\u2014\\u02dc\\u2122\\u0161\\u203a\\u0153\\u017e\\u0178]";
const DOUBLE_ENCODED = new RegExp(
  `[\\u00c2\\u00c3]${CONT}|[\\u00e0-\\u00ef]${CONT}{2}|[\\u00f0-\\u00f4]${CONT}{3}`,
  "g"
);

/** The character the sequence stood for, or the sequence itself when it is not valid UTF-8. */
function decodeSequence(sequence) {
  const escaped = Array.from(sequence, (ch) => {
    const code = ch.charCodeAt(0);
    return `%${(CP1252_BYTES.get(ch) ?? code).toString(16).padStart(2, "0")}`;
  }).join("");
  try {
    return decodeURIComponent(escaped);
  } catch {
    return sequence;
  }
}

function hasPotentialMojibake(text) {
  for (let index = 0; index < text.length; index++) {
    const ch = text[index];
    if (
      ch === "\u00c2" ||
      ch === "\u00c3" ||
      (ch >= "\u00e0" && ch <= "\u00f4") ||
      ch === "\ufffd"
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Returns the text with known mojibake sequences repaired. Text without any of the telltale
 * marker characters is returned unchanged.
 */
export function sanitizeSubtitleMojibake(text) {
  if (typeof text !== "string" || !hasPotentialMojibake(text)) {
    return text;
  }
  let sanitized = text.replace(DOUBLE_ENCODED, decodeSequence);
  for (const [pattern, replacement] of REPLACEMENTS) {
    if (sanitized.includes(pattern)) {
      sanitized = sanitized.split(pattern).join(replacement);
    }
  }
  return sanitized;
}
