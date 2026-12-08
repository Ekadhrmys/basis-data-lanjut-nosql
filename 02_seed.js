// =============================================================================
// 02_seed.js  -  BaliExplore: data sintetis berbenih tetap (seed 20261126)
// Hasil identik pada setiap eksekusi (PRNG mulberry32, ObjectId & tanggal deterministik).
// Koleksi dikosongkan dengan deleteMany({}) agar validator tidak hilang.
// Jumlah: destinations 60 | packages 40 | departures 1.440 | customers 2.000 |
//         bookings 6.000 (terbesar) | transactions ~6.500 | reviews ~2.400
// =============================================================================
const dbx = db.getSiblingDB("baliexplore");

// ---------- utilitas deterministik ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261126);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
function pickN(arr, n) {
  const c = arr.slice();
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  return c.slice(0, Math.min(n, c.length));
}
function weighted(pairs) {           // [[nilai, bobot], ...]
  const total = pairs.reduce((s, p) => s + p[1], 0);
  let r = rnd() * total;
  for (const [v, w] of pairs) { if ((r -= w) <= 0) return v; }
  return pairs[pairs.length - 1][0];
}
const oid = (jenis, n) => ObjectId(("0000" + jenis.toString(16)).slice(-4) + ("00000000000000000000" + n.toString(16)).slice(-20));
const HARI = 86400000;
const HARI_INI = new Date("2026-11-26T00:00:00Z");     // tanggal acuan tetap
const tambahHari = (d, n) => new Date(d.getTime() + n * HARI);
const bulat = (x, k) => Math.round(x / k) * k;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

