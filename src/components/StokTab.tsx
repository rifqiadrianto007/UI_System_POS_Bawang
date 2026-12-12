import { Fragment, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, ClipboardCheck, Package, ShoppingCart, Plus, Truck, Pencil, Trash2 } from 'lucide-react'
import ReasonModal from './ReasonModal'
import StatCard from './StatCard'
import StockCountModal from './StockCountModal'
import StockAdditionModal from './StockAdditionModal'
import Modal from './Modal'
import { useToast } from './Toast'
import { dateTime } from './TransactionDetailModal'
import { refreshStock, usePurchases } from '../hooks/usePurchases'
import { api } from '../lib/api'
import { addDays, fmtLong, monthEnd, monthStart, todayWib } from '../lib/dates'
import { formatKgStr, rupiah } from '../lib/format'
import type { StockAddition, StockCount, StockReport, StockResponse } from '../lib/types'
import { activeFirst, gramsToKgString, parseKg } from '../lib/util'
import { isPurchaseFinished, sortedPurchaseKg } from '../lib/purchaseProgress'

const gramsOrZero = (value: unknown) => {
    const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 1000)) : 0
}
const kg = (s: unknown) => `${formatKgStr(String(gramsOrZero(s) / 1000))} kg`
const signedKg = (value: unknown) => {
    const n = numericKg(value)
    const grams = Math.round(Math.abs(n) * 1000)
    return `${n < 0 ? '-' : ''}${formatKgStr(String(grams / 1000))} kg`
}
const numericKg = (value: unknown) => {
    const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
    return Number.isFinite(n) ? n : 0
}
const normalizeJenis = (value: unknown): 'merah' | 'putih' | null => {
    const jenis = String(value ?? '').trim().toLowerCase()
    return jenis === 'merah' || jenis === 'putih' ? jenis : null
}

