// =============================================================================
// 03_crud.js  -  BaliExplore: 15 operasi CRUD (3 create, 6 read, 4 update, 2 delete)
// Seluruh dokumen uji diberi penanda TEST / [UJI] dan dibersihkan di akhir, sehingga
// data seed kembali utuh dan skrip dapat dijalankan berulang.
// =============================================================================
const dbx = db.getSiblingDB("baliexplore");
const jam = (d) => d.toISOString().slice(0, 10);
const hasil = [];
const catat = (no, jenis, ket, nilai) => { hasil.push([no, jenis, ket, nilai]); print(("0" + no).slice(-2) + " " + jenis + " | " + ket + " => " + nilai); };

// ---------- pembersihan awal (idempoten) ----------
dbx.bookings.deleteMany({ kode: /^TEST-BK/ });
dbx.reviews.deleteMany({ komentar: /^\[UJI\]/ });
dbx.packages.deleteMany({ kode: /^TEST-PKT/ });
dbx.customers.deleteMany({ email: /^uji\./ });

// Keberangkatan acuan: masih dibuka dan sisa kuota >= 4
const dep = dbx.departures.find({ status: "dibuka", $expr: { $gte: [{ $subtract: ["$kuota_total", "$kuota_terisi"] }, 4] } })
                          .sort({ tanggal_berangkat: 1, _id: 1 }).limit(1).next();
const kuotaAwal = dep.kuota_terisi;
const paket = dbx.packages.findOne({ _id: dep.paket_id });
const pelangganAcuan = dbx.customers.findOne({});

print("=== CREATE ===");
// 1. insertOne: booking baru (4 peserta)
const peserta = [{ nama: "Uji Satu", usia: 30, kategori: "dewasa" }, { nama: "Uji Dua", usia: 28, kategori: "dewasa" },
                 { nama: "Uji Tiga", usia: 8, kategori: "anak" }, { nama: "Uji Empat", usia: 5, kategori: "anak" }];
const hs = dep.harga_khusus || paket.harga;
const bk = { kode: "TEST-BK-2026-9001", pelanggan_id: pelangganAcuan._id, keberangkatan_id: dep._id, paket_id: paket._id,
  paket_snapshot: { kode: paket.kode, nama: paket.nama, durasi_hari: paket.durasi_hari }, tanggal_berangkat: dep.tanggal_berangkat,
  harga_satuan: { dewasa: hs.dewasa, anak: hs.anak }, peserta, jumlah_peserta: 4, total: 2 * hs.dewasa + 2 * hs.anak, mata_uang: "IDR",
  status: "menunggu_pembayaran", tanggal_booking: new Date("2026-11-26T00:00:00Z"),
  riwayat_status: [{ status: "menunggu_pembayaran", waktu: new Date("2026-11-26T00:00:00Z") }] };
const c1 = dbx.bookings.insertOne(bk);
catat(1, "insertOne ", "booking TEST-BK-2026-9001", "acknowledged=" + c1.acknowledged);

// 2. insertMany: 3 ulasan
const c2 = dbx.reviews.insertMany([5, 4, 2].map((r, i) => ({ destinasi_id: paket.destinasi_ids[0], pelanggan_id: pelangganAcuan._id,
  rating: r, komentar: "[UJI] ulasan percobaan " + (i + 1), tanggal: new Date("2026-11-26T00:00:00Z") })));
catat(2, "insertMany", "3 ulasan uji", "insertedCount=" + Object.keys(c2.insertedIds).length);

// 3. upsert: daftar-atau-perbarui pelanggan berdasarkan email
const filterUps = { email: "uji.upsert@example.com" };
const u1 = dbx.customers.updateOne(filterUps, { $set: { nama: "Uji Upsert", negara: "Indonesia" },
  $setOnInsert: { dibuat: new Date("2026-11-26T00:00:00Z"), preferensi: ["pantai"] } }, { upsert: true });
const u2 = dbx.customers.updateOne(filterUps, { $set: { nama: "Uji Upsert Revisi", negara: "Indonesia" } }, { upsert: true });
catat(3, "upsert    ", "pelanggan uji (insert lalu update)", "upsertedCount=" + u1.upsertedCount + " lalu matchedCount=" + u2.matchedCount);

print("\n=== READ ===");
// 4. perbandingan: destinasi dengan tiket lokal <= 20.000
catat(4, "find $lte ", "tiket lokal <= 20000", dbx.destinations.countDocuments({ "harga_tiket.lokal": { $lte: 20000 } }) + " destinasi");
// 5. logika $and/$or: paket aktif yang singkat (<=2 hari) ATAU bertag 'keluarga', dan bukan privat
catat(5, "find $or   ", "aktif && (durasi<=2 || tag keluarga) && tipe != privat",
  dbx.packages.countDocuments({ aktif: true, tipe: { $ne: "privat" }, $or: [{ durasi_hari: { $lte: 2 } }, { tags: "keluarga" }] }) + " paket");