// ---------- 1. DESTINASI (60) ----------
// [nama, kabupaten, kategori[], lat, lng]  (koordinat perkiraan untuk keperluan akademik)
const RAW_DST = [
 ["Pantai Kuta","Badung",["pantai","selancar"],-8.7184,115.1686],["Pantai Seminyak","Badung",["pantai","kuliner"],-8.6914,115.1583],
 ["Pantai Jimbaran","Badung",["pantai","kuliner"],-8.7907,115.1625],["Pantai Nusa Dua","Badung",["pantai"],-8.8010,115.2325],
 ["Pura Uluwatu","Badung",["pura","budaya"],-8.8291,115.0849],["Pantai Padang Padang","Badung",["pantai","selancar"],-8.8112,115.1004],
 ["Pantai Melasti","Badung",["pantai"],-8.8450,115.1600],["Garuda Wisnu Kencana","Badung",["budaya","taman"],-8.8105,115.1677],
 ["Pura Tanah Lot","Tabanan",["pura","budaya"],-8.6212,115.0868],["Jatiluwih Rice Terraces","Tabanan",["sawah","alam"],-8.3688,115.1300],
 ["Pura Ulun Danu Beratan","Tabanan",["pura","danau"],-8.2753,115.1668],["Kebun Raya Bali Bedugul","Tabanan",["taman","alam"],-8.2744,115.1646],
 ["Air Terjun Munduk","Buleleng",["air_terjun","alam"],-8.2589,115.0720],["Pantai Pasut","Tabanan",["pantai"],-8.5900,115.0400],
 ["Ubud Monkey Forest","Gianyar",["satwa","alam"],-8.5188,115.2588],["Pasar Seni Ubud","Gianyar",["belanja","budaya"],-8.5069,115.2625],
 ["Tegallalang Rice Terrace","Gianyar",["sawah","alam"],-8.4312,115.2793],["Pura Tirta Empul","Gianyar",["pura","budaya"],-8.4153,115.3153],
 ["Goa Gajah","Gianyar",["situs","budaya"],-8.5232,115.2882],["Pura Gunung Kawi","Gianyar",["pura","situs"],-8.4185,115.3184],
 ["Air Terjun Tegenungan","Gianyar",["air_terjun","alam"],-8.5754,115.2907],["Bali Safari and Marine Park","Gianyar",["satwa","taman"],-8.5922,115.3475],
 ["Bali Bird Park","Gianyar",["satwa","taman"],-8.6070,115.2640],["Campuhan Ridge Walk","Gianyar",["alam","trekking"],-8.5090,115.2500],
 ["Puri Saren Ubud","Gianyar",["budaya","situs"],-8.5066,115.2625],["Pantai Sanur","Denpasar",["pantai","kuliner"],-8.6900,115.2630],
 ["Museum Bali","Denpasar",["museum","budaya"],-8.6560,115.2170],["Pasar Badung","Denpasar",["belanja","budaya"],-8.6570,115.2130],
 ["Taman Ayun","Badung",["pura","taman"],-8.5430,115.1700],["Pura Besakih","Karangasem",["pura","budaya"],-8.3742,115.4508],
 ["Taman Ujung","Karangasem",["taman","budaya"],-8.4500,115.6250],["Taman Tirta Gangga","Karangasem",["taman","budaya"],-8.4125,115.5875],
 ["Pantai Virgin","Karangasem",["pantai","snorkeling"],-8.5000,115.6700],["Pura Lempuyang Luhur","Karangasem",["pura","trekking"],-8.3961,115.6347],
 ["Pantai Amed","Karangasem",["pantai","snorkeling"],-8.3500,115.6600],["Tulamben USAT Liberty Wreck","Karangasem",["selam","pantai"],-8.2780,115.5940],
 ["Gunung Batur","Bangli",["gunung","trekking"],-8.2420,115.3750],["Kintamani Viewpoint","Bangli",["pemandangan","alam"],-8.2400,115.3400],
 ["Danau Batur","Bangli",["danau","alam"],-8.2600,115.3900],["Desa Trunyan","Bangli",["desa","budaya"],-8.2400,115.4100],
 ["Pura Kehen","Bangli",["pura","budaya"],-8.4300,115.3600],["Desa Penglipuran","Bangli",["desa","budaya"],-8.4220,115.3560],
 ["Pantai Lovina","Buleleng",["pantai","satwa"],-8.1600,115.0200],["Air Terjun Sekumpul","Buleleng",["air_terjun","trekking"],-8.1800,115.1900],
 ["Air Terjun Gitgit","Buleleng",["air_terjun","alam"],-8.1750,115.1350],["Pura Beji Sangsit","Buleleng",["pura","budaya"],-8.1100,115.1500],
 ["Air Panas Banjar","Buleleng",["pemandian","alam"],-8.1950,114.9570],["Pulau Menjangan","Buleleng",["selam","snorkeling"],-8.0900,114.5200],
 ["Pura Pulaki","Buleleng",["pura","budaya"],-8.1300,114.6900],["Taman Nasional Bali Barat","Jembrana",["alam","satwa"],-8.1700,114.5500],
 ["Pantai Medewi","Jembrana",["pantai","selancar"],-8.3900,114.8300],["Pura Rambut Siwi","Jembrana",["pura","pantai"],-8.3910,114.8000],
 ["Kelingking Beach Nusa Penida","Klungkung",["pantai","alam"],-8.7500,115.4720],["Angel's Billabong Nusa Penida","Klungkung",["pantai","alam"],-8.7280,115.4440],
 ["Crystal Bay Nusa Penida","Klungkung",["pantai","snorkeling"],-8.7160,115.4460],["Mangrove Nusa Lembongan","Klungkung",["mangrove","alam"],-8.6660,115.4510],
 ["Kerta Gosa Klungkung","Klungkung",["situs","budaya"],-8.5300,115.4040],["Pura Goa Lawah","Klungkung",["pura","situs"],-8.5470,115.4240],
 ["Pantai Pandawa","Badung",["pantai"],-8.8450,115.1860],["Pantai Keramas","Gianyar",["pantai","selancar"],-8.5900,115.3450]
];
const FASILITAS = ["parkir","toilet","warung","mushola","pemandu_lokal","penyewaan_perlengkapan","akses_difabel","pusat_informasi","wifi","penginapan_dekat","area_foto","loker"];
const BASE_HARGA = { pantai: 10000, pura: 30000, budaya: 40000, taman: 80000, satwa: 150000, air_terjun: 20000,
                     sawah: 15000, trekking: 100000, gunung: 150000, selam: 120000, snorkeling: 80000 };
