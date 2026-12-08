// =============================================================================
// 06_pengujian.js  -  BaliExplore: 15 kasus uji (11 positif + 4 negatif)
// Prasyarat: 01, 02, (03), 05 sudah dijalankan (kasus U10 dan N2 memerlukan indeks dari 05).
// Skrip melempar galat bila ada kasus gagal, sehingga mudah dipakai sebagai pemeriksaan akhir.
// =============================================================================
const dbx = db.getSiblingDB("baliexplore");
const hasil = [];
function uji(id, jenis, judul, fn) {
  let ok = false, info = "";
  try { const r = fn(); ok = r.ok; info = r.info; } catch (e) { info = "galat tak terduga: " + e.message; }
  hasil.push(ok);
  print(id + " [" + jenis + "] " + (ok ? "LULUS " : "GAGAL ") + "| " + judul + " | " + info);
}
function cobaTolak(fn) { try { fn(); return null; } catch (e) { return e; } }
const oid = (n) => ObjectId(("000000000000000000000000" + n.toString(16)).slice(-24));

// ---------------- POSITIF ----------------
uji("U01", "positif", "Jumlah destinasi = 60", () => { const n = dbx.destinations.countDocuments({}); return { ok: n === 60, info: "n=" + n }; });
uji("U02", "positif", "Jumlah paket = 40", () => { const n = dbx.packages.countDocuments({}); return { ok: n === 40, info: "n=" + n }; });
uji("U03", "positif", "Semua destinasi_ids pada paket merujuk destinasi yang ada", () => {
  const n = dbx.packages.aggregate([{ $unwind: "$destinasi_ids" },
    { $lookup: { from: "destinations", localField: "destinasi_ids", foreignField: "_id", as: "d" } },
    { $match: { d: { $size: 0 } } }, { $count: "yatim" }]).toArray();
  return { ok: n.length === 0, info: "referensi yatim=" + (n.length ? n[0].yatim : 0) };
});
uji("U04", "positif", "kuota_terisi tidak pernah melebihi kuota_total", () => {
  const n = dbx.departures.countDocuments({ $expr: { $gt: ["$kuota_terisi", "$kuota_total"] } });
  return { ok: n === 0, info: "pelanggaran=" + n };
});
uji("U05", "positif", "kuota_terisi = jumlah peserta booking aktif (konsistensi duplikasi terkontrol)", () => {
  const jumlah = {};
  dbx.bookings.aggregate([{ $match: { status: { $in: ["menunggu_pembayaran", "dibayar", "selesai"] } } },
    { $group: { _id: "$keberangkatan_id", s: { $sum: "$jumlah_peserta" } } }]).forEach((x) => (jumlah[x._id.toHexString()] = x.s));
  let beda = 0;
  dbx.departures.find({}, { kuota_terisi: 1 }).forEach((d) => { if ((jumlah[d._id.toHexString()] || 0) !== d.kuota_terisi) beda++; });
  return { ok: beda === 0, info: "keberangkatan tidak cocok=" + beda };
});
uji("U06", "positif", "total booking = harga satuan x peserta, dan jumlah_peserta = ukuran array peserta", () => {
  const hit = (kat) => ({ $size: { $filter: { input: "$peserta", cond: { $eq: ["$$this.kategori", kat] } } } });
  const n = dbx.bookings.countDocuments({ $expr: { $or: [
    { $ne: ["$total", { $add: [{ $multiply: ["$harga_satuan.dewasa", hit("dewasa")] }, { $multiply: ["$harga_satuan.anak", hit("anak")] }] }] },
    { $ne: ["$jumlah_peserta", { $size: "$peserta" }] }] } });
  return { ok: n === 0, info: "booking tidak konsisten=" + n };
});
uji("U07", "positif", "Setiap transaksi merujuk booking yang ada", () => {
  const n = dbx.transactions.aggregate([{ $lookup: { from: "bookings", localField: "booking_id", foreignField: "_id", as: "b" } },
    { $match: { b: { $size: 0 } } }, { $count: "yatim" }]).toArray();
  return { ok: n.length === 0, info: "transaksi yatim=" + (n.length ? n[0].yatim : 0) };
});
uji("U08", "positif", "Pencarian $regex nama destinasi 'pantai' menghasilkan data", () => {
  const n = dbx.destinations.countDocuments({ nama: /pantai/i }); return { ok: n > 0, info: "n=" + n };
});
uji("U09", "positif", "Reservasi atomik: $inc kuota bersyarat berhasil bila kuota cukup", () => {
  const d = dbx.departures.find({ status: "dibuka", $expr: { $gte: [{ $subtract: ["$kuota_total", "$kuota_terisi"] }, 2] } }).sort({ tanggal_berangkat: 1, _id: 1 }).limit(1).next();
  const r = dbx.departures.updateOne({ _id: d._id, $expr: { $lte: [{ $add: ["$kuota_terisi", 2] }, "$kuota_total"] } }, { $inc: { kuota_terisi: 2 } });
  dbx.departures.updateOne({ _id: d._id }, { $inc: { kuota_terisi: -2 } });                 // pulihkan
  return { ok: r.modifiedCount === 1, info: "modifiedCount=" + r.modifiedCount };
});
uji("U10", "positif", "Query booking lunas memakai IXSCAN (indeks ESR dari 05), bukan COLLSCAN", () => {
  const ex = dbx.bookings.find({ status: "dibayar", total: { $gte: 5000000 } }).sort({ tanggal_booking: -1 }).explain("queryPlanner");
  const s = JSON.stringify(ex.queryPlanner.winningPlan);
  return { ok: s.includes("IXSCAN") && !s.includes("COLLSCAN") && !s.includes('"SORT"'), info: "IXSCAN tanpa SORT di memori" };
});
uji("U11", "positif", "Jadwal terdekat paket PKT-018: terurut naik dan tidak di masa lalu", () => {
  const p = dbx.packages.findOne({ kode: "PKT-018" });
  const j = dbx.departures.find({ paket_id: p._id, status: "dibuka" }).sort({ tanggal_berangkat: 1 }).limit(3).toArray();
  const urut = j.every((x, i) => i === 0 || j[i - 1].tanggal_berangkat <= x.tanggal_berangkat);
  return { ok: j.length > 0 && urut && j[0].tanggal_berangkat >= ISODate("2026-11-26"), info: "jadwal pertama " + j[0].tanggal_berangkat.toISOString().slice(0, 10) };
});

