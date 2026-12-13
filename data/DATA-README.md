# Pena — Solana Perps Radar dataset (LIVE snapshot)

Tanggal fetch: **3 Desember 2026, ~21:12–21:50 WIB** (14:12–14:50 UTC).
File: `snapshot.json` (universe perps) + `peers.json` (peer set untuk fitting model).
Sumber: DeFiLlama `https://api.llama.fi/protocols` (9.171 protokol) + CoinGecko API gratis
(`https://api.coingecko.com/api/v3`) + DeFiLlama fees API + venue APIs (gagal — lihat bawah).
**Tidak ada angka yang dikarang.** Semua field yang tidak bisa diverifikasi diisi `null`
dan alasannya dicatat di bawah.

## Ringkasan

| | Jumlah |
|---|---|
| Protokol perps Solana di `snapshot.json` | **49** |
| — sudah bertoken, mcap terverifikasi (`live`) | **10** |
| — sudah bertoken tapi venue sunset/mati (`sunset`) | **5** |
| — token ada tapi mcap hanya dari DeFiLlama, tak ada di CoinGecko (`token_no_cg`) | **1** (PRDT) |
| — token ada di CoinGecko tapi tanpa mcap (`token_no_mcap`) | **1** (Hedgehog) |
| — simbol terdaftar di DeFiLlama tapi token tak terverifikasi (`unverified`) | **5** |
| — pre-token | **27** |
| Peer untuk fitting di `peers.json` | **88** (77 DeFiLlama + 11 extra terverifikasi CoinGecko) |
| — subset yang disarankan untuk fitting (`primary_chain_solana=true`) | **56** |
| Watchlist venue perps utama | **16** |

## Cara verifikasi status token (metode)

Field `mcap` DeFiLlama **tidak bisa dipercaya mentah-mentah**: dari 49 venue, DeFiLlama
hanya memberi mcap untuk 6 (PRDT, FlashTrade, Adrena, Divvy, Zeta, HXRO, Exotic — 7
sebenarnya), sementara token DRIFT, JUP, GMX, MNGO, PRCL, RBN, DUAL nyata ada tapi
`mcap=null` di DeFiLlama. Maka setiap venue kunci dicek ke CoinGecko:

1. `GET /coins/list` (21.084 koin) — ground truth ID CoinGecko. Menangkap jebakan:
   `jupiter` ternyata **Jupiter Project** (token lain, mcap $160K), sedangkan JUP yang
   benar adalah **`jupiter-exchange-solana`** (mcap $734,8M). `hxro-network` 404,
   yang benar **`hxro`**. `dual-finance` tidak ada, yang benar **`dual`**.
2. `GET /coins/markets?ids=...` — mcap + simbol live per batch.
3. `GET /coins/{id}` — `genesis_date` untuk `listed_at`. **Hasil: `genesis_date`
   null untuk ke-12 token yang dicek** (JUP, DRIFT, ZEX, GMX, MNGO, PRCL, RBN, DUAL,
   DVY, FAF, JLP, HEDGEHOG). Jadi `listed_at` hanya diisi bila tanggal TGE/launch
   terverifikasi lewat pencarian web (sumber dicatat di `notes`); selebihnya `null`.
4. `gecko_id` DeFiLlama ikut dicek: `adrena`, `psyoptions`, `dual-finance`,
   `predictions` (PRDT), `synthetify-token` **tidak ada** di `/coins/list`
   (kemungkinan delisted / tidak pernah listing).
5. `listed_at` yang terverifikasi web: DRIFT **2024-05-16** (TGE), JUP **2024-01-31**
   (airdrop Jupuary), ZEX **2024-06-26** (TGE), GMX **2021-09-01**, MNGO **2021-08-12**
   (ICO, tanggal aproksimasi — penjualan 24 jam berakhir 12 Agt 2021).

## Venue + status token

