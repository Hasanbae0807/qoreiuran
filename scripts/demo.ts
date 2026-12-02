/**
 * demo.ts - skenario demo on-chain QoreIuran di testnet QoreChain.
 *
 * Menjalankan alur lengkap terhadap kontrak IuranKas yang sudah ter-deploy:
 *   1. buatIuran("Iuran Keamanan Desember", 0.01 QOR, tenggat +7 hari)
 *   2. bayar(id) dengan nilai pas
 *   3. baca balik saldoKas + daftarPembayar + sudahBayar (struk publik)
 *   4. tarikDana(id) oleh ketua
 *
 * Untuk demo satu-akun: akun deployer yang sama memerankan ketua sekaligus
 * warga pertama (kontrak tidak melarang; struk tetap tercatat on-chain).
 *
 * Pakai: DEMO_CONTRACT=0x... pnpm demo
 * Semua tx hash dicetak untuk dipakai di video + halaman proyek.
 */
import { createPublicClient, createWalletClient, http, parseEther, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const RPC = "https://evm-testnet.qore.host";
const chain = {
  id: 9800,
  name: "QoreChain Testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
} as const;

const ABI = [
  { type: "function", name: "buatIuran", stateMutability: "nonpayable", inputs: [{ name: "nama", type: "string" }, { name: "nominal", type: "uint256" }, { name: "tenggat", type: "uint256" }], outputs: [{ name: "id", type: "uint256" }] },
  { type: "function", name: "bayar", stateMutability: "payable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { type: "function", name: "tarikDana", stateMutability: "nonpayable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { type: "function", name: "saldoKas", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "daftarPembayar", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "address[]" }] },
  { type: "function", name: "sudahBayar", stateMutability: "view", inputs: [{ type: "uint256" }, { type: "address" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "jumlahIuran", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;

async function main() {
  const contract = process.env.DEMO_CONTRACT as `0x${string}` | undefined;
  if (!contract) throw new Error("Set DEMO_CONTRACT=<alamat kontrak ter-deploy>");
  const pk = process.env.PRIVATE_KEY;
  if (!pk) throw new Error("PRIVATE_KEY tidak ada di .env");

  const account = privateKeyToAccount((pk.startsWith("0x") ? pk : `0x${pk}`) as `0x${string}`);
  const pub = createPublicClient({ chain, transport: http(RPC) });
  const wal = createWalletClient({ account, chain, transport: http(RPC) });

  console.log(`akun demo : ${account.address}`);
  console.log(`kontrak   : ${contract}`);

  const nominal = parseEther("0.01");
  const tenggat = BigInt(Math.floor(Date.now() / 1000) + 7 * 24 * 3600);

  // 1. Ketua membuat iuran
  const h1 = await wal.writeContract({ address: contract, abi: ABI, functionName: "buatIuran", args: ["Iuran Keamanan Desember", nominal, tenggat] });
  await pub.waitForTransactionReceipt({ hash: h1 });
  const id = (await pub.readContract({ address: contract, abi: ABI, functionName: "jumlahIuran" })) - 1n;
  console.log(`[1] buatIuran  id=${id}  tx=${h1}`);

  // 2. Warga membayar (nilai pas)
  const h2 = await wal.writeContract({ address: contract, abi: ABI, functionName: "bayar", args: [id], value: nominal });
  await pub.waitForTransactionReceipt({ hash: h2 });
  console.log(`[2] bayar      id=${id}  tx=${h2}`);

  // 3. Struk publik: siapa pun bisa membaca balik
  const saldo = await pub.readContract({ address: contract, abi: ABI, functionName: "saldoKas", args: [id] });
  const pembayar = await pub.readContract({ address: contract, abi: ABI, functionName: "daftarPembayar", args: [id] });
  const status = await pub.readContract({ address: contract, abi: ABI, functionName: "sudahBayar", args: [id, account.address] });
  console.log(`[3] saldoKas=${formatEther(saldo)} QOR  pembayar=${JSON.stringify(pembayar)}  sudahBayar=${status}`);

  // 4. Ketua menarik dana
  const h3 = await wal.writeContract({ address: contract, abi: ABI, functionName: "tarikDana", args: [id] });
  const r3 = await pub.waitForTransactionReceipt({ hash: h3 });
  const saldoAkhir = await pub.readContract({ address: contract, abi: ABI, functionName: "saldoKas", args: [id] });
  console.log(`[4] tarikDana  id=${id}  tx=${h3}  status=${r3.status}  saldoKasAkhir=${formatEther(saldoAkhir)} QOR`);
  console.log("DEMO SELESAI");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