// ---------------- NEGATIF ----------------
uji("N12", "negatif", "Booking dengan jumlah_peserta = 0 ditolak validator (121)", () => {
  const e = cobaTolak(() => dbx.bookings.insertOne({ kode: "TEST-BK-2026-9100", pelanggan_id: oid(1), keberangkatan_id: oid(2), paket_id: oid(3),
    peserta: [{ nama: "X", kategori: "dewasa" }], jumlah_peserta: 0, total: 0, status: "dibayar", tanggal_booking: new Date() }));
  return { ok: e && e.code === 121, info: e ? "kode galat " + e.code : "diterima (salah)" };
});
uji("N13", "negatif", "Email pelanggan duplikat ditolak indeks unik (E11000)", () => {
  const ada = dbx.customers.findOne({});
  const e = cobaTolak(() => dbx.customers.insertOne({ nama: "Duplikat Uji", email: ada.email, negara: "Indonesia", dibuat: new Date() }));
  return { ok: e && e.code === 11000, info: e ? "kode galat " + e.code : "diterima (salah)" };
});
uji("N14", "negatif", "Pemesanan melebihi sisa kuota tidak mengubah data (modifiedCount=0)", () => {
  const d = dbx.departures.findOne({ status: "dibuka" });
  const sisa = d.kuota_total - d.kuota_terisi;
  const r = dbx.departures.updateOne({ _id: d._id, $expr: { $lte: [{ $add: ["$kuota_terisi", sisa + 1] }, "$kuota_total"] } }, { $inc: { kuota_terisi: sisa + 1 } });
  const sesudah = dbx.departures.findOne({ _id: d._id }).kuota_terisi;
  return { ok: r.modifiedCount === 0 && sesudah === d.kuota_terisi, info: "diminta " + (sisa + 1) + " kursi, sisa " + sisa + ", modifiedCount=" + r.modifiedCount };
});
uji("N15", "negatif", "Ulasan dengan rating 6 ditolak validator (121)", () => {
  const e = cobaTolak(() => dbx.reviews.insertOne({ destinasi_id: oid(1), pelanggan_id: oid(2), rating: 6, komentar: "[UJI] rating di luar rentang", tanggal: new Date() }));
  return { ok: e && e.code === 121, info: e ? "kode galat " + e.code : "diterima (salah)" };
});

const lulus = hasil.filter(Boolean).length;
print("\nRINGKASAN: " + lulus + " dari " + hasil.length + " kasus uji lulus (negatif: 4)");
if (lulus !== hasil.length) throw new Error("Ada kasus uji yang gagal");