| Venue (slug) | TVL | Token | mcap USD | listed_at | Status |
|---|---|---|---|---|---|
| jupiter-perpetual-exchange | $522,2M | JUP | 734.815.256 | 2024-01-31 | live |
| phoenix-perp | $23,8M | — | null | null | pre_token |
| gmx-solana | $20,6M | GMX | 88.471.224 | 2021-09-01 | live |
| bulk | $7,1M | — | null | null | pre_token |
| turboflow-perps | $6,8M | — | null | null | pre_token |
| bumpin-trade | $3,7M | — | null | null | pre_token |
| ribbon | $2,7M | RBN | 1.025.426 | null | live (options vault) |
| pascal | $1,65M | — | null | null | pre_token |
| katana | $951K | — | null | null | pre_token |
| true-dex | $617K | — | null | null | pre_token |
| drift-trade | $540K* | DRIFT | 7.296.900 | 2024-05-16 | live |
| psyoptions | $456K | PSY? | null | null | unverified |
| lavarage | $326K | — | null | null | pre_token |
| prdt | $315K | PRDT | 2.385.936† | null | token_no_cg |
| wasabi-perps | $307K | — | null | null | pre_token |
| flashtrade | $208K | FAF | 85.076 | null | **sunset — tutup 31 Agt 2026** |
| 01 | $110K | — | null | null | pre_token |
| hedgehog-markets | $46K | HEDGEHOG | null | null | token_no_mcap |
| adrena-protocol | $43K* | ADX | 43.434† | null | **sunset — winding down** |
| mango-markets-v4-perps | $14,7K | MNGO | 35.346.985 | 2021-08-12 | **sunset — wind-down Jan 2025** |
| divvy.bet | $9,6K | DVY | 192.444 | null | live |
| parcl-v2 / parcl-v3 | $5,4K / $840 | PRCL | 4.049.966 | null | live (satu token, jangan double-count) |
| zeta | $0* | ZEX | 116.753 | 2024-06-26 | **sunset — ZEX winding down Jul 2026** |
| hxro-network | $0 | HXRO | 982.539 | null | live |
| exotic-markets | $3,8K | EXO | 31.554 | null | live (exotic options) |
| dual-finance | $179K | DUAL | 14.514.784 | null | live |
| lainnya (27 venue) | < $100K | — | null | null | pre_token / unverified |

\* TVL DeFiLlama meragukan — lihat "Peringatan TVL Drift" di bawah.
† mcap dari DeFiLlama saja (tidak terverifikasi CoinGecko).

**Venue sunset (jangan dipakai sebagai komparator "hidup"):** FlashTrade (tutup
31 Agt 2026, posisi ditutup paksa 2 Sep 2026), Adrena (maintenance Nov 2025; user
disuruh tutup posisi & withdraw Agt 2026), Zeta (TVL 0; ZEX winding down Jul 2026,
migrasi BULLET dibatalkan), Mango (SEC settlement Sep 2024, wind-down Jan 2025).

**Catatan JLP:** Jupiter Perps tidak punya token sendiri selain JUP (governance
Jupiter). JLP adalah token LP-nya: CoinGecko `jupiter-perpetuals-liquidity-provider-token`,
mcap **$635.548.819** per 3 Des 2026. Tidak dimasukkan sebagai `mcap_usd` venue
(karena JLP bukan token governance); dicatat di `notes` Jupiter.

## Peer set (`peers.json`) — untuk fitting model

- **Definisi:** semua protokol dengan `chains` mengandung Solana **dan** `mcap != null`
  di DeFiLlama yang sama → **77** protokol.
- **Masalah:** DeFiLlama `mcap` kehilangan token-token besar Solana (JUP, DRIFT, RAY,
  PYTH, KMNO, JTO, MET, ORCA, MNDE). Kalau fitting hanya pakai 77 itu, sampelnya
  bias ke small-cap + CEX. Maka ditambah **11 extra terverifikasi CoinGecko**
  (`source=coingecko_verified_extra`): RAY, ORCA, KMNO, PYTH, JTO, MET, MNDE, SLND,
  SANCTUM, JUP, DRIFT. Total **88** baris.
- **Rekomendasi fitting:** filter `primary_chain_solana=true` → **56** baris
  (47 DeFiLlama + 9 extra). Ini membuang CEX (OKX $1,7Miliar, Gate, MEXC, …) dan
  protokol multi-chain (Lido, THORChain, Renzo, …) yang mcap/TVL-nya bukan Solana-native.
  Field `primary_chain_solana` = `chain == "Solana"` di DeFiLlama.
