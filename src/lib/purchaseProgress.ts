import type { Purchase } from './types'
import { toGrams } from './weight'

const gramsOf = (value: unknown) => Math.max(0, toGrams(value))

export const isPurchaseFinished = (purchase: Purchase) =>
  Boolean(purchase.is_locked) || purchase.status_batch === 'selesai_disortir' || purchase.status_sortir === 'tersortir'

const lotsWeight = (purchase: Purchase) => Array.isArray(purchase.lots)
  ? purchase.lots.reduce((sum, lot) => sum + gramsOf(lot.clean_weight_kg), 0)
  : 0

export const sortedPurchaseGrams = (purchase: Purchase) => {
  const gross = gramsOf(purchase.gross_weight_kg)
  const lots = lotsWeight(purchase)
  if (lots > 0) return Math.min(gross, lots)
  const reported = Math.max(gramsOf(purchase.sorted_weight_kg), gramsOf(purchase.added_weight_kg))
  if (isPurchaseFinished(purchase)) return Math.min(gross, reported)
  const remaining = gramsOf(purchase.remaining_weight_kg)
  const fromBalance = Math.max(0, gross - remaining)
  return Math.min(gross, Math.max(reported, fromBalance))
}

export const remainingPurchaseGrams = (purchase: Purchase) => {
  if (isPurchaseFinished(purchase)) return Math.max(0, gramsOf(purchase.gross_weight_kg) - sortedPurchaseGrams(purchase))
  return gramsOf(purchase.remaining_weight_kg)
}

export const purchaseSortPercentage = (purchase: Purchase) => {
  const gross = gramsOf(purchase.gross_weight_kg)
  if (gross <= 0) return 0
  return Math.min(100, Math.max(0, (sortedPurchaseGrams(purchase) / gross) * 100))
}