function atribut(kat) {
  if (kat.includes("gunung") || kat.includes("trekking"))
    return { ketinggian_mdpl: int(300, 1717), durasi_trek_jam: int(2, 7), tingkat_kesulitan: pick(["mudah", "sedang", "sulit"]) };
  if (kat.includes("air_terjun")) return { tinggi_m: int(15, 80), jumlah_anak_tangga: int(50, 600), boleh_berenang: rnd() < 0.5 };
  if (kat.includes("pantai")) return { jenis_pasir: pick(["putih", "hitam", "kuning"]), tinggi_ombak_m: Math.round(rnd() * 25) / 10,
                                       cocok_berenang: rnd() < 0.6, penyewaan: pickN(["papan_selancar", "payung", "snorkel"], int(1, 3)) };
  if (kat.includes("pura") || kat.includes("situs") || kat.includes("budaya"))
    return { aturan_berpakaian: "kamen dan selendang wajib", pertunjukan: pickN(["kecak", "legong", "barong", "tari_pendet"], int(0, 2)) };
  return {};                                     // atribut_khusus sengaja bervariasi / bisa kosong
}
const destinasi = RAW_DST.map((r, i) => {
  const [nama, kab, kat, lat, lng] = r;
  const base = Math.max(...kat.map((k) => BASE_HARGA[k] || 25000));
  const lokal = bulat(base * (0.6 + rnd() * 0.9), 5000);
  return {
    _id: oid(0xd1, i + 1), kode: "DST-" + ("00" + (i + 1)).slice(-3), nama, slug: slug(nama), kabupaten: kab, kategori: kat,
    deskripsi: nama + " di " + kab + ", Bali: destinasi " + kat.join(" dan ") + " yang populer bagi wisatawan.",
    lokasi: { type: "Point", coordinates: [lng, lat] },
    fasilitas: pickN(FASILITAS, int(3, 6)),
    jam_operasional: { buka: pick(["06:00", "07:00", "08:00", "09:00"]), tutup: pick(["17:00", "18:00", "19:00"]) },
    harga_tiket: { lokal, asing: bulat(lokal * 2.5, 5000), anak: bulat(lokal * 0.5, 5000) },
    atribut_khusus: atribut(kat),
    rating: { rata: 0, jumlah: 0 },               // dihitung dari ulasan di bawah
    aktif: true
  };
});