- **Overlap:** baris dengan `also_in_perps_snapshot=true` juga ada di `snapshot.json`
  (venue perps yang sudah bertoken). Parcl V2/V3 dan Mango V3/V4 berbagi satu token —
  jangan double-count mcap-nya.
- **Batas peer set:** SLND mcap 0,0 (token mati) dan SANCTUM mcap null tetap
  dimasukkan apa adanya supaya builder yang memutuskan; Kamino punya 3 slug DeFiLlama
  (`kamino-lend` dipakai sebagai primer, TVL-nya hanya Lend).

## Peer set yang dipakai model (`peers-expanded.json`) — 3 Des 2026

`peers.json` di atas adalah katalog mentah; yang dipakai fitting adalah
`peers-expanded.json` (**42 baris**), dibangun dari fetch segar DeFiLlama
`/api/protocols` 3 Des 2026 + 8 mcap CoinGecko terverifikasi (JUP, RAY, KMNO,
JTO, MET, ORCA, MNDE, DRIFT). Aturan build (skrip `data/build-peers-expanded.py`):

- `chains` mengandung Solana; kategori bukan CEX; **total TVL ≥ $100.000**
  (floor yang sama dengan snapshot — rasio mcap/TVL venue TVL kecil itu
  degeneratif, mis. Parcl $5,4K TVL vs $4Jt mcap = ×750); mcap > 0
  (PYTH/SLND/SANCTUM gugur karena mcap 0/null).
- **Rasio = mcap / TOTAL TVL**, bukan slice Solana — mcap token mencerminkan
  seluruh protokol, jadi pakai slice Solana akan melebih-lebihkan rasio
  protokol multi-chain.
- `token_status=sunset` dikeluarkan (flashtrade, adrena, mango V4 — rasio
  wind-down); dedupe per `gecko_id` (TVL tertinggi yang menang).
- `listed_at` = tanggal TGE dari snapshot kalau terverifikasi (5 peer),
  else `listedAt` DeFiLlama (tanggal pertama dilacak), else null.
  **32 dari 42** punya `listed_at` → walk-forward n=14.
- Sumber mcap: 31 DeFiLlama, 8 CoinGecko, 3 snapshot-terverifikasi.
  Kategori: 19 (Derivatives cuma 3: Jupiter, GMX, Drift — itu batas data
  kerasnya, lihat README).
- Median log-ratio set ini **×0,37** — jauh di bawah median perps ×8,26 —
  karena liquid staking/lending membawa TVL raksasa dengan multiple rendah.
  Suku kategori-lah yang mengangkat multiple perps kembali ke kisaran
  yang ditunjukkan peer perps sendiri (lihat README, "Expanded peer set").

## Floor & watchlist

- `floor_usd = 100.000`. Watchlist = venue **Derivatives / Prediction Market**
  dengan TVL ≥ floor, **plus 2 eksepsi bernama** di bawah floor: **Zeta** (TVL 0)
  dan **Adrena** ($43K) — keduanya venue kunci bersejarah dengan token live, dan
  TVL DeFiLlama-nya diketahui tidak merefleksikan produknya (lihat bawah).
  Total watchlist **16** slug, diurutkan TVL menurun.
- Seluruh universe 49 protokol tetap ada di `protocols` (bukan hanya yang ≥ floor)
  supaya model builder bisa screening sendiri.

## Field live yang berhasil didapat vs null

