import { describe, expect, it } from 'vitest'
import { greekVocative, greetingName } from './greeting'

describe('greek vocative', () => {
  it('drops the final ς of names in -ας and -ης', () => {
    expect(greekVocative('Ανδρέας')).toBe('Ανδρέα')
    expect(greekVocative('Θανάσης')).toBe('Θανάση')
    expect(greekVocative('Γιάννης')).toBe('Γιάννη')
    expect(greekVocative('Λευτέρης')).toBe('Λευτέρη')
    expect(greekVocative('Κώστας')).toBe('Κώστα')
  })

  it('gives -ο to short names in -ος', () => {
    expect(greekVocative('Νίκος')).toBe('Νίκο')
    expect(greekVocative('Γιώργος')).toBe('Γιώργο')
    expect(greekVocative('Πέτρος')).toBe('Πέτρο')
    expect(greekVocative('Μάνος')).toBe('Μάνο')
    expect(greekVocative('Στέλιος')).toBe('Στέλιο')
  })

  it('gives -ε to longer names in -ος', () => {
    expect(greekVocative('Αλέξανδρος')).toBe('Αλέξανδρε')
    expect(greekVocative('Κωνσταντίνος')).toBe('Κωνσταντίνε')
    expect(greekVocative('Δημήτριος')).toBe('Δημήτριε')
    expect(greekVocative('Χρήστος')).toBe('Χρήστο')
  })

  it('leaves women’s names and names in capitals alone where nothing changes', () => {
    expect(greekVocative('Μαρία')).toBe('Μαρία')
    expect(greekVocative('Ελένη')).toBe('Ελένη')
    expect(greekVocative('Δέσποινα')).toBe('Δέσποινα')
    expect(greekVocative('ΑΝΔΡΕΑΣ')).toBe('ΑΝΔΡΕΑ')
  })
})

describe('greeting name', () => {
  it('uses the first word of the name they gave', () => {
    expect(greetingName('Ανδρέας Μανιατάκης', 'farm1')).toBe('Ανδρέα')
    expect(greetingName('  María José ', undefined)).toBe('María')
    expect(greetingName('Mehmet', 'andreas')).toBe('Mehmet')
    expect(greetingName('محمد', undefined)).toBe('محمد')
  })

  it('falls back to a sign-in name that looks like a name', () => {
    expect(greetingName('', 'andreas')).toBe('Andreas')
    expect(greetingName(undefined, 'ανδρέας')).toBe('Ανδρέα')
    expect(greetingName('', 'farm1')).toBeUndefined()
    expect(greetingName(undefined, undefined)).toBeUndefined()
  })
})