// ---------- 2. PAKET (40) = 8 tema x 5 durasi ----------
const byKab = (...k) => destinasi.filter((d) => k.includes(d.kabupaten));
const byKode = (...n) => destinasi.filter((d) => n.includes(d.nama));
const TEMA = [
  ["Ubud Budaya dan Sawah", byKab("Gianyar")],
  ["Bali Selatan Pantai dan Pura", byKab("Badung", "Denpasar")],
  ["Bali Utara Air Terjun dan Lumba-lumba", byKab("Buleleng")],
  ["Karangasem Heritage dan Pantai Timur", byKab("Karangasem")],
  ["Kintamani Batur dan Desa Adat", byKab("Bangli")],
  ["Nusa Penida Island Escape", byKab("Klungkung")],
  ["Tabanan Sawah dan Pura Danau", byKab("Tabanan")],
  ["Bali Barat Alam dan Selam", byKab("Jembrana").concat(byKode("Pulau Menjangan", "Pura Pulaki")).concat(byKab("Tabanan").slice(0, 1)).slice(0, 8)]
];
const AKTIVITAS = {
  pantai: ["Bersantai dan berenang", "Menikmati matahari terbenam"], pura: ["Tur pura bersama pemandu", "Mengikuti etika dan tata cara kunjungan"],
  budaya: ["Menonton pertunjukan budaya", "Berinteraksi dengan pengrajin lokal"], air_terjun: ["Trekking ringan menuju air terjun", "Berfoto dan berenang"],
  sawah: ["Berjalan di terasering", "Berayun di ayunan sawah"], satwa: ["Interaksi satwa dengan pemandu"], gunung: ["Pendakian dini hari", "Sarapan di puncak"],
  selam: ["Snorkeling atau menyelam"], snorkeling: ["Snorkeling bersama pemandu"], taman: ["Berkeliling taman dan area foto"], default: ["Eksplorasi bebas dengan pemandu"]
};
const paket = [];
let np = 0;
for (const [namaTema, pool] of TEMA) {
  for (let durasi = 1; durasi <= 5; durasi++) {
    np++;
    const dipilih = pickN(pool, Math.min(pool.length, durasi + 2));
    const itin = [];
    for (let h = 1; h <= durasi; h++) {
      const bagian = dipilih.filter((_, idx) => idx % durasi === h - 1);
      const aktiv = [];
      bagian.forEach((d) => aktiv.push(d.nama + ": " + pick(AKTIVITAS[d.kategori.find((k) => AKTIVITAS[k]) || "default"])));
      itin.push({ hari: h, judul: "Hari " + h + " - " + (bagian.length ? bagian[0].nama : "Bebas dan kuliner lokal"),
                  aktivitas: aktiv.length ? aktiv : ["Waktu bebas dan kuliner lokal"], destinasi_id: bagian.length ? bagian[0]._id : null });
    }
    const dewasa = bulat((350000 + rnd() * 500000) * durasi * (durasi > 2 ? 0.9 : 1), 10000);
    paket.push({
      _id: oid(0xa1, np), kode: "PKT-" + ("00" + np).slice(-3), nama: namaTema + " " + durasi + " Hari",
      deskripsi: "Paket wisata " + durasi + " hari: " + namaTema + ".", durasi_hari: durasi,
      tipe: durasi <= 2 ? "grup" : pick(["grup", "privat"]),
      destinasi_ids: dipilih.map((d) => d._id), itinerary: itin,
      harga: { dewasa, anak: bulat(dewasa * 0.6, 10000), mata_uang: "IDR" },
      termasuk: pickN(["transportasi", "pemandu", "tiket_masuk", "makan_siang", "air_mineral", "asuransi", "penginapan"], int(3, 5)),
      tags: pickN(["keluarga", "petualangan", "budaya", "romantis", "fotografi", "hemat", "premium"], int(2, 3)),
      aktif: true, dibuat: new Date("2025-12-01T00:00:00Z")
    });
  }
}

// ---------- 3. KEBERANGKATAN (40 x 36 = 1.440) ----------
const PEMANDU = ["Made Sudarsana", "Komang Ariawan", "Wayan Suartika", "Ketut Dharmawan", "Putu Mahendra", "Nyoman Widiarta", "Gede Pradnyana", "Luh Sari Dewi"];
const berangkat = [];
let nd = 0;
paket.forEach((p, i) => {
  for (let j = 0; j < 36; j++) {
    nd++;
    const tgl = tambahHari(new Date("2026-01-05T00:00:00Z"), (i % 14) + 14 * j);
    const bln = tgl.getUTCMonth() + 1;
    const puncak = bln === 7 || bln === 8 || bln === 12;
    const dep = {
      _id: oid(0xe1, nd), paket_id: p._id, tanggal_berangkat: tgl, kuota_total: pick([12, 15, 18, 20, 24, 30]),
      kuota_terisi: 0, status: "dibuka",
      pemandu: { nama: pick(PEMANDU), bahasa: pickN(["Indonesia", "Inggris", "Jepang", "Mandarin", "Korea", "Prancis"], int(2, 3)) }
    };
    if (puncak) dep.harga_khusus = { dewasa: bulat(p.harga.dewasa * 1.2, 10000), anak: bulat(p.harga.anak * 1.2, 10000), alasan: "musim_puncak" };
    berangkat.push(dep);
  }
});

