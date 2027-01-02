// Whether something stands readable in what should be encrypted. Three or four letters turn up by chance in the middle of
// encrypted text, in a few runs out of a hundred; a name or an amount that was left readable has quotes, spaces or the like
// around it. So only a word of its own counts.
/** Which of `words` stand in `text` as words of their own. */
export const readable = (text, ...words) => words.filter((w) => new RegExp(`(?<![A-Za-z0-9+/_-])${w}(?![A-Za-z0-9+/=_-])`).test(text));
