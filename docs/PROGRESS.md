# Progress revisi

| ID | Item | Status |
|----|------|--------|
| R1 | Kasir: hapus peringatan "Berat melebihi stok tersortir" | Selesai |
| R2 | Laporan: tab Laba (grafik laba bersih harian) | Selesai |
| R3 | Kasir: sederhanakan popup "Konfirmasi diskon" | Selesai |
| R4 | Barang: hapus banner stok minus | Selesai |
| R5 | Nota: jam buka 06.00 - 21.00 (cetak browser, PDF, Bluetooth) | Selesai |
| R6 | Kulak: filter & sort Status | **BLOCKED BY BACKEND** |
| R7 | Stok: barang nonaktif di bawah | Selesai (helper `activeFirst` di `src/lib/util.ts`) |
| R8 | Barang: barang nonaktif selalu di bawah | Selesai (helper yang sama, tes di `src/lib/util.test.ts`) |
| R9 | Riwayat: hapus kolom Kasir, total kg di kartu Total penjualan | Kolom Kasir selesai. Baris kg **BLOCKED BY BACKEND** |

## R6: yang dibutuhkan dari backend

`GET /purchases` paginasi di server (frontend memanggil `per_page=50` dan hanya memuat halaman pertama).
Koleksi API hanya mendokumentasikan `jenis` dan `per_page`, jadi filter/sort di klien akan salah begitu ada lebih dari 50 kulak.

Parameter yang diminta:

- `status=belum_disortir|selesai_disortir` (opsional, tanpa param = semua). Arti "selesai" harus sama dengan frontend:
  `is_locked = true` ATAU `status_batch = selesai_disortir` ATAU `status_sortir = tersortir`.
- `sort=status` dengan `direction=asc|desc` (`asc` = Belum disortir dulu). Urutan kedua tetap `purchased_at desc, id desc`.
- Bisa dipakai bersama `jenis`, `per_page`, `page`, dan respons tetap memuat `meta` paginasi (`current_page`, `last_page`, `total`).

## R9: yang dibutuhkan dari backend

`GET /transactions` belum mengirim `summary.total_weight_kg` (tidak ada di koleksi API; tipe frontend hanya punya
`transactions_count, voided_count, subtotal_sum, discount_sum, total_sum`).

- Field: `summary.total_weight_kg`, string desimal seperti `"99.500"` (angka juga diterima).
- Isi: total berat terjual seluruh periode yang dipilih, tanpa transaksi void, tidak terpengaruh `search` dan halaman (sama seperti field summary lain).
- Frontend sudah siap: baris kg muncul otomatis begitu field ini ada, dan tersembunyi selama belum ada.