// ---------- 4. PELANGGAN (2.000) ----------
const NAMA_ID_D = ["Putu", "Made", "Kadek", "Komang", "Ketut", "Agus", "Dewi", "Sri", "Budi", "Rina", "Andi", "Eka", "Yoga", "Ayu", "Bagus", "Intan", "Rizky", "Nur", "Dian", "Fajar"];
const NAMA_ID_B = ["Wijaya", "Pratama", "Saputra", "Lestari", "Kusuma", "Santoso", "Permana", "Hidayat", "Wulandari", "Mahendra", "Susanto", "Purnama", "Adnyana", "Suardana", "Utami"];
const NAMA_EN_D = ["Emma", "Liam", "Olivia", "Noah", "Sophie", "Lucas", "Hana", "Kenji", "Min-jun", "Priya", "Mei", "Anna", "Jack", "Chloe", "Hugo", "Lars"];
const NAMA_EN_B = ["Smith", "Tanaka", "Kim", "Sharma", "Muller", "Dubois", "Lim", "Chen", "Brown", "Jansen", "Wilson", "Nguyen", "Tan", "Rossi", "Hansen"];
const NEGARA = [["Indonesia", 48], ["Australia", 12], ["Malaysia", 6], ["Singapura", 6], ["Jepang", 5], ["Korea Selatan", 4], ["India", 4],
                ["Prancis", 3], ["Jerman", 3], ["Belanda", 2], ["Tiongkok", 3], ["Inggris", 2], ["Amerika Serikat", 2]];
const PREF = ["pantai", "budaya", "alam", "kuliner", "petualangan", "fotografi", "keluarga", "spiritual", "belanja", "selam"];
const pelanggan = [];
for (let i = 1; i <= 2000; i++) {
  const negara = weighted(NEGARA);
  const lokalnya = negara === "Indonesia";
  const nama = lokalnya ? pick(NAMA_ID_D) + " " + pick(NAMA_ID_B) : pick(NAMA_EN_D) + " " + pick(NAMA_EN_B);
  const c = {
    _id: oid(0xc1, i), nama, email: slug(nama).replace(/-/g, ".") + "." + i + "@example.com",
    telepon: "+" + (lokalnya ? "62" : "9" + int(1, 9)) + int(81000000000, 89999999999),
    negara, bahasa: lokalnya ? "id" : pick(["en", "ja", "ko", "zh", "fr", "de"]),
    preferensi: pickN(PREF, int(1, 3)), dibuat: tambahHari(new Date("2025-06-01T00:00:00Z"), int(0, 500)),
    loyalty: { tier: weighted([["reguler", 70], ["silver", 20], ["gold", 10]]), poin: int(0, 5000) }
  };
  if (rnd() < 0.3) c.kontak_darurat = { nama: pick(NAMA_ID_D) + " " + pick(NAMA_ID_B), telepon: "+62" + int(81000000000, 89999999999) };
  pelanggan.push(c);
}

