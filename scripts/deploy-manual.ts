/**
 * deploy-manual.ts - deploy IuranKas langsung via viem (bypass Ignition).
 * Dipakai karena run Ignition 1 Des tidak mencatat tx apa pun on-chain
 * (jendela utuh, getCode kosong) walau melaporkan batch sukses.
 * Pakai: pnpm deploy:manual   (butuh jendela EVM live: pnpm window open)
 */
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync } from "fs";

const RPC = "https://evm-testnet.qore.host";
const chain = {
  id: 9800,
  name: "QoreChain Testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
} as const;

async function main() {
  const pk = process.env.PRIVATE_KEY;
  if (!pk) throw new Error("PRIVATE_KEY tidak ada di .env");
  const account = privateKeyToAccount((pk.startsWith("0x") ? pk : `0x${pk}`) as `0x${string}`);
  const art = JSON.parse(readFileSync("artifacts/contracts/IuranKas.sol/IuranKas.json", "utf8"));

  const pub = createPublicClient({ chain, transport: http(RPC) });
  const wal = createWalletClient({ account, chain, transport: http(RPC) });

  console.log(`deployer: ${account.address}`);
  console.log(`nonce   : ${await pub.getTransactionCount({ address: account.address })}`);
  console.log(`saldo   : ${await pub.getBalance({ address: account.address })} wei`);

  const hash = await wal.deployContract({ abi: art.abi, bytecode: art.bytecode as `0x${string}`, gas: 3_000_000n });
  console.log(`deploy tx: ${hash}`);
  const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
  console.log(`status   : ${receipt.status}`);
  console.log(`contract : ${receipt.contractAddress}`);
  console.log(`gasUsed  : ${receipt.gasUsed}`);
  if (!receipt.contractAddress) throw new Error("receipt tanpa contractAddress");
  const code = await pub.getCode({ address: receipt.contractAddress });
  console.log(`getCode  : ${code ? `${(code.length - 2) / 2} byte` : "KOSONG"}`);
  const jumlah = await pub.readContract({ address: receipt.contractAddress, abi: art.abi, functionName: "jumlahIuran" });
  console.log(`jumlahIuran(): ${jumlah}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
