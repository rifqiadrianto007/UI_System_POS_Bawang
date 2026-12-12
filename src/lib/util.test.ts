import { describe, expect, it } from 'vitest'
import { activeFirst } from './util'

const p = (id: number, is_active: boolean) => ({ id, is_active })

describe('activeFirst', () => {
  it('menaruh nonaktif di bawah dan menjaga urutan relatif tiap kelompok', () => {
    const out = activeFirst([p(1, false), p(2, true), p(3, false), p(4, true), p(5, true)])
    expect(out.map((x) => x.id)).toEqual([2, 4, 5, 1, 3])
  })
  it('tidak mengubah array asli', () => {
    const xs = [p(1, false), p(2, true)]
    activeFirst(xs)
    expect(xs.map((x) => x.id)).toEqual([1, 2])
  })
  it('daftar kosong dan semua satu kelompok tetap sama', () => {
    expect(activeFirst([])).toEqual([])
    expect(activeFirst([p(1, true), p(2, true)]).map((x) => x.id)).toEqual([1, 2])
  })
})