| Field | Hasil |
|---|---|
| `tvl_usd`, `change_7d` | ✅ semua dari DeFiLlama `/api/protocols` |
| `mcap_usd`, `gecko_id`, `symbol` | ✅ 16 baris bermcap (lihat tabel); sisanya null — terverifikasi tidak ada / tidak terlacak |
| `listed_at` | ✅ **46 dari 49** (6 sudah ada dari build awal + 40 diisi dari DeFiLlama `listedAt` — tanggal pertama dilacak, 3 Des 2026; 3 tanpa tanggal: ribbon, pokeliquid, sour-finance). Sebelumnya hanya 6, karena `genesis_date` CoinGecko null semua. |
| `fees_24h_usd` | ⚠️ hanya **11 dari 49** (DeFiLlama `/summary/fees/{slug}?dataType=dailyFees`): Jupiter Perps $225.986, GMX Solana $55.399, Bulk $15.132, Katana $11.909, Phoenix $5.508, True DEX $1.455, Turboflow $822, Lavarage $28, Cardboard $0, Olive $0,17, Seeryx $0,37. 29 slug mengembalikan HTTP 400 (tidak ada dimensi fees), 4 slug (Drift, FlashTrade, Adrena, Mango V4) mengembalikan record tanpa total — semua null. |
| `funding_rate_pct_8h` | ⚠️ **2 dari 49** (CoinGecko derivatives: GMX Solana −0,1142%/8h, Phoenix +0,1000%/8h — median lintas ticker venue; sisanya null, lihat "Kenapa funding & OI" di bawah) |
| `open_interest_usd` | ⚠️ **2 dari 49** (CoinGecko derivatives: GMX Solana $155.030.530, Phoenix $41.476.398 — OI total venue × harga BTC; sisanya null) |
| `points_program` | `false` semua — tidak ada program poin **aktif** yang terkonfirmasi per 3 Des 2026 (Drift FUEL selesai Nov 2025; Flash Voltage Points berakhir saat shutdown; Adrena points berakhir saat wind-down; Zeta Z-Score berakhir saat TGE). Bukan berarti tidak pernah ada. |

### Kenapa funding & OI hampir semua null (jangan di-fake)

- **CoinGecko derivatives (3 Des 2026, gratis, tanpa key) — BERHASIL untuk
  2 venue.** `/derivatives/exchanges?include_tickers=all` memberi OI total
  venue (`open_interest_btc` × harga BTC $54.847) dan funding rate per
  ticker (median lintas ticker venue dipakai sebagai ringkasan venue):
  **GMX Solana** — OI $155.030.530 (2.826,6 BTC), funding median −0,1142%/8h
  (91 ticker); **Phoenix** — OI $41.476.398 (756,22 BTC), funding median
  +0,1000%/8h (116 ticker). Funding adalah median lintas ticker, diambil
  sebagai rate 8h (konvensi perpetual; interval-nya exchange-defined, jadi
  nilainya ringkasan venue, bukan quote 8h per market). CoinGecko TIDAK
  mendaftar venue perps Solana lain (Drift, Jupiter Perps, Zeta, FlashTrade,
  Adrena tidak ada di `/derivatives/exchanges`) — jadi hanya 2 venue yang
  bisa diisi dari feed publik ini.
- **Drift API (`api.drift.trade`, `dlob.drift.trade`):** DNS resolve ke `198.18.204.14/15`
  (range CGNAT/sinkhole VM ini) dan koneksi TCP gagal (`curl` 000). **Tidak terbukti
  down** — hanya tidak terjangkau dari VM ini. Perlu dicek dari mesin lain / browser.
- **Zeta API (`api.zeta.markets`):** HTTP **403** (Cloudflare) — diblokir dari VM ini.
- **Jupiter/JLP stats:** `api.jup.ag/tokens/v1/tagged/jlp` 404; `stats.jup.ag/api/perps`
  404. Endpoint stats JLP yang benar belum ketemu; mcap JLP diambil dari CoinGecko.
- **DeFiLlama derivatives overview** (`/overview/derivatives`) — endpoint OI-nya
  sekarang **paywalled** ("Upgrade to the paid API plan"). `/summary/derivatives/{slug}`
  juga paywalled.
- **Fees (di-cek ulang 3 Des ~23:00):** Drift, FlashTrade, Adrena mengembalikan
  record dengan `total24h: null` (hanya `totalAllTime` ada) — fee 24h memang
  tidak tersedia di DeFiLlama untuk mereka. Mango V4: "not found". Jadi fee
  tetap **11 dari 49**. Di UI, panel detail tiap venue menampilkan funding /
  OI / fee, atau "not reported" beserta alasan di atas.

## Peringatan TVL Drift (penting untuk model)

