import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";

describe("IuranKas", async () => {
  // Runs on Hardhat's simulated network; no QoreChain endpoint is needed.
  const { viem } = await network.create();
  const [ketua, warga1, warga2] = await viem.getWalletClients();
  const testClient = await viem.getTestClient();
  const nominal = 1000000000000000n; // 0.001 QOR

  async function latestTimestamp(): Promise<bigint> {
    const publicClient = await viem.getPublicClient();
    const block = await publicClient.getBlock();
    return block.timestamp;
  }

  async function deploy() {
    return viem.deployContract("IuranKas");
  }

  async function buatIuran(kas: Awaited<ReturnType<typeof deploy>>) {
    const tenggat = (await latestTimestamp()) + 7n * 24n * 3600n;
    await kas.write.buatIuran(["Iuran Keamanan November", nominal, tenggat], {
      account: ketua.account,
    });
    return { tenggat };
  }

  it("membuat iuran dengan ketua, nominal, dan tenggat yang benar", async () => {
    const kas = await deploy();
    const { tenggat } = await buatIuran(kas);
    const i = await kas.read.iuran([0n]);
    assert.equal(i[0], 0n);
    assert.equal(i[1].toLowerCase(), ketua.account.address.toLowerCase());
    assert.equal(i[2], "Iuran Keamanan November");
    assert.equal(i[3], nominal);
    assert.equal(i[4], tenggat);
    assert.equal(i[5], 0n);
    assert.equal(await kas.read.jumlahIuran(), 1n);
  });

  it("mencatat bayaran warga dan menolak bayar ganda", async () => {
    const kas = await deploy();
    await buatIuran(kas);
    await kas.write.bayar([0n], { account: warga1.account, value: nominal });
    assert.equal(await kas.read.sudahBayar([0n, warga1.account.address]), true);
    assert.equal(await kas.read.saldoKas([0n]), nominal);
    assert.equal(await kas.read.iuran([0n]).then((i) => i[6]), 1n);
    await assert.rejects(
      kas.write.bayar([0n], { account: warga1.account, value: nominal }),
      /sudah bayar/,
    );
  });

  it("menolak nominal yang tidak pas dan iuran yang tidak ada", async () => {
    const kas = await deploy();
    await buatIuran(kas);
    await assert.rejects(
      kas.write.bayar([0n], { account: warga1.account, value: nominal / 2n }),
      /nominal harus pas/,
    );
    await assert.rejects(
      kas.write.bayar([99n], { account: warga1.account, value: nominal }),
      /iuran tidak ada/,
    );
  });

  it("menolak bayar setelah tenggat", async () => {
    const kas = await deploy();
    const tenggat = (await latestTimestamp()) + 3600n;
    await kas.write.buatIuran(["Iuran Kilat", nominal, tenggat], {
      account: ketua.account,
    });
    await testClient.increaseTime({ seconds: 3601 });
    await testClient.mine({ blocks: 1 });
    await assert.rejects(
      kas.write.bayar([0n], { account: warga1.account, value: nominal }),
      /lewat tenggat/,
    );
  });

  it("ketua bisa menarik dana; warga lain tidak bisa; tarik dua kali ditolak", async () => {
    const kas = await deploy();
    await buatIuran(kas);
    await kas.write.bayar([0n], { account: warga1.account, value: nominal });
    await kas.write.bayar([0n], { account: warga2.account, value: nominal });
    await assert.rejects(
      kas.write.tarikDana([0n], { account: warga1.account }),
      /bukan ketua/,
    );
    await kas.write.tarikDana([0n], { account: ketua.account });
    assert.equal(await kas.read.saldoKas([0n]), 0n);
    assert.equal(await kas.read.iuran([0n]).then((i) => i[7]), true);
    await assert.rejects(
      kas.write.tarikDana([0n], { account: ketua.account }),
      /sudah ditarik/,
    );
  });

  it("daftar pembayar menampilkan semua warga yang membayar", async () => {
    const kas = await deploy();
    await buatIuran(kas);
    await kas.write.bayar([0n], { account: warga1.account, value: nominal });
    await kas.write.bayar([0n], { account: warga2.account, value: nominal });
    const daftar = await kas.read.daftarPembayar([0n]);
    assert.deepEqual(
      daftar.map((a: string) => a.toLowerCase()),
      [warga1.account.address.toLowerCase(), warga2.account.address.toLowerCase()],
    );
  });
});
