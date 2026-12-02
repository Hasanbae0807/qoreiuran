// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// @title IuranKas — Kas RT/RW On-Chain
/// @notice Iuran warga yang struknya tidak bisa dipalsukan. Ketua RT membuat
///         iuran (nama, nominal, tenggat); warga membayar QOR; setiap
///         pembayaran tercatat on-chain (pembayar + nominal + waktu) sehingga
///         siapa pun bisa mengaudit saldo kas dan daftar pembayar.
///         Dibangun untuk QoreChain "Build Before Q-Day" — Quantum Pass.
///         Setiap transaksi EVM di QoreChain masuk lewat jendela otorisasi
///         yang dibuka dengan hybrid signature (secp256k1 + ML-DSA-87),
///         jadi tiap bayaran iuran adalah transaksi hybrid-signed terverifikasi.
contract IuranKas {
    /// @notice Satu pungutan iuran (mis. "Iuran Keamanan November").
    struct Iuran {
        uint256 id;
        address ketua;
        string nama;
        uint256 nominal;
        uint256 tenggat;
        uint256 terkumpul;
        uint256 jumlahPembayar;
        bool ditarik;
    }

    /// @notice Jumlah iuran yang pernah dibuat (juga id iuran berikutnya).
    uint256 public jumlahIuran;

    /// @notice Detail tiap iuran berdasarkan id.
    mapping(uint256 => Iuran) public iuran;

    /// @notice Sudah bayar? iuran id -> alamat warga -> status.
    mapping(uint256 => mapping(address => bool)) public sudahBayar;

    /// @notice Daftar alamat pembayar tiap iuran (struk publik).
    mapping(uint256 => address[]) internal _pembayar;

    /// @notice Iuran baru dibuat oleh ketua RT.
    event IuranDibuat(
        uint256 indexed id,
        address indexed ketua,
        string nama,
        uint256 nominal,
        uint256 tenggat
    );

    /// @notice Warga membayar iuran — struk on-chain.
    event IuranDibayar(
        uint256 indexed id,
        address indexed warga,
        uint256 nominal,
        uint256 waktu
    );

    /// @notice Ketua menarik dana kas yang terkumpul.
    event DanaDitarik(uint256 indexed id, address indexed ketua, uint256 jumlah);

    /// @notice Buat iuran baru. Pemanggil menjadi ketua iuran ini.
    /// @param nama Nama iuran, mis. "Iuran Keamanan November".
    /// @param nominal Nominal per warga dalam wei (QOR).
    /// @param tenggat Batas akhir pembayaran (unix timestamp, harus di masa depan).
    /// @return id Id iuran yang baru dibuat.
    function buatIuran(
        string calldata nama,
        uint256 nominal,
        uint256 tenggat
    ) external returns (uint256 id) {
        require(nominal > 0, "nominal harus > 0");
        require(tenggat > block.timestamp, "tenggat harus di masa depan");
        id = jumlahIuran++;
        iuran[id] = Iuran({
            id: id,
            ketua: msg.sender,
            nama: nama,
            nominal: nominal,
            tenggat: tenggat,
            terkumpul: 0,
            jumlahPembayar: 0,
            ditarik: false
        });
        emit IuranDibuat(id, msg.sender, nama, nominal, tenggat);
    }

    /// @notice Bayar iuran. Nilai yang dikirim harus sama persis dengan nominal,
    ///         satu alamat hanya boleh bayar sekali per iuran.
    /// @param id Id iuran yang dibayar.
    function bayar(uint256 id) external payable {
        Iuran storage i = iuran[id];
        require(i.ketua != address(0), "iuran tidak ada");
        require(block.timestamp <= i.tenggat, "iuran sudah lewat tenggat");
        require(msg.value == i.nominal, "nominal harus pas");
        require(!sudahBayar[id][msg.sender], "sudah bayar");
        sudahBayar[id][msg.sender] = true;
        _pembayar[id].push(msg.sender);
        i.terkumpul += msg.value;
        i.jumlahPembayar += 1;
        emit IuranDibayar(id, msg.sender, msg.value, block.timestamp);
    }

    /// @notice Ketua menarik seluruh dana kas iuran yang terkumpul.
    ///         Hanya bisa sekali; dana dikirim ke alamat ketua.
    /// @param id Id iuran yang dananya ditarik.
    function tarikDana(uint256 id) external {
        Iuran storage i = iuran[id];
        require(i.ketua != address(0), "iuran tidak ada");
        require(msg.sender == i.ketua, "bukan ketua");
        require(!i.ditarik, "sudah ditarik");
        require(i.terkumpul > 0, "belum ada dana");
        i.ditarik = true;
        uint256 jumlah = i.terkumpul;
        i.terkumpul = 0;
        (bool ok, ) = payable(i.ketua).call{value: jumlah}("");
        require(ok, "transfer gagal");
        emit DanaDitarik(id, i.ketua, jumlah);
    }

    /// @notice Daftar alamat pembayar sebuah iuran (struk publik, bisa diaudit siapa pun).
    function daftarPembayar(uint256 id) external view returns (address[] memory) {
        return _pembayar[id];
    }

    /// @notice Saldo kas sebuah iuran yang belum ditarik.
    function saldoKas(uint256 id) external view returns (uint256) {
        return iuran[id].terkumpul;
    }
}
