import { describe, expect, it } from 'vitest'
import { greekPractice, regionDefaults } from './regionDefaults'

describe('greekPractice', () => {
  it('takes any sign of Greece or Cyprus', () => {
    expect(greekPractice('en', ['en-US'], 'Europe/Athens')).toBe(true)
    expect(greekPractice('en', ['en-CY'], 'Europe/London')).toBe(true)
    expect(greekPractice('el', ['el'], 'Europe/Berlin')).toBe(true)
    expect(greekPractice('en', ['en-GB'], 'Asia/Nicosia')).toBe(true)
  })

  it('is false elsewhere', () => {
    expect(greekPractice('es', ['es-ES'], 'Europe/Madrid')).toBe(false)
    expect(greekPractice('it', ['it-IT'], undefined)).toBe(false)
    expect(greekPractice('ar', ['ar-TN'], 'Africa/Tunis')).toBe(false)
  })
})

describe('regionDefaults', () => {
  it('gives Greece and Cyprus all three charges and the VAT refund', () => {
    expect(regionDefaults(true)).toEqual({
      charges: ['millFee', 'bugSpraying', 'vat'],
      incomeCategories: ['subsidy', 'vatRefund', 'otherIncome'],
    })
  })

  it('gives everyone else the mill fee only and no VAT refund', () => {
    expect(regionDefaults(false)).toEqual({
      charges: ['millFee'],
      incomeCategories: ['subsidy', 'otherIncome'],
    })
  })
})