// ---------- 5. BOOKING (6.000), TRANSAKSI, ULASAN ----------
const KONSUMSI = new Set(["menunggu_pembayaran", "dibayar", "selesai"]);       // status yang memakai kuota
const booking = [];
const transaksi = [];
let ntx = 0;
const tx = (b, jenis, metode, jumlah, status, waktu, penyedia) => {
  ntx++;
  transaksi.push({ _id: oid(0xf1, ntx), kode: "TRX-" + ("0000000" + ntx).slice(-7), booking_id: b._id, jenis, metode, jumlah, mata_uang: "IDR",
                   status, waktu, referensi_gateway: { penyedia, ref: "REF" + int(100000, 999999) } });
};
for (let n = 1; n <= 6000; n++) {
  const dewasaN = weighted([[1, 25], [2, 40], [3, 20], [4, 15]]);
  const anakN = weighted([[0, 70], [1, 15], [2, 10], [3, 5]]);
  const jml = dewasaN + anakN;
  let dep = null, status = null;
  for (let coba = 0; coba < 10; coba++) {
    dep = pick(berangkat);
    const lampau = dep.tanggal_berangkat < HARI_INI;
    status = lampau ? weighted([["selesai", 88], ["dibatalkan", 12]])
                    : weighted([["dibayar", 70], ["menunggu_pembayaran", 12], ["dibatalkan", 8], ["kedaluwarsa", 10]]);
    if (!KONSUMSI.has(status) || dep.kuota_terisi + jml <= dep.kuota_total) break;
    if (coba === 9) status = "dibatalkan";
  }
  const p = paket.find((x) => x._id.equals(dep.paket_id));
  const hs = dep.harga_khusus || p.harga;
  const peserta = [];
  const cust = pelanggan[Math.floor(pelanggan.length * Math.pow(rnd(), 1.5))];
  for (let k = 0; k < dewasaN; k++) peserta.push({ nama: k === 0 ? cust.nama : pick(NAMA_EN_D) + " " + pick(NAMA_EN_B), usia: int(19, 65), kategori: "dewasa" });
  for (let k = 0; k < anakN; k++) peserta.push({ nama: pick(NAMA_EN_D) + " " + cust.nama.split(" ").pop(), usia: int(3, 12), kategori: "anak" });
  const total = dewasaN * hs.dewasa + anakN * hs.anak;
  const lampau = dep.tanggal_berangkat < HARI_INI;
  let tglBooking;
  if (lampau) tglBooking = tambahHari(dep.tanggal_berangkat, -int(7, 90));
  else if (status === "menunggu_pembayaran") tglBooking = tambahHari(HARI_INI, -int(0, 2));
  else if (status === "kedaluwarsa") tglBooking = tambahHari(HARI_INI, -int(5, 40));
  else tglBooking = tambahHari(HARI_INI, -int(1, 60));
  if (tglBooking >= dep.tanggal_berangkat) tglBooking = tambahHari(dep.tanggal_berangkat, -3);
  const b = {
    _id: oid(0xb1, n), kode: "BK-2026-" + ("000000" + n).slice(-6), pelanggan_id: cust._id, keberangkatan_id: dep._id, paket_id: p._id,
    paket_snapshot: { kode: p.kode, nama: p.nama, durasi_hari: p.durasi_hari }, tanggal_berangkat: dep.tanggal_berangkat,
    harga_satuan: { dewasa: hs.dewasa, anak: hs.anak }, peserta, jumlah_peserta: jml, total, mata_uang: "IDR", status,
    tanggal_booking: tglBooking, riwayat_status: [{ status: "menunggu_pembayaran", waktu: tglBooking }]
  };
  if (KONSUMSI.has(status)) dep.kuota_terisi += jml;
  // transaksi + riwayat
  const asing = cust.negara !== "Indonesia";
  const metode = asing ? weighted([["kartu_kredit", 40], ["paypal", 30], ["qris", 10], ["transfer_bank", 20]])
                       : weighted([["qris", 35], ["transfer_bank", 30], ["ewallet", 25], ["kartu_kredit", 10]]);
  const peny = { qris: "QRIS-Nasional", transfer_bank: "VA-Bank", kartu_kredit: "Stripe", ewallet: "E-Wallet-GW", paypal: "PayPal" }[metode];
  if (status === "dibayar" || status === "selesai") {
    const bayar1 = tambahHari(tglBooking, int(0, 1));
    b.riwayat_status.push({ status: "dibayar", waktu: bayar1 });
    if (rnd() < 0.25) {
      tx(b, "pembayaran", metode, total / 2, "berhasil", bayar1, peny);
      tx(b, "pembayaran", metode, total / 2, "berhasil", tambahHari(dep.tanggal_berangkat, -int(3, 7)) < HARI_INI ? tambahHari(dep.tanggal_berangkat, -int(3, 7)) : HARI_INI, peny);
      b.pembayaran = { metode, status: "lunas", skema: "dp_pelunasan" };
    } else { tx(b, "pembayaran", metode, total, "berhasil", bayar1, peny); b.pembayaran = { metode, status: "lunas", skema: "penuh" }; }
    if (status === "selesai") b.riwayat_status.push({ status: "selesai", waktu: tambahHari(dep.tanggal_berangkat, p.durasi_hari) });
  } else if (status === "menunggu_pembayaran") {
    tx(b, "pembayaran", metode, total, "pending", tglBooking, peny); b.pembayaran = { metode, status: "menunggu" };
  } else if (status === "kedaluwarsa") {
    tx(b, "pembayaran", metode, total, "gagal", tglBooking, peny);
    b.pembayaran = { metode, status: "gagal" }; b.riwayat_status.push({ status: "kedaluwarsa", waktu: tambahHari(tglBooking, 1) });
  } else {                                                                      // dibatalkan
    if (rnd() < 0.6) {
      const bayar1 = tambahHari(tglBooking, int(0, 1));
      tx(b, "pembayaran", metode, total, "berhasil", bayar1, peny);
      tx(b, "refund", metode, Math.round(total * 0.8), "berhasil", tambahHari(bayar1, int(2, 6)), peny);
      b.riwayat_status.push({ status: "dibayar", waktu: bayar1 });
      b.pembayaran = { metode, status: "refund" };
    }
    b.riwayat_status.push({ status: "dibatalkan", waktu: tambahHari(tglBooking, int(2, 5)) });
  }
  booking.push(b);
}
// status keberangkatan
berangkat.forEach((d) => {
  if (d.tanggal_berangkat < HARI_INI) d.status = "selesai";
  else if (d.kuota_terisi >= d.kuota_total) d.status = "penuh";
  else if (d.tanggal_berangkat - HARI_INI < 2 * HARI) d.status = "ditutup";
  else d.status = "dibuka";
});

