/**
 * The code of every block in one language of a Markdown text, indented or
 * titled too.
 * @param {string} markdown
 * @param {string} language
 */
function blocksOf(markdown, language) {
  const block = new RegExp(
    `^( *)\`\`\`${language}\\b[^\\n]*\\n(.*?)^\\1\`\`\`$`,
    "gms"
  )
  return [...markdown.matchAll(block)].map(([, , code]) => code ?? "")
}

export { blocksOf }
