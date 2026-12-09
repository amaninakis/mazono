/**
 * Calling someone by name in a greeting ("Καλησπέρα, Ανδρέα!"). Greek first names change
 * when you call someone (the vocative); other languages use the name as it is.
 */

const GREEK_LETTER = /\p{Script=Greek}/u
const VOWELS = 'αεηιουωάέήίόύώϊϋΐΰ'
const DIGRAPHS = ['αι', 'ει', 'οι', 'ου', 'υι', 'αυ', 'ευ', 'ηυ']
const ACCENTED = 'άέήίόύώΐΰ'

/**
 * The syllables' vowels of a Greek word, as groups ("ανδρέας" → α, έ, α). Two-letter vowels
 * (ου, ει…) are one, and an unstressed ι or υ before another vowel glides into it
 * ("γιώργος" → ιώ, ο).
 */
function vowelGroups(word: string): string[] {
  const groups: string[] = []
  let i = 0
  while (i < word.length) {
    const letter = word[i]
    if (!VOWELS.includes(letter)) {
      i++
      continue
    }
    const pair = word.slice(i, i + 2)
    if (DIGRAPHS.includes(pair)) {
      groups.push(pair)
      i += 2
    } else if (
      (letter === 'ι' || letter === 'υ') &&
      word[i + 1] &&
      VOWELS.includes(word[i + 1])
    ) {
      groups.push(word.slice(i, i + 2))
      i += 2
    } else {
      groups.push(letter)
      i++
    }
  }

  return groups
}

/** Which syllable from the end carries the accent: 1 the last, 2 the one before… (0: none). */
function stressFromEnd(word: string): number {
  const groups = vowelGroups(word)
  const index = groups.findIndex((group) => [...group].some((x) => ACCENTED.includes(x)))

  return index === -1 ? 0 : groups.length - index
}

/**
 * The vocative of a Greek first name: Ανδρέας → Ανδρέα, Γιάννης → Γιάννη, Νίκος → Νίκο,
 * Αλέξανδρος → Αλέξανδρε, Κωνσταντίνος → Κωνσταντίνε. Women's names (Μαρία, Ελένη) and
 * anything else stay as they are.
 */
export function greekVocative(name: string): string {
  const lower = name.toLocaleLowerCase('el')
  const upper = name === name.toLocaleUpperCase('el') && name.length > 1
  let result = name
  if (lower.endsWith('ας')) {
    result = name.slice(0, -1)
  } else if (lower.endsWith('ης') || lower.endsWith('ής')) {
    result = name.slice(0, -1)
  } else if (lower.endsWith('ος') || lower.endsWith('ός')) {
    // Two syllables, or the accent on the one before last of a short name: -ο (Νίκο, Γιώργο).
    // Accent further back, or a long name: -ε (Αλέξανδρε, Κωνσταντίνε, Δημήτριε).
    const syllables = vowelGroups(lower).length
    const stress = stressFromEnd(lower)
    const ending = stress >= 3 || syllables >= 3 ? 'ε' : 'ο'
    result = name.slice(0, -2) + ending
  }

  return upper ? result.toLocaleUpperCase('el') : result
}

/**
 * The name to greet someone with: the first word of the name they gave (in the vocative when
 * it is Greek), else their username when it is a plain word ("andreas" → "Andreas"), else
 * none.
 */
export function greetingName(
  displayName: string | undefined,
  username: string | undefined,
): string | undefined {
  const first = displayName?.trim().split(/\s+/)[0]
  if (first) {
    return GREEK_LETTER.test(first) ? greekVocative(first) : first
  }
  if (!username || !/^\p{L}{2,}$/u.test(username)) {
    return undefined
  }
  const name = username.charAt(0).toLocaleUpperCase() + username.slice(1)

  return GREEK_LETTER.test(name) ? greekVocative(name) : name
}
