type TextLanguage = 'English' | 'Ukrainian' | 'Russian'

const LATIN_LETTER = /\p{Script=Latin}/gu
const CYRILLIC_LETTER = /\p{Script=Cyrillic}/gu
const UKRAINIAN_ONLY_LETTER = /[іїєґІЇЄҐ]/u
const RUSSIAN_ONLY_LETTER = /[ыэъёЫЭЪЁ]/u

const countMatches = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0

const cyrillicLanguageOf = (text: string): TextLanguage => {
  if (UKRAINIAN_ONLY_LETTER.test(text)) return 'Ukrainian'
  if (RUSSIAN_ONLY_LETTER.test(text)) return 'Russian'
  return 'Ukrainian'
}

const detectTextLanguage = (texts: readonly string[]): TextLanguage => {
  const text = texts.join('\n')
  const isCyrillicMajority = countMatches(text, CYRILLIC_LETTER) > countMatches(text, LATIN_LETTER)
  return isCyrillicMajority ? cyrillicLanguageOf(text) : 'English'
}

export { detectTextLanguage }
export type { TextLanguage }
