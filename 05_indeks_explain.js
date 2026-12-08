// =============================================================================
// 05_indeks_explain.js  -  BaliExplore: 4 indeks + explain sebelum/sesudah pada 4 query
// Indeks lama (selain _id) dihapus dahulu agar skrip dapat diulang dari nol.
// Waktu = nilai tengah (median) executionTimeMillis dari 3 eksekusi explain.
// Indeks: (1) majemuk ESR bookings, (2) unik customers.email,
//         (3) multikey customers.preferensi, (4) majemuk departures {paket_id, tanggal_berangkat}
// =============================================================================
const dbx = db.getSiblingDB("baliexplore");
["bookings", "customers", "packages", "departures"].forEach((k) => dbx.getCollection(k).dropIndexes());

// ---------- parameter query (diambil dari data seed, deterministik) ----------
const emailUji = dbx.customers.find({}, { email: 1 }).sort({ _id: 1 }).skip(1234).limit(1).next().email;
const paketUji = dbx.packages.findOne({ kode: "PKT-018" })._id;

const queries = [
  { id: "Q1", ket: "Booking lunas bernilai >= Rp5 juta, terbaru dulu", koleksi: "bookings",
    q: () => dbx.bookings.find({ status: "dibayar", total: { $gte: 5000000 } }).sort({ tanggal_booking: -1 }),
    indeks: { status: 1, tanggal_booking: -1, total: 1 }, opsi: { name: "idx_status_tgl_total_esr" }, jenis: "majemuk (ESR)" },
  { id: "Q2", ket: "Cari pelanggan berdasarkan email (login/registrasi)", koleksi: "customers",
    q: () => dbx.customers.find({ email: emailUji }),
    indeks: { email: 1 }, opsi: { name: "uniq_email", unique: true }, jenis: "unik" },
  { id: "Q3", ket: "Segmentasi pemasaran: pelanggan yang berminat pada wisata selam", koleksi: "customers",
    q: () => dbx.customers.find({ preferensi: "selam", "loyalty.tier": "gold" }),
    indeks: { preferensi: 1 }, opsi: { name: "idx_preferensi_multikey" }, jenis: "multikey" },
  { id: "Q4", ket: "Jadwal keberangkatan satu paket pada Des 2026 - Mar 2027", koleksi: "departures",
    q: () => dbx.departures.find({ paket_id: paketUji, tanggal_berangkat: { $gte: ISODate("2026-12-01"), $lt: ISODate("2027-04-01") } }).sort({ tanggal_berangkat: 1 }),
    indeks: { paket_id: 1, tanggal_berangkat: 1 }, opsi: { name: "idx_paket_tgl" }, jenis: "majemuk (equality, sort/range)" }
];

function tahap(p, acc) {
  acc = acc || [];
  if (!p) return acc;
  if (p.stage) acc.push(p.stage + (p.indexName ? "(" + p.indexName + ")" : ""));
  if (p.inputStage) tahap(p.inputStage, acc);
  if (p.inputStages) p.inputStages.forEach((s) => tahap(s, acc));
  if (p.queryPlan) tahap(p.queryPlan, acc);
  return acc;
}
function ukur(fn) {
  const waktu = [];
  let ex;
  for (let i = 0; i < 3; i++) { ex = fn().explain("executionStats"); waktu.push(ex.executionStats.executionTimeMillis); }
  waktu.sort((a, b) => a - b);
  const st = ex.executionStats;
  const plan = ex.queryPlanner.winningPlan;
  return { tahap: tahap(plan).join(" > "), nReturned: st.nReturned, docs: st.totalDocsExamined, keys: st.totalKeysExamined, ms: waktu[1], semua: waktu.join("/") };
}
const baris = (r) => "tahap=" + r.tahap + " | nReturned=" + r.nReturned + " | totalKeysExamined=" + r.keys +
                     " | totalDocsExamined=" + r.docs + " | ms(median)=" + r.ms + " [" + r.semua + "]";

const sebelum = queries.map((x) => ukur(x.q));
queries.forEach((x) => dbx.getCollection(x.koleksi).createIndex(x.indeks, x.opsi));
const sesudah = queries.map((x) => ukur(x.q));

print("=== INDEKS YANG DIBUAT ===");
queries.forEach((x) => print(x.id + " [" + x.jenis + "] " + x.koleksi + " " + JSON.stringify(x.indeks) + " " + JSON.stringify(x.opsi)));
print("\n=== EXPLAIN SEBELUM vs SESUDAH ===");
queries.forEach((x, i) => {
  print("\n" + x.id + ": " + x.ket);
  print("  SEBELUM : " + baris(sebelum[i]));
  print("  SESUDAH : " + baris(sesudah[i]));
  const turun = sebelum[i].docs === 0 ? "-" : Math.round((1 - sesudah[i].docs / sebelum[i].docs) * 1000) / 10 + "%";
  print("  Pengurangan dokumen diperiksa: " + turun);
});
print("\n=== RINGKASAN (tabel) ===");
print("Query | Tahap sebelum | Tahap sesudah | nReturned | Docs sblm | Docs ssdh | ms sblm | ms ssdh");
queries.forEach((x, i) => print(x.id + " | " + sebelum[i].tahap.split(" > ").pop() + " | " + sesudah[i].tahap + " | " + sesudah[i].nReturned + " | " +
  sebelum[i].docs + " | " + sesudah[i].docs + " | " + sebelum[i].ms + " | " + sesudah[i].ms));
