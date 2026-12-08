// =============================================================================
// 01_schema.js  -  BaliExplore (Projek NoSQL, Basis Data Lanjut)
// Membuat koleksi + validator $jsonSchema (validationLevel strict, action error)
// lalu mencoba 4 data tidak valid yang HARUS ditolak.
// Dapat dijalankan berulang: koleksi dibuat bila belum ada, selain itu collMod.
// Jalankan:  mongosh "$URI" --username <nama_user> --file skrip/01_schema.js
// =============================================================================
const dbx = db.getSiblingDB("baliexplore");

const STATUS_BOOKING = ["menunggu_pembayaran", "dibayar", "selesai", "dibatalkan", "kedaluwarsa"];
const METODE = ["qris", "transfer_bank", "kartu_kredit", "ewallet", "paypal"];

const validators = {
  destinations: {
    bsonType: "object",
    required: ["kode", "nama", "kabupaten", "kategori", "lokasi", "harga_tiket", "rating", "aktif"],
    properties: {
      kode: { bsonType: "string", pattern: "^DST-[0-9]{3}$" },
      nama: { bsonType: "string", minLength: 3, maxLength: 120 },
      kabupaten: { bsonType: "string" },
      kategori: { bsonType: "array", minItems: 1, items: { bsonType: "string" } },
      lokasi: {
        bsonType: "object", required: ["type", "coordinates"],
        properties: {
          type: { enum: ["Point"] },
          coordinates: { bsonType: "array", minItems: 2, maxItems: 2, items: { bsonType: "number" } }
        }
      },
      fasilitas: { bsonType: "array", items: { bsonType: "string" } },
      harga_tiket: {
        bsonType: "object", required: ["lokal", "asing"],
        properties: {
          lokal: { bsonType: "number", minimum: 0 },
          asing: { bsonType: "number", minimum: 0 },
          anak: { bsonType: "number", minimum: 0 }
        }
      },
      rating: {
        bsonType: "object", required: ["rata", "jumlah"],
        properties: {
          rata: { bsonType: "number", minimum: 0, maximum: 5 },
          jumlah: { bsonType: "number", minimum: 0 }
        }
      },
      aktif: { bsonType: "bool" }
    }
  },
  packages: {
    bsonType: "object",
    required: ["kode", "nama", "durasi_hari", "destinasi_ids", "itinerary", "harga", "aktif"],
    properties: {
      kode: { bsonType: "string", pattern: "^(PKT|TEST-PKT)-[0-9]{3}$" },
      nama: { bsonType: "string", minLength: 5 },
      durasi_hari: { bsonType: "number", minimum: 1, maximum: 14 },
      destinasi_ids: { bsonType: "array", minItems: 1, items: { bsonType: "objectId" } },
      itinerary: {
        bsonType: "array", minItems: 1,
        items: { bsonType: "object", required: ["hari", "judul"],
          properties: { hari: { bsonType: "number", minimum: 1 }, judul: { bsonType: "string" },
                        aktivitas: { bsonType: "array", items: { bsonType: "string" } } } }
      },
      harga: {
        bsonType: "object", required: ["dewasa", "anak"],
        properties: { dewasa: { bsonType: "number", minimum: 0 }, anak: { bsonType: "number", minimum: 0 } }
      },
      aktif: { bsonType: "bool" }
    }
  },
  departures: {
    bsonType: "object",
    required: ["paket_id", "tanggal_berangkat", "kuota_total", "kuota_terisi", "status"],
    properties: {
      paket_id: { bsonType: "objectId" },
      tanggal_berangkat: { bsonType: "date" },
      kuota_total: { bsonType: "number", minimum: 1, maximum: 100 },
      kuota_terisi: { bsonType: "number", minimum: 0 },
      status: { enum: ["dibuka", "penuh", "ditutup", "selesai"] }
    }
  },
  customers: {
    bsonType: "object",
    required: ["nama", "email", "negara", "dibuat"],
    properties: {
      nama: { bsonType: "string", minLength: 2 },
      email: { bsonType: "string", pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" },
      negara: { bsonType: "string" },
      preferensi: { bsonType: "array", items: { bsonType: "string" } },
      dibuat: { bsonType: "date" }
    }
  },
  bookings: {
    bsonType: "object",
    required: ["kode", "pelanggan_id", "keberangkatan_id", "paket_id", "peserta", "jumlah_peserta",
               "total", "status", "tanggal_booking"],
    properties: {
      kode: { bsonType: "string", pattern: "^(BK|TEST-BK)-[0-9]{4}-?[0-9]{4,6}$" },
      pelanggan_id: { bsonType: "objectId" },
      keberangkatan_id: { bsonType: "objectId" },
      paket_id: { bsonType: "objectId" },
      peserta: {
        bsonType: "array", minItems: 1, maxItems: 20,
        items: { bsonType: "object", required: ["nama", "kategori"],
          properties: { nama: { bsonType: "string" }, usia: { bsonType: "number", minimum: 0, maximum: 120 },
                        kategori: { enum: ["dewasa", "anak"] } } }
      },
      jumlah_peserta: { bsonType: "number", minimum: 1, maximum: 20 },
      total: { bsonType: "number", minimum: 0 },
      status: { enum: STATUS_BOOKING },
      pembayaran: { bsonType: "object", properties: { metode: { enum: METODE } } },
      tanggal_booking: { bsonType: "date" }
    }
  },
  transactions: {
    bsonType: "object",
    required: ["kode", "booking_id", "jenis", "metode", "jumlah", "status", "waktu"],
    properties: {
      kode: { bsonType: "string" },
      booking_id: { bsonType: "objectId" },
      jenis: { enum: ["pembayaran", "refund"] },
      metode: { enum: METODE },
      jumlah: { bsonType: "number", minimum: 0 },
      status: { enum: ["berhasil", "pending", "gagal"] },
      waktu: { bsonType: "date" }
    }
  },
  reviews: {
    bsonType: "object",
    required: ["destinasi_id", "pelanggan_id", "rating", "tanggal"],
    properties: {
      destinasi_id: { bsonType: "objectId" },
      pelanggan_id: { bsonType: "objectId" },
      rating: { bsonType: "number", minimum: 1, maximum: 5 },
      komentar: { bsonType: "string", maxLength: 2000 },
      tanggal: { bsonType: "date" }
    }
  }
};

const ada = new Set(dbx.getCollectionNames());
for (const [nama, skema] of Object.entries(validators)) {
  const opsi = { validator: { $jsonSchema: skema }, validationLevel: "strict", validationAction: "error" };
  if (ada.has(nama)) {
    dbx.runCommand(Object.assign({ collMod: nama }, opsi));
    print("collMod  : " + nama);
  } else {
    dbx.createCollection(nama, opsi);
    print("dibuat   : " + nama);
  }
}

// ---------- 4 percobaan data tidak valid (harus ditolak, kode galat 121) ----------
const oid = (n) => ObjectId(("000000000000000000000000" + n.toString(16)).slice(-24));
const percobaan = [
  { no: 1, koleksi: "destinations", alasan: "rating.rata = 7 (maksimum 5) dan kode salah format",
    doc: { kode: "XYZ", nama: "Pantai Uji", kabupaten: "Badung", kategori: ["pantai"],
           lokasi: { type: "Point", coordinates: [115.1, -8.7] }, harga_tiket: { lokal: 10000, asing: 20000 },
           rating: { rata: 7, jumlah: 1 }, aktif: true } },
  { no: 2, koleksi: "departures", alasan: "kuota_terisi negatif dan status 'sibuk' tidak ada dalam enum",
    doc: { paket_id: oid(1), tanggal_berangkat: new Date("2026-12-01"), kuota_total: 20,
           kuota_terisi: -3, status: "sibuk" } },
  { no: 3, koleksi: "bookings", alasan: "jumlah_peserta = 0, peserta kosong, status tidak dikenal",
    doc: { kode: "TEST-BK-2026-0001", pelanggan_id: oid(1), keberangkatan_id: oid(2), paket_id: oid(3),
           peserta: [], jumlah_peserta: 0, total: 100000, status: "lunas", tanggal_booking: new Date() } },
  { no: 4, koleksi: "customers", alasan: "email tanpa tanda @ dan field wajib 'negara' hilang",
    doc: { nama: "Uji Tolak", email: "bukan-email", dibuat: new Date() } }
];

let ditolak = 0;
print("\n=== PERCOBAAN DATA TIDAK VALID ===");
for (const p of percobaan) {
  try {
    dbx.getCollection(p.koleksi).insertOne(p.doc);
    print("[" + p.no + "] DITERIMA (SALAH!) " + p.koleksi);
  } catch (e) {
    ditolak++;
    print("[" + p.no + "] DITOLAK  " + p.koleksi + " | kode galat: " + e.code + " | " + (e.codeName || "DocumentValidationFailure"));
    print("     alasan uji : " + p.alasan);
  }
}
print("Ringkasan: " + ditolak + " dari " + percobaan.length + " data tidak valid ditolak validator.");
if (ditolak !== percobaan.length) throw new Error("Validator belum menolak semua data tidak valid");