// 6. array: destinasi yang punya parkir DAN toilet; paket yang memiliki itinerary hari ke-2 berisi aktivitas 'snorkeling'
catat(6, "find $all  ", "fasilitas $all [parkir, toilet]", dbx.destinations.countDocuments({ fasilitas: { $all: ["parkir", "toilet"] } }) + " destinasi");
catat(6, "$elemMatch ", "itinerary hari>=2 dgn aktivitas regex Snorkeling",
  dbx.packages.countDocuments({ itinerary: { $elemMatch: { hari: { $gte: 2 }, aktivitas: /snorkeling/i } } }) + " paket");
// 7. $regex: nama destinasi mengandung 'pantai'
catat(7, "find $regex", "nama /pantai/i", dbx.destinations.countDocuments({ nama: /pantai/i }) + " destinasi");
// 8. notasi titik: pembayaran QRIS pada booking lunas
catat(8, "find dot   ", "pembayaran.metode='qris' & pembayaran.status='lunas'",
  dbx.bookings.countDocuments({ "pembayaran.metode": "qris", "pembayaran.status": "lunas" }) + " booking");
// 9. proyeksi + sort + limit: 5 keberangkatan terdekat yang masih dibuka
const terdekat = dbx.departures.find({ status: "dibuka" }, { tanggal_berangkat: 1, kuota_total: 1, kuota_terisi: 1, "pemandu.nama": 1, _id: 0 })
  .sort({ tanggal_berangkat: 1 }).limit(5).toArray();
catat(9, "find+sort  ", "5 keberangkatan dibuka terdekat", terdekat.map((d) => jam(d.tanggal_berangkat)).join(", "));

print("\n=== UPDATE ===");
// 10. $set: booking uji dibayar
const up1 = dbx.bookings.updateOne({ kode: "TEST-BK-2026-9001" },
  { $set: { status: "dibayar", pembayaran: { metode: "qris", status: "lunas", skema: "penuh" } } });
catat(10, "$set      ", "status booking -> dibayar", "modifiedCount=" + up1.modifiedCount);
// 11. $inc: tambah kuota_terisi (hanya bila masih muat -> atomik, cegah overbooking)
const up2 = dbx.departures.updateOne({ _id: dep._id, $expr: { $lte: [{ $add: ["$kuota_terisi", 4] }, "$kuota_total"] } }, { $inc: { kuota_terisi: 4 } });
catat(11, "$inc      ", "kuota_terisi +4 bersyarat", "modifiedCount=" + up2.modifiedCount + ", kuota_terisi " + kuotaAwal + " -> " + dbx.departures.findOne({ _id: dep._id }).kuota_terisi);
// 12. operator array: $push entri baru ke array riwayat_status (array tertanam, terbatas)
const up3 = dbx.bookings.updateOne({ kode: "TEST-BK-2026-9001" }, { $push: { riwayat_status: { status: "dibayar", waktu: new Date("2026-11-26T01:00:00Z") } } });
catat(12, "$push     ", "riwayat_status booking uji", "modifiedCount=" + up3.modifiedCount + ", panjang array=" + dbx.bookings.findOne({ kode: "TEST-BK-2026-9001" }).riwayat_status.length);
// 13. updateMany: sembunyikan semua ulasan uji (field baru 'tampil')
const up4 = dbx.reviews.updateMany({ komentar: /^\[UJI\]/ }, { $set: { tampil: false } });
catat(13, "updateMany", "ulasan uji tampil=false", "matched=" + up4.matchedCount + ", modified=" + up4.modifiedCount);

print("\n=== DELETE ===");
// 14. deleteOne: batalkan & hapus booking uji (kuota dikembalikan lebih dulu)
dbx.departures.updateOne({ _id: dep._id }, { $inc: { kuota_terisi: -4 } });
const d1 = dbx.bookings.deleteOne({ kode: "TEST-BK-2026-9001" });
catat(14, "deleteOne ", "booking uji", "deletedCount=" + d1.deletedCount + ", kuota pulih=" + dbx.departures.findOne({ _id: dep._id }).kuota_terisi);
// 15. deleteMany: hapus seluruh ulasan uji
const d2 = dbx.reviews.deleteMany({ komentar: /^\[UJI\]/ });
catat(15, "deleteMany", "ulasan uji", "deletedCount=" + d2.deletedCount);

// ---------- pembersihan akhir ----------
dbx.customers.deleteMany({ email: /^uji\./ });
dbx.packages.deleteMany({ kode: /^TEST-PKT/ });
print("\nTotal operasi tercatat: 15 (data uji dibersihkan; seed utuh)");
print("Sisa data uji -> bookings: " + dbx.bookings.countDocuments({ kode: /^TEST/ }) + ", reviews: " + dbx.reviews.countDocuments({ komentar: /^\[UJI\]/ }) +
      ", customers: " + dbx.customers.countDocuments({ email: /^uji\./ }));
