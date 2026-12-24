/**
 * @fileoverview Text that the PDF fonts can draw.
 */

const PDF_CHARACTERS =
  /[\n\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/;

/** Emoji, with the invisible characters that combine them */
const EMOJI =
  /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u20e3\ufe0e\ufe0f]/gu;

/**
 * The standard PDF fonts only know Western European characters. A single other
 * character, such as an emoji, makes the whole line unreadable: emoji are left
 * out, and other letters are replaced by their base letter or "?".
 */
export function toPdfText(text: string): string {
  const withoutEmoji = text.replace(
    EMOJI,
    // ©, ® and ™ are emoji too, but the fonts have them
    (character) => (PDF_CHARACTERS.test(character) ? character : ""),
  );
  return Array.from(withoutEmoji.normalize("NFC"), (character) => {
    if (PDF_CHARACTERS.test(character)) return character;
    const base = character.normalize("NFKD")[0];
    return PDF_CHARACTERS.test(base) ? base : "?";
  })
    .join("")
    .replace(/ {2,}/g, " ")
    .trim();
}
