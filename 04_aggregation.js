// =============================================================================
// 04_aggregation.js  -  BaliExplore: 6 pipeline aggregation (masing-masing >= 3 tahap)
// Menjawab 6 pertanyaan analitik (lihat BAB II). $match selalu di tahap awal.
// $lookup dipakai pada A2, A4, A5, A6 ; $unwind pada A2, A4, A5, A6.
// =============================================================================
const dbx = db.getSiblingDB("baliexplore");
function jalankan(kode, pertanyaan, koleksi, pipeline, tampil) {
  print("\n--- " + kode + " ---");
  print("Pertanyaan: " + pertanyaan);
  print("Tahap     : " + pipeline.map((t) => Object.keys(t)[0]).join(" -> "));
  const hasil = dbx.getCollection(koleksi).aggregate(pipeline).toArray();
  hasil.forEach((d) => print("  " + tampil(d)));
  return hasil;
}
const rp = (n) => "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// A1. Pendapatan bersih per bulan (pembayaran berhasil dikurangi refund berhasil)
jalankan("A1", "Berapa pendapatan bersih BaliExplore per bulan dan berapa transaksinya?", "transactions", [
  { $match: { status: "berhasil" } },
  { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$waktu" } },
              bersih: { $sum: { $cond: [{ $eq: ["$jenis", "pembayaran"] }, "$jumlah", { $multiply: ["$jumlah", -1] }] } },
              transaksi: { $sum: 1 } } },
  { $sort: { _id: 1 } }
], (d) => d._id + "  " + rp(d.bersih) + "  (" + d.transaksi + " transaksi)");

// A2. Lima paket terlaris berdasarkan peserta dan pendapatan booking lunas   [$lookup #1]
jalankan("A2", "Paket mana yang paling laris (jumlah peserta dan nilai booking)?", "bookings", [
  { $match: { status: { $in: ["dibayar", "selesai"] } } },
  { $group: { _id: "$paket_id", booking: { $sum: 1 }, peserta: { $sum: "$jumlah_peserta" }, nilai: { $sum: "$total" } } },
  { $lookup: { from: "packages", localField: "_id", foreignField: "_id", as: "paket" } },
  { $unwind: "$paket" },
  { $sort: { peserta: -1 } },
  { $limit: 5 },
  { $project: { _id: 0, kode: "$paket.kode", nama: "$paket.nama", booking: 1, peserta: 1, nilai: 1 } }
], (d) => d.kode + " " + d.nama + " | " + d.booking + " booking, " + d.peserta + " peserta, " + rp(d.nilai));

// A3. Okupansi kuota per bulan keberangkatan (keberangkatan yang belum selesai)
jalankan("A3", "Berapa persen kuota terisi per bulan keberangkatan mendatang?", "departures", [
  { $match: { status: { $in: ["dibuka", "penuh", "ditutup"] } } },
  { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$tanggal_berangkat" } },
              kursi: { $sum: "$kuota_total" }, terisi: { $sum: "$kuota_terisi" }, penuh: { $sum: { $cond: [{ $eq: ["$status", "penuh"] }, 1, 0] } } } },
  { $addFields: { okupansi_persen: { $round: [{ $multiply: [{ $divide: ["$terisi", "$kursi"] }, 100] }, 1] } } },
  { $sort: { _id: 1 } },
  { $limit: 6 }
], (d) => d._id + "  okupansi " + d.okupansi_persen + "% (" + d.terisi + "/" + d.kursi + " kursi, " + d.penuh + " keberangkatan penuh)");

// A4. Destinasi paling banyak dikunjungi lewat paket (peserta booking lunas) [$lookup x2, $unwind x2]
jalankan("A4", "Destinasi mana yang paling banyak dikunjungi wisatawan?", "bookings", [
  { $match: { status: { $in: ["dibayar", "selesai"] } } },
  { $lookup: { from: "packages", localField: "paket_id", foreignField: "_id", as: "paket" } },
  { $unwind: "$paket" },
  { $unwind: "$paket.destinasi_ids" },
  { $group: { _id: "$paket.destinasi_ids", kunjungan: { $sum: "$jumlah_peserta" } } },
  { $lookup: { from: "destinations", localField: "_id", foreignField: "_id", as: "dst" } },
  { $unwind: "$dst" },
  { $sort: { kunjungan: -1 } },
  { $limit: 5 },
  { $project: { _id: 0, nama: "$dst.nama", kabupaten: "$dst.kabupaten", kunjungan: 1 } }
], (d) => d.nama + " (" + d.kabupaten + ") " + d.kunjungan + " kunjungan");

// A5. Rating rata-rata per kategori destinasi, dibobot jumlah ulasan          [$lookup, $unwind]
jalankan("A5", "Kategori destinasi apa yang paling tinggi ratingnya menurut ulasan?", "reviews", [
  { $match: { rating: { $gte: 1 } } },
  { $group: { _id: "$destinasi_id", rata: { $avg: "$rating" }, ulasan: { $sum: 1 } } },
  { $lookup: { from: "destinations", localField: "_id", foreignField: "_id", as: "dst" } },
  { $unwind: "$dst" },
  { $unwind: "$dst.kategori" },
  { $group: { _id: "$dst.kategori", ulasan: { $sum: "$ulasan" }, jumlah_rating: { $sum: { $multiply: ["$rata", "$ulasan"] } }, destinasi: { $sum: 1 } } },
  { $match: { ulasan: { $gte: 30 } } },
  { $project: { ulasan: 1, destinasi: 1, rata: { $round: [{ $divide: ["$jumlah_rating", "$ulasan"] }, 2] } } },
  { $sort: { rata: -1, ulasan: -1 } },
  { $limit: 5 }
], (d) => d._id + "  rata " + d.rata + "  (" + d.ulasan + " ulasan, " + d.destinasi + " destinasi)");

// A6. Asal negara pelanggan dan nilai booking lunas                          [$lookup, $unwind]
jalankan("A6", "Dari negara mana wisatawan paling bernilai (jumlah booking, total, rata-rata)?", "bookings", [
  { $match: { status: { $in: ["dibayar", "selesai"] } } },
  { $lookup: { from: "customers", localField: "pelanggan_id", foreignField: "_id", as: "p" } },
  { $unwind: "$p" },
  { $group: { _id: "$p.negara", booking: { $sum: 1 }, nilai: { $sum: "$total" } } },
  { $addFields: { rata_per_booking: { $round: [{ $divide: ["$nilai", "$booking"] }, 0] } } },
  { $sort: { nilai: -1 } },
  { $limit: 5 }
], (d) => d._id + " | " + d.booking + " booking, " + rp(d.nilai) + ", rata-rata " + rp(d.rata_per_booking));
