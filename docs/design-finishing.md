# Design finishing — SELESAI (3 Des 2026, ~21:40 WIB)

Perintah user 3 Des ~21:10 WIB: tema + font itu AKHIRAN saja, setelah ke-12 fitur kelar.
Perintah user 3 Des ~21:10 WIB juga: tema boleh diminta ke Claude, tapi JANGAN
lebay warna-warni — pokoknya elegan; font dari dafont.com.

## Yang diputuskan

### Font display: Variels (Slide Shoot Type)
- Dipakai untuk judul + nama protokol besar saja (h1, `.top-pick h2`,
  `.detail-panel h2` lewat `--font-display` di `web/app.css`). Body dan semua
  angka tetap sans/mono sistem — serif tidak pernah menyentuh data.
- File lokal (tanpa CDN): `web/fonts/variels.woff2` (12,8 KB, yang dipakai)
  + `web/fonts/variels.ttf` (asli, 39 KB) + `web/fonts/VARIELS-LICENSE.txt`.
- Cakupan glyph diperiksa: semua karakter judul/nama protokol di data
  (A–Z, a–z, 0–9, `$ % & . , : ; - — – ' "` dan spasi) ada di cmap Variels.
- LISENSI (dicek 3 Des 2026, dicatat juga di `web/fonts.css`):
  dafont "Free for personal use"; catatan author di dalam zip:
  "This demo font just for PERSONAL USE ONLY. NO COMMERCIAL USE ALLOWED!"
  Lisensi komersial: slideshootype.com/variels-elegant-serif-font/
  Pemakaian di sini: entri demo hackathon non-komersial. Kalau proyek ini
  dipakai komersial, beli lisensi komersial dulu.

### Kandidat yang TIDAK dipilih (supaya tidak diulang)
- "Perfect Romantic" (TimelessType.co) — demo font, personal use only;
  goresan terlalu tipis/rapuh di ukuran display.
- "Adjust Smile DEMO VERSION" (TimelessType.co) — demo font, personal use
  only; terlalu tebal/tinggi, melawan brief "elegan, jangan lebay".
- "Elegant" (dafont) — halaman yang ketemu adalah font lain (handwritten,
  "inspired by play dough", 74 glyph, tanpa lisensi); bukan yang AV Type.
  "Elegante" (dafont) — halaman yang ketemu adalah font Techno karya Gustavo
  Lassala, bukan script. Keduanya ditolak: nama sama, font salah.

### Tema: gelap + elegan (tidak ada warna baru)
- Palet tetap seperti semula (nyaris-hitam + satu aksen hijau muted untuk
  FARM, amber lembut untuk MARGINAL, merah lembut untuk SKIP, border tipis).
  Tidak ada warna/neon/rainbow yang ditambahkan — sesuai "jangan lebay".
- Perubahan hanya tipografi: `--font-display` → Variels; heading display
  pakai weight 400 (Variels hanya punya Regular; faux-bold akan merusak).
- Claude (RAJA IBLIS) TIDAK diminta kode tema — tema yang sudah ada sudah
  sesuai arah (gelap + elegan + satu aksen kalem); tidak ada yang perlu
  diubah dari sisi warna.

### Kartu bot: tidak ada kerjaan font
- `bot/bot.py` tidak memakai font/PIL sama sekali (bot kirim teks/format,
  bukan gambar) — jadi tidak ada font yang dipasang di bot.

## Bug visual yang ditemukan + diperbaiki saat verifikasi (3 Des ~21:40 WIB)
- Layar sempit (390px): halaman meluber 79px ke kanan (scrollWidth 469,
  teks terpotong di tepi kanan). Penyebab: (1) grid `.board-layout` /
  `.top-pick` pakai `1fr` (= minmax(auto,1fr)) sehingga kolom tidak bisa
  menyusut di bawah min-content — tabel peers 580px di panel detail dan
  tag kategori nowrap ~375px ("Derivatives on Ethereum, Base, Arbitrum,
  Polygon, Binance, Solana") mendorong halaman melebar.
- Perbaikan (hanya CSS, di media query sempit): `minmax(0, 1fr)` untuk
  `.board-layout` + `.top-pick` (≤1100px), `min-width: 0` untuk anak
  `.board-layout`, `.tag { white-space: normal; }` (≤900px, tag membungkus).
- Terverifikasi di browser sungguhan (chrome-headless-shell): scrollWidth
  375 = lebar layout (390 − scrollbar 15px) di simple + pro + panel detail
  terbuka; desktop 1440 tetap 1425 (tanpa overflow). BUKAN disebabkan font —
  diuji dengan CSS lama (system-ui, tanpa Variels): scrollWidth tetap 469.
- Catatan jujur (diperbarui pasca-remediasi 3 Des): harness sekarang
  menghitung top pick dari data (FARM dengan net/hour tertinggi), bukan cek
  longgar "mengandung Phoenix". Top pick live adalah Bumpin Trade —
  $97,15/jam, FARM dengan net/hour tertinggi; Phoenix rank 1 by implied
  value tapi net/hour-nya $43,12.