export default function StokTab() {
    const qc = useQueryClient()
    const toast = useToast()
    const [cancelling, setCancelling] = useState<StockCount | null>(null)
    const [editingAddition, setEditingAddition] = useState<StockAddition | null>(null)
    const [deletingAddition, setDeletingAddition] = useState<StockAddition | null>(null)
    const [additionForm, setAdditionForm] = useState({ product_id: '', batch_id: '', weight: '', date: '' })
    const [additionBusy, setAdditionBusy] = useState(false)
    const [additionError, setAdditionError] = useState('')
    const today = useMemo(todayWib, [])
    const [period, setPeriod] = useState<'month' | 'lastmonth'>('month')
    const [open, setOpen] = useState<number | null>(null)
    const [additionsOpen, setAdditionsOpen] = useState(true)
    const [countsOpen, setCountsOpen] = useState(true)
    const [counting, setCounting] = useState<{ id: number; name: string; jenis: 'merah' | 'putih'; stockKg: string } | null>(null)
    const [adding, setAdding] = useState(false)
    const productBatches = useQuery({ queryKey: ['product-batches', open], enabled: open !== null, queryFn: () => api<unknown>(`/products/${open}/batches`) })

    const last = addDays(monthStart(today), -1)
    const { from, to } = period === 'month' ? { from: monthStart(today), to: today } : { from: monthStart(last), to: monthEnd(last) }

    const report = useQuery({ queryKey: ['stock-report', from, to], queryFn: () => api<{ data: StockReport }>(`/reports/stock?from=${from}&to=${to}`).then((r) => r.data) })
    const stock = useQuery({ queryKey: ['stock'], queryFn: () => api<StockResponse>('/stock') })
    const counts = useQuery({ queryKey: ['stock-counts'], queryFn: () => api<{ data: StockCount[] }>('/stock-counts').then((r) => r.data) })
    const additions = useQuery({ queryKey: ['stock-additions'], queryFn: () => api<{ data: StockAddition[] }>('/stock-additions').then((r) => r.data) })
    const redPurchases = usePurchases('merah')
    const whitePurchases = usePurchases('putih')
    const purchases = [...(redPurchases.data ?? []), ...(whitePurchases.data ?? [])]
    const r = report.data
    const stockRows = Array.isArray(stock.data?.data) ? stock.data.data : []
    const products = stockRows
    const stockTotals = stock.data?.totals
    const pendingGrams = purchases.reduce((sum, purchase) => sum + gramsOrZero(purchase.remaining_weight_kg), 0)
    // The stock report may lag or omit count losses. Reconcile it with active
    // recount rows so shrink is visible immediately after a successful count.
    const countShrinkByProduct = new Map<number, { kg: number; value: number }>()
    ;(counts.data ?? []).filter((c) => c.status !== 'cancelled').forEach((c) => {
        const lostKg = Math.max(0, numericKg(c.system_weight_kg) - numericKg(c.counted_weight_kg))
        if (lostKg <= 0) return
        const current = countShrinkByProduct.get(c.product_id) ?? { kg: 0, value: 0 }
        countShrinkByProduct.set(c.product_id, { kg: current.kg + lostKg, value: current.value + Math.max(0, Number(c.loss_value) || 0) })
    })
    const reportProducts = Array.isArray(r?.products) ? r.products : []
    const productShrink = reportProducts.map((p) => {
        const fromCounts = countShrinkByProduct.get(p.product_id) ?? { kg: 0, value: 0 }
        return {
            productId: p.product_id,
            kg: Math.max(numericKg(p.display_shrink_kg), fromCounts.kg),
            value: Math.max(Number(p.display_shrink_value) || 0, fromCounts.value),
        }
    })
    const displayedTotalShrinkKg = Math.max(numericKg(r?.display_shrink_kg ?? r?.shrink_kg), productShrink.reduce((sum, p) => sum + p.kg, 0))
    const displayedTotalShrinkValue = Math.max(Number(r?.display_shrink_value ?? r?.shrink_value) || 0, productShrink.reduce((sum, p) => sum + p.value, 0))
    const completedPurchaseShrink = purchases
        .filter((purchase) => {
            const date = String(purchase.purchased_at ?? '').slice(0, 10)
            return isPurchaseFinished(purchase) && date >= from && date <= to
        })
        .reduce((sum, purchase) => {
            const gross = numericKg(purchase.gross_weight_kg)
            const explicitShrink = Number.parseFloat(String(purchase.cleaning_shrink_kg ?? ''))
            const shrinkKg = Number.isFinite(explicitShrink)
                ? Math.max(0, explicitShrink)
                : Math.max(0, numericKg(purchase.remaining_weight_kg), sortedPurchaseKg(purchase) > 0 ? gross - sortedPurchaseKg(purchase) : 0)
            const explicitValue = Number(purchase.cleaning_loss_value)
            const shrinkValue = Number.isFinite(explicitValue) && explicitValue > 0
                ? explicitValue
                : shrinkKg * Math.max(0, Number(purchase.price_per_kg) || 0)
            return { kg: sum.kg + shrinkKg, value: sum.value + shrinkValue }
        }, { kg: 0, value: 0 })
    // Hanya hitung ulang aktif TERBARU per barang yang bisa dibatalkan (aturan backend; yang lain ditolak 409).
    const latestActive = new Set<number>()
    const seen = new Set<string>()
        ;[...(counts.data ?? [])].sort((a, b) => b.counted_at.localeCompare(a.counted_at) || b.id - a.id).forEach((c) => {
            const key = `${c.purchase_id}:${c.product_id}`
            if (c.status === 'cancelled' || seen.has(key)) return
            seen.add(key); latestActive.add(c.id)
        })
    async function cancel(reason: string) {
        await api(`/stock-counts/${cancelling!.id}`, { method: 'DELETE', body: JSON.stringify({ reason }) })
        await Promise.all([refreshStock(qc), qc.invalidateQueries({ queryKey: ['stock-counts'] })])
        toast.success('Hitung ulang dibatalkan. Susut dikembalikan.')
        setCancelling(null)
    }
    function startEditAddition(row: StockAddition) {
        setEditingAddition(row)
        setAdditionForm({ product_id: String(row.product_id), batch_id: String(row.batch_id), weight: String(row.weight_kg), date: String(row.added_at ?? '').slice(0, 10) })
        setAdditionError('')
    }
    async function updateAddition() {
        const grams = parseKg(additionForm.weight)
        if (!editingAddition || !grams) return
        setAdditionBusy(true); setAdditionError('')
        try {
            await api(`/stock-additions/${editingAddition.id}`, { method: 'PUT', body: JSON.stringify({ product_id: Number(additionForm.product_id), batch_id: Number(additionForm.batch_id), weight_kg: gramsToKgString(grams), added_at: additionForm.date }) })
            await Promise.all([refreshStock(qc), qc.invalidateQueries({ queryKey: ['stock-additions'] })])
            toast.success('Riwayat tambah stok diperbarui.'); setEditingAddition(null)
        } catch (e) { setAdditionError(e instanceof Error ? e.message : 'Gagal memperbarui riwayat.') }
        finally { setAdditionBusy(false) }
    }
    async function deleteAddition() {
        if (!deletingAddition) return
        setAdditionBusy(true); setAdditionError('')
        try {
            await api(`/stock-additions/${deletingAddition.id}`, { method: 'DELETE' })
            await Promise.all([refreshStock(qc), qc.invalidateQueries({ queryKey: ['stock-additions'] })])
            toast.success('Riwayat tambah stok dihapus.'); setDeletingAddition(null)
        } catch (e) { setAdditionError(e instanceof Error ? e.message : 'Gagal menghapus riwayat.') }
        finally { setAdditionBusy(false) }
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-1 rounded-xl border border-surface-border p-1">
                    {([['month', 'Bulan ini'], ['lastmonth', 'Bulan lalu']] as const).map(([id, label]) => (
                        <button key={id} onClick={() => setPeriod(id)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${period === id ? 'bg-brand text-white' : 'text-ink'}`}>{label}</button>
                    ))}
                </div>
                <p className="text-xs text-ink-muted">Terjual dan susut: {fmtLong(from)} - {fmtLong(to)}. Stok: kondisi sekarang.</p>
            </div>

            {report.isError && (
                <div role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
                    {report.error instanceof Error ? report.error.message : 'Gagal memuat laporan stok.'}
                    <button onClick={() => report.refetch()} className="ml-2 font-semibold underline">Coba lagi</button>
                </div>
            )}

            <div className="flex justify-end"><button onClick={() => setAdding(true)} className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white"><Plus size={17}/>Tambah</button></div>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <StatCard icon={Package} label="Stok display" value={kg(stockTotals?.display_kg)} />
                <StatCard icon={Truck} label="Belum disortir" value={kg(stockTotals?.unsorted_kg ?? pendingGrams / 1000)} />
                <StatCard icon={Package} label="Total susut" value={kg(displayedTotalShrinkKg + completedPurchaseShrink.kg)} note={rupiah(displayedTotalShrinkValue + completedPurchaseShrink.value)} />
                <StatCard icon={ShoppingCart} label="Terjual" value={kg(r?.sold_kg)} />
            </div>

            {report.isPending && <div className="h-40 animate-pulse rounded-xl bg-surface" />}
            {r && (
                <div className="overflow-x-auto rounded-xl border border-surface-border">
                    <table className="w-full min-w-180 text-sm">
                        <thead className="bg-surface text-left text-xs font-semibold">
                            <tr>
                                <th className="px-4 py-3">Barang</th><th className="px-4 py-3 text-right">Stok</th><th className="px-4 py-3 text-right">Nilai stok</th>
                                <th className="px-4 py-3 text-right">Terjual</th><th className="px-4 py-3 text-right">Susut display</th><th className="px-4 py-3">Terakhir dihitung</th><th className="px-4 py-3 text-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-border">
                            {activeFirst(Array.isArray(r.products) ? r.products : []).map((p) => {
                                const stockRow = stockRows.find((s) => s.product_id === p.product_id)
                                const stockValue = stockRow?.stock_kg ?? p.stock_kg
                                const neg = numericKg(stockValue) < 0
                                const isOpen = open === p.product_id
                                return (
                                    <Fragment key={p.product_id}>
                                        <tr className={`hover:bg-surface/40 ${p.is_active ? '' : 'text-ink-muted'}`}>
                                            <td className="px-4 py-3">
                                                <button onClick={() => setOpen(isOpen ? null : p.product_id)} className="flex items-center gap-1 font-medium" aria-expanded={isOpen}>
                                                    {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}{p.name}{!p.is_active && <span className="text-xs font-normal"> (nonaktif)</span>}
                                                </button>
                                                {neg && <p className="ml-5 text-[11px] font-semibold text-danger">Peringatan: stok sistem kurang</p>}
                                            </td>
                                            <td className={`px-4 py-3 text-right whitespace-nowrap ${neg ? 'font-bold text-danger' : ''}`}>{neg ? `${formatKgStr(String(numericKg(stockValue)))} kg` : kg(stockValue)}</td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">{rupiah(p.stock_value)}</td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">{kg(p.sold_kg)}</td>
                                            {(() => {
                                                const shrink = productShrink.find((item) => item.productId === p.product_id)
                                                return <td className="px-4 py-3 text-right whitespace-nowrap">{kg(shrink?.kg ?? p.display_shrink_kg)}{(shrink?.value ?? p.display_shrink_value) > 0 ? <span className="block text-[11px] text-ink-muted">{rupiah(shrink?.value ?? p.display_shrink_value)}</span> : null}</td>
                                            })()}
                                            <td className="px-4 py-3 whitespace-nowrap text-xs">{p.last_count_date ? fmtLong(p.last_count_date.slice(0, 10)) : 'Belum pernah'}</td>
                                            <td className="px-4 py-3 text-center">
                                                <button onClick={() => {
                                                    const jenis = normalizeJenis(stockRow?.jenis)
                                                    if (jenis) setCounting({ id: p.product_id, name: p.name, jenis, stockKg: String(stockValue ?? '0') })
                                                    else toast.error('Jenis barang tidak tersedia dari response stok. Periksa kontrak GET /stock.')
                                                }} className="inline-flex items-center gap-1 rounded-lg border border-brand px-3 py-1.5 text-xs font-semibold text-brand hover:bg-surface"><ClipboardCheck size={14} /> Hitung ulang</button>
                                            </td>
                                        </tr>
                                        {isOpen && (
                                            <tr className="bg-surface/40"><td colSpan={7} className="px-4 py-3">
                                                {productBatches.isPending ? <p className="text-xs text-ink-muted">Memuat batch...</p> : (() => {
                                                    const payload = productBatches.data as {data?: unknown}; const rows = Array.isArray(payload?.data) ? payload.data as {name?:string; batch_name?:string; sorted_weight_kg?:string; added_weight_kg?:string}[] : []
                                                    return rows.length ? <table className="w-full max-w-xl text-sm"><thead><tr className="text-left text-xs text-ink-muted"><th className="py-2">Nama batch</th><th className="py-2 text-right">Berat tersortir</th></tr></thead><tbody>{rows.map((b,i)=><tr key={i}><td className="py-2">{b.name ?? b.batch_name ?? '-'}</td><td className="py-2 text-right">{kg(b.sorted_weight_kg ?? b.added_weight_kg)}</td></tr>)}</tbody></table> : <p className="text-sm text-ink-muted">Belum ada batch</p>
                                                })()}
                                            </td></tr>
                                        )}
                                    </Fragment>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            <section>
                <button type="button" onClick={() => setAdditionsOpen((value) => !value)} aria-expanded={additionsOpen} className="mb-2 flex items-center gap-1 text-sm font-bold">
                    {additionsOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}Riwayat tambah stok
                </button>
                {additionsOpen && <>
                {additions.isPending ? <div className="h-16 animate-pulse rounded-xl bg-surface" /> : additions.isError ? (
                    <div role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{additions.error instanceof Error ? additions.error.message : 'Gagal memuat riwayat tambah stok.'}<button onClick={() => additions.refetch()} className="ml-2 font-semibold underline">Coba lagi</button></div>
                ) : (additions.data ?? []).length === 0 ? <p className="rounded-xl bg-surface py-6 text-center text-sm text-ink-muted">Belum ada tambah stok.</p> : (
                    <div className="overflow-x-auto rounded-xl border border-surface-border">
                        <table className="w-full min-w-190 text-sm"><thead className="bg-surface text-left text-xs font-semibold"><tr><th className="px-4 py-2">Tanggal update</th><th className="px-4 py-2">Barang</th><th className="px-4 py-2">Batch kulak</th><th className="px-4 py-2 text-right">Berat ditambahkan</th><th className="px-4 py-2 text-center">Aksi</th></tr></thead>
                            <tbody className="divide-y divide-surface-border">{[...(additions.data ?? [])].sort((a,b) => b.added_at.localeCompare(a.added_at) || b.id-a.id).map(row => <tr key={row.id}>
                                <td className="px-4 py-2 whitespace-nowrap">{dateTime(row.added_at)}</td><td className="px-4 py-2">{row.product_name}</td><td className="px-4 py-2">{row.batch_code || `Kulak #${row.batch_id}`}</td><td className="px-4 py-2 text-right">{kg(row.weight_kg)}</td>
                                <td className="px-4 py-2"><div className="flex justify-center gap-2"><button title="Ubah" aria-label="Ubah riwayat" onClick={() => startEditAddition(row)} className="rounded-lg border border-brand p-1.5 text-brand"><Pencil size={14}/></button><button title="Hapus" aria-label="Hapus riwayat" onClick={() => { setDeletingAddition(row); setAdditionError('') }} className="rounded-lg border border-danger p-1.5 text-danger"><Trash2 size={14}/></button></div></td>
                            </tr>)}</tbody>
                        </table>
                    </div>
                )}
                </>}
            </section>

            <section>
                <button type="button" onClick={() => setCountsOpen((value) => !value)} aria-expanded={countsOpen} className="mb-2 flex items-center gap-1 text-sm font-bold">
                    {countsOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}Riwayat hitung ulang
                </button>
                {countsOpen && <>
                {counts.isPending ? <div className="h-16 animate-pulse rounded-xl bg-surface" /> : (counts.data ?? []).length === 0 ? (
                    <p className="rounded-xl bg-surface py-6 text-center text-sm text-ink-muted">Belum ada hitung ulang.</p>
                ) : (
                    <div className="overflow-x-auto rounded-xl border border-surface-border">
                        <table className="w-full min-w-190 text-sm">
                            <thead className="bg-surface text-left text-xs font-semibold"><tr><th className="px-4 py-2">Waktu</th><th className="px-4 py-2">Barang</th><th className="px-4 py-2 text-right">Sistem</th><th className="px-4 py-2 text-right">Hasil hitung</th><th className="px-4 py-2 text-right">Selisih</th><th className="px-4 py-2 text-right">Nilai susut</th><th className="px-4 py-2">Status</th><th className="px-4 py-2" /></tr></thead>
                            <tbody className="divide-y divide-surface-border">{counts.data!.map((c) => {
                                const off = c.status === 'cancelled'
                                return (
                                    <tr key={c.id} className={off ? 'text-ink-muted' : ''}>
                                        <td className="px-4 py-2 whitespace-nowrap">{dateTime(c.counted_at)}</td><td className="px-4 py-2">{c.product_name}</td>
                                        <td className="px-4 py-2 text-right">{kg(c.system_weight_kg)}</td><td className="px-4 py-2 text-right">{kg(c.counted_weight_kg)}</td>
                                        {(() => {
                                            // Some API responses return diff_kg as an absolute/zero value for
                                            // losses. Derive the signed difference from the recorded weights.
                                            const difference = numericKg(c.counted_weight_kg) - numericKg(c.system_weight_kg)
                                            return <td className={`px-4 py-2 text-right ${off ? 'line-through' : difference < 0 ? 'font-semibold text-danger' : ''}`}>{signedKg(difference)}</td>
                                        })()}
                                        <td className={`px-4 py-2 text-right ${off ? 'line-through' : ''}`}>{rupiah(c.loss_value)}</td>
                                        <td className="px-4 py-2 whitespace-nowrap text-xs">{off ? <span title={c.cancel_reason ?? ''}>Dibatalkan{c.cancel_reason ? ` (${c.cancel_reason})` : ''}</span> : 'Aktif'}</td>
                                        <td className="px-4 py-2 text-right">{latestActive.has(c.id) && <button onClick={() => setCancelling(c)} className="rounded-lg border border-danger px-3 py-1 text-xs font-semibold text-danger hover:bg-surface">Batalkan</button>}</td>
                                    </tr>
                                )
                            })}</tbody>
                        </table>
                    </div>
                )}
                </>}
            </section>

            {cancelling && <ReasonModal title="Batalkan hitung ulang" confirmLabel="Batalkan" onConfirm={cancel} onClose={() => setCancelling(null)}
                description={`Hitung ulang ${cancelling.product_name} (selisih ${kg(cancelling.diff_kg)}, ${rupiah(cancelling.loss_value)}) dibatalkan dan susutnya dikembalikan. Hanya hitung ulang terakhir untuk barang ini yang bisa dibatalkan.`} />}
            {counting && <StockCountModal product={counting} onClose={() => setCounting(null)} />}
            {adding && <StockAdditionModal onClose={() => setAdding(false)} />}
            {editingAddition && <Modal title="Ubah riwayat tambah stok" onClose={() => !additionBusy && setEditingAddition(null)} footer={<div className="grid grid-cols-2 gap-2"><button onClick={() => setEditingAddition(null)} className="rounded-xl border border-brand py-3 font-semibold text-brand">Batal</button><button disabled={additionBusy || !additionForm.product_id || !additionForm.batch_id || !parseKg(additionForm.weight) || !additionForm.date} onClick={() => void updateAddition()} className="rounded-xl bg-brand py-3 font-semibold text-white disabled:opacity-40">Simpan</button></div>}>
                <div className="space-y-3 text-sm"><label className="block">Tanggal update<input type="date" value={additionForm.date} onChange={e => setAdditionForm({...additionForm,date:e.target.value})} className="mt-1 w-full rounded-xl border border-surface-border px-4 py-2.5"/></label>
                    <label className="block">Barang<select value={additionForm.product_id} onChange={e => setAdditionForm({...additionForm,product_id:e.target.value})} className="mt-1 w-full rounded-xl border border-surface-border px-4 py-2.5">{products.map(p => <option key={p.product_id} value={p.product_id}>{p.name}</option>)}</select></label>
                    <label className="block">Batch kulak<select value={additionForm.batch_id} onChange={e => setAdditionForm({...additionForm,batch_id:e.target.value})} className="mt-1 w-full rounded-xl border border-surface-border px-4 py-2.5">{purchases.map(p => <option key={p.id} value={p.id}>{p.code || `Kulak #${p.id}`}</option>)}</select></label>
                    <label className="block">Berat ditambahkan (kg)<input inputMode="decimal" value={additionForm.weight} onChange={e => setAdditionForm({...additionForm,weight:e.target.value})} className="mt-1 w-full rounded-xl border border-surface-border px-4 py-2.5"/></label>
                    {additionError && <p role="alert" className="text-danger">{additionError}</p>}
                </div>
            </Modal>}
            {deletingAddition && <Modal title="Hapus riwayat tambah stok?" onClose={() => !additionBusy && setDeletingAddition(null)} footer={<div className="grid grid-cols-2 gap-2"><button onClick={() => setDeletingAddition(null)} className="rounded-xl border border-brand py-3 font-semibold text-brand">Batal</button><button disabled={additionBusy} onClick={() => void deleteAddition()} className="rounded-xl bg-danger py-3 font-semibold text-white">Hapus</button></div>}><p className="text-sm">Data {deletingAddition.product_name}, batch {deletingAddition.batch_code || `#${deletingAddition.batch_id}`} sebanyak {kg(deletingAddition.weight_kg)} akan dihapus dan stok terkait perlu dikoreksi.</p>{additionError && <p role="alert" className="mt-3 text-sm text-danger">{additionError}</p>}</Modal>}
        </div>
    )
}
