// Semua hitungan berat memakai gram bilangan bulat; kg hanya untuk tampilan dan format API.
export const toGrams = (kg: unknown): number => {
  const n = Number.parseFloat(String(kg ?? ''))
  return Number.isFinite(n) ? Math.round(n * 1000) : 0
}
// Tanpa titik ribuan: hasilnya juga mengisi input, dan parseKg membaca "1.234,5" sebagai 1,234.
export const formatKg = (g: number) => String(Math.round(g) / 1000).replace('.', ',')
export const formatKgStr = (kg: unknown) => formatKg(toGrams(kg))

export const gramsToKgString = (g: number) => (g / 1000).toFixed(3) // "1.250", format yang diminta API
export function parseKg(s: string): number | null {
  const v = parseFloat(s.replace(',', '.'))
  return Number.isFinite(v) && v > 0 && v <= 1000 ? Math.round(v * 1000) : null
}

export function parseKgZero(s: string): number | null {
  const v = parseFloat(s.replace(',', '.'))
  return Number.isFinite(v) && v >= 0 && v <= 100000 ? Math.round(v * 1000) : null
}
