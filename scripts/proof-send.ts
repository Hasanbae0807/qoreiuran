/**
 * proof-send.ts - QoreChain registration Step-4 proof transaction.
 *
 * Sends 0.000001 QOR (1 uqor) from the project account to itself with the
 * exact memo the build.qorechain.io registration page shows, signed hybrid
 * (secp256k1 + ML-DSA-87) via @qorechain/sdk's EthNativeSigner.
 *
 * Flow: derive account -> assert address -> sign -> REST simulate ->
 * broadcast (only if simulation passes) -> print hash/code/height.
 *
 * Usage: ./node_modules/.bin/tsx --env-file=.env scripts/proof-send.ts
 */
import { StargateClient } from "@cosmjs/stargate";
import {
  EthNativeSigner,
  deriveUnifiedAccount,
  isValidRecoveryCode,
  unifiedAccountFromSeed,
  type UnifiedAccount,
} from "@qorechain/sdk";

const REST = "https://api-testnet.qore.host";
const RPC = "https://rpc-testnet.qore.host";
const CHAIN_ID = "qorechain-diana";
const TARGET = "qor1qhlkmqa4nvf0mee7j8s4mkugnnfc5ul53upkzm";
const MEMO = "bbqd-link:PMMGJjSgRgH5";
const AMOUNT = [{ denom: "uqor", amount: "1" }]; // 0.000001 QOR = 1 uqor
const FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };

async function account(): Promise<UnifiedAccount> {
  const mnemonic = process.env.QORE_MNEMONIC?.trim();
  if (mnemonic) return deriveUnifiedAccount(mnemonic, 0);
  const key = process.env.PRIVATE_KEY?.trim();
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error("Set QORE_MNEMONIC, or PRIVATE_KEY as 0x followed by 64 hex characters, in .env");
  }
  const recoveryCode = process.env.QORE_PQC_RECOVERY_CODE?.trim();
  if (!recoveryCode || !isValidRecoveryCode(recoveryCode)) {
    throw new Error("QORE_PQC_RECOVERY_CODE missing or invalid in .env");
  }
  return unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.slice(2), "hex")), { recoveryCode });
}

async function accountSequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${address}`);
  if (!res.ok) throw new Error(`account query failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

async function main(): Promise<void> {
  const acc = await account();
  if (acc.cosmos !== TARGET) {
    throw new Error(`SAFETY ABORT: derived account ${acc.cosmos} != expected ${TARGET}`);
  }
  console.log(`from = to: ${acc.cosmos}`);
  console.log(`amount:    1 uqor (0.000001 QOR)`);
  console.log(`memo:      ${MEMO}`);

  const { accountNumber, sequence } = await accountSequence(acc.cosmos);
  console.log(`account_number: ${accountNumber}, sequence: ${sequence}`);

  const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: REST });
  const signBytesVersion = await signer.resolveSignBytesVersion(CHAIN_ID);
  const messages = [
    {
      typeUrl: "/cosmos.bank.v1beta1.MsgSend",
      value: { fromAddress: TARGET, toAddress: TARGET, amount: AMOUNT },
    },
  ];
  const params = { chainId: CHAIN_ID, accountNumber, sequence, fee: FEE, memo: MEMO, messages, signBytesVersion };

  // 1) Sign locally and simulate the exact signed bytes over REST.
  const signed = signer.sign(params);
  const txBytesB64 = Buffer.from(signed.txRawBytes).toString("base64");
  const simRes = await fetch(`${REST}/cosmos/tx/v1beta1/simulate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tx_bytes: txBytesB64 }),
  });
  const simBody = (await simRes.json()) as Record<string, unknown>;
  if (!simRes.ok) {
    console.error(`SIMULATE FAILED: HTTP ${simRes.status}: ${JSON.stringify(simBody).slice(0, 500)}`);
    process.exitCode = 2;
    return;
  }
  const gasInfo = simBody.gas_info as { gas_used?: string } | undefined;
  console.log(`simulate: OK (gas_used estimate ${gasInfo?.gas_used ?? "?"})`);

  // 2) Broadcast the same params via the SDK transport.
  const transport = await StargateClient.connect(RPC);
  try {
    const res = await signer.signAndBroadcast(transport, params);
    console.log(`txhash:   ${res.transactionHash}`);
    console.log(`code:     ${res.code}`);
    console.log(`height:   ${res.height ?? "?"}`);
    console.log(`gasUsed:  ${res.gasUsed ?? "?"}`);
    if (res.code !== 0) {
      console.error(`BROADCAST FAILED on chain: ${res.rawLog ?? ""}`);
      process.exitCode = 3;
    }
  } finally {
    transport.disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
