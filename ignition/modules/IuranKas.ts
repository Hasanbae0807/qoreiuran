import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys IuranKas. On QoreChain the deployer needs a registered ML-DSA-87 key
 * and a live EVM authorisation window first (see README: pnpm window open).
 */
export default buildModule("IuranKasModule", (m) => {
  const iuranKas = m.contract("IuranKas");
  return { iuranKas };
});