// ulasan dari booking yang selesai (80%)
const ulasan = [];
const KOMENTAR = { 5: ["Luar biasa, sangat direkomendasikan", "Pengalaman terbaik di Bali", "Pemandu ramah dan tempat indah"],
                   4: ["Bagus, hanya sedikit ramai", "Layak dikunjungi", "Sesuai harapan"], 3: ["Biasa saja", "Cukup, tetapi antrean panjang"],
                   2: ["Kurang terawat", "Terlalu ramai dan panas"], 1: ["Mengecewakan", "Tidak sesuai deskripsi"] };
const idxPaket = new Map(paket.map((p) => [p._id.toHexString(), p]));
const jumlahRating = {}, totalRating = {};
booking.filter((b) => b.status === "selesai").forEach((b) => {
  if (rnd() > 0.8) return;
  const p = idxPaket.get(b.paket_id.toHexString());
  const did = pick(p.destinasi_ids);
  const r = weighted([[5, 45], [4, 35], [3, 12], [2, 5], [1, 3]]);
  const tgl = tambahHari(b.tanggal_berangkat, p.durasi_hari + int(1, 14));
  ulasan.push({ _id: oid(0x91, ulasan.length + 1), destinasi_id: did, pelanggan_id: b.pelanggan_id, booking_id: b._id, rating: r,
                komentar: pick(KOMENTAR[r]), tanggal: tgl > HARI_INI ? HARI_INI : tgl });
  jumlahRating[did.toHexString()] = (jumlahRating[did.toHexString()] || 0) + 1; totalRating[did.toHexString()] = (totalRating[did.toHexString()] || 0) + r;
});
destinasi.forEach((d) => {
  const j = jumlahRating[d._id.toHexString()] || 0;
  d.rating = { rata: j ? Math.round((totalRating[d._id.toHexString()] / j) * 100) / 100 : 0, jumlah: j };
});

// ---------- 6. SIMPAN ----------
function simpan(nama, docs) {
  const k = dbx.getCollection(nama);
  k.deleteMany({});                                    // BUKAN drop(): validator tetap ada
  for (let i = 0; i < docs.length; i += 1000) k.insertMany(docs.slice(i, i + 1000));
}
simpan("destinations", destinasi); simpan("packages", paket); simpan("departures", berangkat);
simpan("customers", pelanggan); simpan("bookings", booking); simpan("transactions", transaksi); simpan("reviews", ulasan);

print("=== countDocuments setelah seed ===");
["destinations", "packages", "departures", "customers", "bookings", "transactions", "reviews"].forEach((n) =>
  print(("            " + n).slice(-14) + " : " + dbx.getCollection(n).countDocuments({})));
