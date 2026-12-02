# QoreIuran — Kas RT/RW On-Chain

Iuran warga yang struknya tidak bisa dipalsukan. Ketua RT membuat iuran (nama,
nominal, tenggat); warga membayar QOR; setiap pembayaran tercatat on-chain
(pembayar + nominal + waktu) sehingga siapa pun bisa mengaudit saldo kas dan
daftar pembayar. Dibangun untuk **QoreChain "Build Before Q-Day" — Quantum
Pass**.

> **AI-assisted code disclosure (wajib per Rules):** Kode proyek ini ditulis
> dengan bantuan AI (Muse). Kode di bawah ini dipahami dan dapat dijelaskan
> oleh tim: satu kontrak Solidity kecil + test Hardhat + frontend satu halaman.
> Lihat "Cara kerja" di bawah untuk penjelasan lengkapnya.

## Kenapa QoreChain

Setiap transaksi EVM di QoreChain masuk lewat **jendela otorisasi** yang
dibuka dengan **hybrid signature (secp256k1 + ML-DSA-87, FIPS 204)**. Jadi
setiap bayaran iuran bukan sekadar transfer biasa — ia adalah transaksi
hybrid-signed yang kuncinya terdaftar on-chain dan verifikasinya bisa dicek
publik lewat REST (`pqc_hybrid_verify` = `verified`) dan explorer.

## Cara kerja

1. **Ketua RT** bikin iuran: `buatIuran(nama, nominal, tenggat)` — mis.
   "Iuran Keamanan November", 0.01 QOR, tenggat 7 hari.
2. **Warga** bayar lewat QoreX: `bayar(id)` dengan nilai pas sama nominal.
   Satu alamat hanya bisa bayar sekali per iuran; bayar lewat tenggat ditolak.
   Event `IuranDibayar` = struk on-chain.
3. **Siapa pun** bisa cek: `saldoKas(id)` dan `daftarPembayar(id)` — kas RT
   transparan tanpa perlu percaya bendahara.
4. **Ketua** menarik dana terkumpul: `tarikDana(id)` — hanya ketua, hanya
   sekali, seluruh saldo dikirim ke alamat ketua.

## Struktur proyek

| File | Isi |
| --- | --- |
| `contracts/IuranKas.sol` | Kontrak iuran (buat · bayar · cek · tarik) |
| `test/IuranKas.ts` | 6 test Hardhat (happy path + semua penolakan) |
| `ignition/modules/IuranKas.ts` | Modul deploy Hardhat Ignition |
| `scripts/window.ts` | Helper jendela otorisasi EVM (dari template QoreChain) |
| `scripts/deploy-manual.ts` | Deploy langsung via viem (jalur yang terbukti jalan di testnet) |
| `scripts/demo.ts` | Skenario demo on-chain: buat iuran → bayar → cek struk → tarik dana |

## Status testnet (terverifikasi 1 Des 2026)

| Item | Nilai |
| --- | --- |
| Kontrak `IuranKas` | `0xae90d66c1aa407589e9bf58d3f10146aed904b85` |
| Tx deploy | `0x2260d4b6339618cc29e976a485435ed716df2f4c8bf38cf17ffb544e18016570` |
| Tx buka jendela (hybrid) | `D794EC865B5FB41CA6581022DA3A61EBF176E14799761818F7C360E356CD3B49` — `pqc_hybrid_verify`: **verified** (dilithium5 / ML-DSA-87) |
| Demo on-chain (iuran id 0) | buat `0x841cca62…03e182` · bayar 0,01 QOR `0x56ad7f46…91697b9` · tarik `0x79a5c8f6…0c1265` |

Demo bisa direproduksi: buka jendela (`pnpm window open`), lalu
`DEMO_CONTRACT=0xae90d66c1aa407589e9bf58d3f10146aed904b85 pnpm demo`.
Catatan: deploy lewat Hardhat Ignition (`pnpm deploy:testnet`) pada
1 Des melaporkan batch sukses tetapi tidak mencatat transaksi apa pun
on-chain; deploy yang terverifikasi di atas memakai `pnpm deploy:manual`.

## Setup

```sh
pnpm install
cp .env.example .env   # isi PRIVATE_KEY + QORE_PQC_RECOVERY_CODE (akun testnet sekali pakai)
```

Akun testnet sekali pakai — JANGAN pakai wallet berisi dana asli. Buat kunci
baru dan recovery code baru khusus proyek ini (lihat Workshop 1 QoreChain).

## Build dan test (lokal, tanpa testnet)

```sh
pnpm build   # hardhat build
pnpm test    # hardhat test, di jaringan simulasi lokal — 6 test
```

## Deploy ke testnet QoreChain (qorechain-diana, chain id 9800)

```sh
pnpm window status     # alamat akun (qor1... + 0x...), kunci PQC, jendela
# isi saldo dulu di faucet: https://dashboard.qorechain.io/faucet (100 QOR / 24 jam)
pnpm window register   # sekali per akun: daftarkan kunci ML-DSA-87 (~0.09 QOR)
pnpm window open       # buka jendela otorisasi: 600 blok, 5 transaksi
pnpm deploy:testnet    # deploy IuranKas via Hardhat Ignition
```

Verifikasi hybrid signature transaksi pembuka jendela:

```sh
curl -s https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/<HASH> \
  | jq '.tx_response.events[] | select(.type=="pqc_hybrid_verify")'
# => "status": "verified" + signature ML-DSA-87 4.627 byte
```

Explorer: https://explore.qore.network (pilih Testnet).

## Jaringan

| Jaringan | EVM chain id | RPC |
| --- | --- | --- |
| Testnet (`qorechain-diana`) | 9800 | `https://evm-testnet.qore.host` |
| Mainnet (`qorechain-vladi`) | 9801 | `https://evm.qore.host` |

## Lisensi

Apache-2.0. Dibangun selama event Build Before Q-Day (4 Nov – 2 Des 2026).