DeFiLlama mencatat Drift TVL **$540.214** dengan metodologi "sum across all program
token accounts". Riwayat TVL Drift di DeFiLlama sendiri menunjukkan penurunan stabil
dari ~$10 juta (awal 2022) ke $540K — sementara Drift adalah venue perps terbesar
kedua Solana dari sisi volume/OI. Angka ini **sangat tidak konsisten** dengan skala
produknya dan kemungkinan adapter-nya hanya menghitung subset akun (mis. insurance
fund / vault tertentu), bukan total simpanan user. **Jangan pakai TVL Drift DeFiLlama
sebagai fitur tanpa cross-check ke API Drift / dashboard Drift.** TVL venue lain
(Jupiter $522M, Phoenix $23,8M, dst.) tidak menunjukkan anomali serupa, tapi tetap
berasal dari satu sumber yang sama.

## Yang belum terverifikasi / gap data

1. **Funding rate + OI live** semua venue — butuh akses API Drift/Jupiter/Zeta dari
   luar VM ini, atau ambil dari dashboard publik (app.drift.trade, perps.jup.ag)
   lewat browser. Alternatif gratis: DeFiLlama kini paywall untuk OI; coba
   Artemis/Dune (butuh akun) atau baca on-chain langsung (program Drift/Zeta).
2. **`listed_at`** untuk 11 token live lain (FAF, DVY, PRCL, RBN, DUAL, HXRO, EXO,
   ADX, PRDT, HEDGEHOG, JLP) — butuh riset TGE per token (CoinGecko tidak menyediakan).
3. **PRDT** — mcap hanya dari DeFiLlama ($2.385.936); token tidak ketemu di CoinGecko.
   Verifikasi via kontrak Solana / PRDT docs sebelum dipakai di fit.
4. **ADX** — CoinGecko `/coins/list` tidak memuat `adrena`, tapi halaman web
   CoinGecko-nya ada (mcap $42.624, "trading stopped"). mcap dipakai dari DeFiLlama;
   anggap mendekati nol dan tidak likuid.
5. **PsyOptions (PSY), Synthetify (SNY), Mooncake (RTX), DropCopy (DROP), Bust
   (BUST)** — DeFiLlama mencantumkan simbol tapi tanpa mcap dan tanpa listing
   CoinGecko. Status token belum terverifikasi; jangan diasumsikan pre-token murni.
6. **01 exchange** — CoinGecko `01-token` tidak diatribusikan (kemungkinan token
   lain); 01 dianggap pre-token sampai ada bukti.
7. **DUAL** — CoinGecko mendaftarkan platform ethereum/base, bukan Solana; ada
   mismatch rantai. Verifikasi sebelum dipakai.
8. **Points program** — `false` = "tidak ada program aktif yang ditemukan", bukan
   audit lengkap tiap venue. Bulk / Turboflow / Pascal / Phoenix / Bumpin belum
   dicek satu-per-satu ke docs-nya; kalau model butuh sinyal ini, cek situs masing-masing.
9. **Fees Drift/Flash/Adrena/Mango** null bukan berarti nol — DeFiLlama tidak
   melacaknya. Fee Drift yang sebenarnya besar (venue top-2 volume).
10. **Snapshot ini statis** (3 Des 2026). mcap bergerak per menit (JUP berubah
    $733,2M → $734,8M dalam ~30 menit saat fetch). Re-fetch sebelum fitting final.

## Skema `snapshot.json`

```json
{"as_of":"2026-12-03","source":"DeFiLlama + CoinGecko + venue APIs","floor_usd":100000,
 "protocols":[{"slug","name","category","chains":["Solana"],"tvl_usd","change_7d",
 "mcap_usd","listed_at","gecko_id","symbol","venue_url","funding_rate_pct_8h",
 "open_interest_usd","fees_24h_usd","points_program","token_status","notes"}],
 "watchlist":["slug venue perps utama, urut TVL"]}
```

`token_status`: `live` | `sunset` | `pre_token` | `token_no_cg` | `token_no_mcap` |
`unverified`. `notes` berisi alasan + sumber per baris. `peers.json` punya field
tambahan `source` (`defillama` / `coingecko_verified_extra`),
`primary_chain_solana`, `also_in_perps_snapshot`.
