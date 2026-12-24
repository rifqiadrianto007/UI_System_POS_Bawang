import { describe, expect, it } from 'vitest'
import { purchaseSortPercentage, remainingPurchaseGrams, sortedPurchaseGrams } from './purchaseProgress'
import type { Purchase } from './types'
import { formatKg, formatKgStr, toGrams } from './weight'

describe('berat dalam gram', () => {
  it.each([
    [100, 99.15, '0,85'],
    [75, 73.65, '1,35'],
    [150, 140.68, '9,32'],
    [100, 19.7, '80,3'],
  ])('%d - %d = %s', (a, b, hasil) => expect(formatKg(toGrams(a) - toGrams(b))).toBe(hasil))

  it('0.1 + 0.2 = 0,3', () => expect(formatKg(toGrams(0.1) + toGrams(0.2))).toBe('0,3'))

  it.each([
    [0, '0'], ['0.000', '0'], ['19.700', '19,7'], ['2.727', '2,727'], ['100.000', '100'],
    ['-0.850', '-0,85'], [null, '0'], ['abc', '0'],
  ])('format %s = %s', (kg, hasil) => expect(formatKgStr(kg)).toBe(hasil))
})

describe('progres sortir kulak', () => {
  const purchase = (p: Partial<Purchase>) => p as Purchase
  const lot = (clean_weight_kg: string) => ({ clean_weight_kg }) as NonNullable<Purchase['lots']>[number]

  it('batch berjalan: tersortir = kotor - sisa', () => {
    const p = purchase({ gross_weight_kg: '100.000', sorted_weight_kg: '0.000', remaining_weight_kg: '80.300' })
    expect(formatKg(sortedPurchaseGrams(p))).toBe('19,7')
    expect(formatKg(remainingPurchaseGrams(p))).toBe('80,3')
    expect(purchaseSortPercentage(p)).toBeCloseTo(19.7)
  })

  it.each([['100.000', '99.150', '0,85'], ['75.000', '73.650', '1,35'], ['150.000', '140.680', '9,32']])(
    'batch selesai: %s - %s = %s', (gross, clean, hasil) => {
      const p = purchase({ gross_weight_kg: gross, is_locked: true, remaining_weight_kg: '0.000', lots: [lot(clean)] })
      expect(formatKg(remainingPurchaseGrams(p))).toBe(hasil)
    })

  it('menjumlahkan lot tanpa sisa float', () => {
    const p = purchase({ gross_weight_kg: '10.000', remaining_weight_kg: '9.700', lots: [lot('0.100'), lot('0.200')] })
    expect(formatKg(sortedPurchaseGrams(p))).toBe('0,3')
  })
})
