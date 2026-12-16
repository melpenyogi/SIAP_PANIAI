import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  level: integer('level').notNull().default(10), // 1 = Super Admin, 10 = Pegawai
  scope: text('scope').notNull().default('self'), // 'kabupaten' | 'opd' | 'self'
  isSystem: boolean('is_system').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. permissions
export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  module: text('module').notNull(),
  name: text('name').notNull(),
  description: text('description'),
});

// junction: role_permissions
export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    permissionId: integer('permission_id')
      .references(() => permissions.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('role_perm_unique_idx').on(table.roleId, table.permissionId)],
);

// 3. opd (Organisasi Perangkat Daerah Kabupaten Paniai)
export const opd = pgTable('opd', {
  id: serial('id').primaryKey(),
  kodeOpd: text('kode_opd').notNull().unique(),
  namaOpd: text('nama_opd').notNull(),
  singkatan: text('singkatan').notNull(),
  alamat: text('alamat'),
  email: text('email'),
  telepon: text('telepon'),
  latitude: numeric('latitude', { precision: 10, scale: 7 }).default('-3.9333000'),
  longitude: numeric('longitude', { precision: 10, scale: 7 }).default('136.3667000'),
  radiusMeter: integer('radius_meter').notNull().default(150),
  kepalaOpdNama: text('kepala_opd_nama'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. unit_kerja
export const unitKerja = pgTable('unit_kerja', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  kodeUnit: text('kode_unit').notNull(),
  namaUnit: text('nama_unit').notNull(),
  alamat: text('alamat'),
  isActive: boolean('is_active').notNull().default(true),
});

// 5. bidang
export const bidang = pgTable('bidang', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  unitKerjaId: integer('unit_kerja_id').references(() => unitKerja.id, { onDelete: 'set null' }),
  kodeBidang: text('kode_bidang').notNull(),
  namaBidang: text('nama_bidang').notNull(),
  namaSubbidang: text('nama_subbidang'),
});

// 6. jabatan
export const jabatan = pgTable('jabatan', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'set null' }),
  namaJabatan: text('nama_jabatan').notNull(),
  jenisJabatan: text('jenis_jabatan').notNull().default('Fungsional'), // Struktural | Fungsional | Pelaksana
  eselon: text('eselon'),
  kelasJabatan: integer('kelas_jabatan').notNull().default(7),
  tunjanganJabatan: integer('tunjangan_jabatan').notNull().default(0),
});

// 7. golongan
export const golongan = pgTable('golongan', {
  id: serial('id').primaryKey(),
  kodeGolongan: text('kode_golongan').notNull().unique(),
  pangkat: text('pangkat').notNull(),
  gajiPokokDasar: integer('gaji_pokok_dasar').notNull().default(3000000),
});

// 8. pegawai
export const pegawai = pgTable('pegawai', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  unitKerjaId: integer('unit_kerja_id').references(() => unitKerja.id, { onDelete: 'set null' }),
  bidangId: integer('bidang_id').references(() => bidang.id, { onDelete: 'set null' }),
  jabatanId: integer('jabatan_id').references(() => jabatan.id, { onDelete: 'set null' }),
  golonganId: integer('golongan_id').references(() => golongan.id, { onDelete: 'set null' }),
  atasanLangsungId: integer('atasan_langsung_id'),
  nip: text('nip').notNull().unique(),
  nik: text('nik'),
  namaLengkap: text('nama_lengkap').notNull(),
  jenisKelamin: text('jenis_kelamin').notNull().default('L'),
  tempatLahir: text('tempat_lahir'),
  tanggalLahir: text('tanggal_lahir'),
  email: text('email').notNull(),
  noHp: text('no_hp'),
  alamat: text('alamat'),
  statusKepegawaian: text('status_kepegawaian').notNull().default('ASN'), // 'ASN' | 'PPPK' | 'Non-ASN'
  statusAktif: boolean('status_aktif').notNull().default(true),
  fotoUrl: text('foto_url'),
  sisaCutiTahunan: integer('sisa_cuti_tahunan').notNull().default(12),
  tanggalMasuk: text('tanggal_masuk'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. users
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID (nullable for local NIP accounts until linked)
  email: text('email').notNull().unique(),
  username: text('username').notNull().unique(),
  namaTampilan: text('nama_tampilan').notNull(),
  passwordHash: text('password_hash'),
  roleId: integer('role_id')
    .references(() => roles.id)
    .notNull(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'set null' }),
  pegawaiId: integer('pegawai_id').references(() => pegawai.id, { onDelete: 'set null' }),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  twoFactorPinHash: text('two_factor_pin_hash'),
  isActive: boolean('is_active').notNull().default(true),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. data_kepegawaian
export const dataKepegawaian = pgTable('data_kepegawaian', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  jenisPerubahan: text('jenis_perubahan').notNull(), // Kenaikan Pangkat | Mutasi | Pengangkatan | Penyesuaian Gaji
  nomorSk: text('nomor_sk').notNull(),
  tanggalSk: text('tanggal_sk').notNull(),
  tmt: text('tmt').notNull(),
  keterangan: text('keterangan'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. jadwal_kerja
export const jadwalKerja = pgTable('jadwal_kerja', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'cascade' }), // null = standar kabupaten
  namaJadwal: text('nama_jadwal').notNull(),
  jamMasuk: text('jam_masuk').notNull().default('08:00'),
  jamPulang: text('jam_pulang').notNull().default('16:00'),
  toleransiMenit: integer('toleransi_menit').notNull().default(15),
  batasAbsenMasuk: text('batas_absen_masuk').notNull().default('11:00'),
  batasAbsenPulang: text('batas_absen_pulang').notNull().default('20:00'),
  hariKerja: text('hari_kerja').notNull().default('Senin-Jumat'),
  isDefault: boolean('is_default').notNull().default(false),
});

// 12. kalender_kerja
export const kalenderKerja = pgTable('kalender_kerja', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'cascade' }),
  tanggal: text('tanggal').notNull(), // YYYY-MM-DD
  jenisHari: text('jenis_hari').notNull(), // 'Hari Kerja' | 'Libur Nasional' | 'Libur Daerah' | 'Libur Khusus'
  keterangan: text('keterangan').notNull(),
  tahun: integer('tahun').notNull(),
});

// 13. presensi
export const presensi = pgTable('presensi', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  jadwalId: integer('jadwal_id').references(() => jadwalKerja.id, { onDelete: 'set null' }),
  tanggal: text('tanggal').notNull(), // YYYY-MM-DD
  jamMasuk: text('jam_masuk'), // HH:mm:ss
  jamPulang: text('jam_pulang'), // HH:mm:ss
  statusKehadiran: text('status_kehadiran').notNull().default('Hadir'), // Hadir | Terlambat | Izin | Sakit | Cuti | Alpha
  keterlambatanMenit: integer('keterlambatan_menit').notNull().default(0),
  latMasuk: text('lat_masuk'),
  lngMasuk: text('lng_masuk'),
  latPulang: text('lat_pulang'),
  lngPulang: text('lng_pulang'),
  jarakMeter: integer('jarak_meter').default(0),
  deviceInfo: text('device_info'),
  fotoSelfie: text('foto_selfie'),
  sumberPresensi: text('sumber_presensi').notNull().default('Web/GPS'), // Web/GPS | Fingerprint/API | Import CSV
  catatan: text('catatan'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. koreksi_presensi
export const koreksiPresensi = pgTable('koreksi_presensi', {
  id: serial('id').primaryKey(),
  presensiId: integer('presensi_id').references(() => presensi.id, { onDelete: 'set null' }),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  tanggal: text('tanggal').notNull(),
  jamMasukBaru: text('jam_masuk_baru'),
  jamPulangBaru: text('jam_pulang_baru'),
  alasan: text('alasan').notNull(),
  status: text('status').notNull().default('Menunggu'), // Menunggu | Disetujui | Ditolak
  disetujuiOleh: text('disetujui_oleh'),
  catatanVerifikasi: text('catatan_verifikasi'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. pengajuan_izin
export const pengajuanIzin = pgTable('pengajuan_izin', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  jenisIzin: text('jenis_izin').notNull(), // Izin Pribadi | Izin Dinas | Sakit
  tanggalMulai: text('tanggal_mulai').notNull(),
  tanggalSelesai: text('tanggal_selesai').notNull(),
  jumlahHari: integer('jumlah_hari').notNull().default(1),
  alasan: text('alasan').notNull(),
  lampiranNama: text('lampiran_nama'),
  status: text('status').notNull().default('Menunggu Atasan'), // Menunggu Atasan | Menunggu OPD | Disetujui | Ditolak
  verifikasiAtasanOleh: text('verifikasi_atasan_oleh'),
  persetujuanOpdOleh: text('persetujuan_opd_oleh'),
  catatanPersetujuan: text('catatan_persetujuan'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. pengajuan_cuti
export const pengajuanCuti = pgTable('pengajuan_cuti', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  jenisCuti: text('jenis_cuti').notNull(), // Cuti Tahunan | Cuti Sakit | Cuti Melahirkan | Cuti Alasan Penting | Cuti di Luar Tanggungan Negara
  tanggalMulai: text('tanggal_mulai').notNull(),
  tanggalSelesai: text('tanggal_selesai').notNull(),
  jumlahHari: integer('jumlah_hari').notNull().default(1),
  alasan: text('alasan').notNull(),
  alamatSelamaCuti: text('alamat_selama_cuti'),
  lampiranNama: text('lampiran_nama'),
  status: text('status').notNull().default('Menunggu Atasan'), // Menunggu Atasan | Menunggu OPD | Menunggu Pejabat | Disetujui | Ditolak
  verifikasiAtasanOleh: text('verifikasi_atasan_oleh'),
  verifikasiOpdOleh: text('verifikasi_opd_oleh'),
  persetujuanPejabatOleh: text('persetujuan_pejabat_oleh'),
  catatanPersetujuan: text('catatan_persetujuan'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. dokumen_pegawai
export const dokumenPegawai = pgTable('dokumen_pegawai', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  kategori: text('kategori').notNull(), // SK CPNS | SK PNS | Kenaikan Pangkat | Ijazah | Sertifikat | Dokumen Izin
  namaDokumen: text('nama_dokumen').notNull(),
  nomorDokumen: text('nomor_dokumen'),
  ukuranFile: text('ukuran_file').default('240 KB'),
  checksum: text('checksum'),
  uploadedBy: text('uploaded_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 18. target_kinerja
export const targetKinerja = pgTable('target_kinerja', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  tahun: integer('tahun').notNull(),
  periode: text('periode').notNull().default('Tahunan'),
  judulSkp: text('judul_skp').notNull(),
  indikatorKinerja: text('indikator_kinerja').notNull(),
  targetKuantitas: integer('target_kuantitas').notNull().default(12),
  satuan: text('satuan').notNull().default('Dokumen'),
  bobotPersen: integer('bobot_persen').notNull().default(100),
  status: text('status').notNull().default('Aktif'),
});

// 19. aktivitas_kinerja
export const aktivitasKinerja = pgTable('aktivitas_kinerja', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  targetKinerjaId: integer('target_kinerja_id').references(() => targetKinerja.id, {
    onDelete: 'set null',
  }),
  tanggal: text('tanggal').notNull(),
  judulAktivitas: text('judul_aktivitas').notNull(),
  deskripsi: text('deskripsi').notNull(),
  targetHarian: text('target_harian').notNull().default('1 Output'),
  realisasiHarian: text('realisasi_harian').notNull().default('100%'),
  durasiMenit: integer('durasi_menit').notNull().default(120),
  buktiNama: text('bukti_nama'),
  statusVerifikasi: text('status_verifikasi').notNull().default('Menunggu'), // Menunggu | Disetujui | Revisi | Ditolak
  catatanAtasan: text('catatan_atasan'),
  diverifikasiOleh: text('diverifikasi_oleh'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. laporan_kinerja
export const laporanKinerja = pgTable('laporan_kinerja', {
  id: serial('id').primaryKey(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  jenisLaporan: text('jenis_laporan').notNull().default('Bulanan'), // Harian | Bulanan | Tahunan
  periode: text('periode').notNull(), // e.g., 2026-12
  totalAktivitas: integer('total_aktivitas').notNull().default(0),
  totalDurasiMenit: integer('total_durasi_menit').notNull().default(0),
  capaianPersen: numeric('capaian_persen', { precision: 5, scale: 2 }).notNull().default('0'),
  ringkasan: text('ringkasan').notNull(),
  status: text('status').notNull().default('Dikirim'), // Draft | Dikirim | Diverifikasi | Disetujui
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. verifikasi_kinerja
export const verifikasiKinerja = pgTable('verifikasi_kinerja', {
  id: serial('id').primaryKey(),
  laporanKinerjaId: integer('laporan_kinerja_id')
    .references(() => laporanKinerja.id, { onDelete: 'cascade' })
    .notNull(),
  verifikatorNama: text('verifikator_nama').notNull(),
  statusKeputusan: text('status_keputusan').notNull(), // Disetujui | Revisi | Ditolak
  nilaiKinerja: integer('nilai_kinerja').notNull().default(85),
  catatanEvaluasi: text('catatan_evaluasi'),
  verifiedAt: timestamp('verified_at').defaultNow().notNull(),
});

// 22. komponen_gaji (parameter fleksibel diatur administrator berwenang)
export const komponenGaji = pgTable('komponen_gaji', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'cascade' }), // null = berlaku seluruh kabupaten
  kodeKomponen: text('kode_komponen').notNull().unique(),
  namaKomponen: text('nama_komponen').notNull(),
  kategori: text('kategori').notNull(), // Gaji Pokok | Tunjangan | TPP | Potongan Pajak | Potongan Iuran | Potongan Lainnya
  sifat: text('sifat').notNull().default('Penambah'), // Penambah | Pengurang
  dasarPerhitungan: text('dasar_perhitungan').notNull().default('Nominal Tetap'), // Nominal Tetap | Persentase Gaji Pokok | Berbasis Kehadiran | Berbasis Kinerja
  nilaiDefault: numeric('nilai_default', { precision: 14, scale: 2 }).notNull().default('0'),
  isAktif: boolean('is_aktif').notNull().default(true),
  keterangan: text('keterangan'),
});

// 23. payroll
export const payroll = pgTable('payroll', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  periodeBulan: integer('periode_bulan').notNull(),
  periodeTahun: integer('periode_tahun').notNull(),
  kodePayroll: text('kode_payroll').notNull().unique(),
  status: text('status').notNull().default('Simulasi'), // Simulasi | Validasi Bendahara | Disetujui Pejabat | Terkunci
  totalPegawai: integer('total_pegawai').notNull().default(0),
  totalBruto: numeric('total_bruto', { precision: 16, scale: 2 }).notNull().default('0'),
  totalPotongan: numeric('total_potongan', { precision: 16, scale: 2 }).notNull().default('0'),
  totalNetto: numeric('total_netto', { precision: 16, scale: 2 }).notNull().default('0'),
  dibuatOleh: text('dibuat_oleh'),
  disetujuiOleh: text('disetujui_oleh'),
  dikunciPada: timestamp('dikunci_pada'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 24. detail_payroll
export const detailPayroll = pgTable('detail_payroll', {
  id: serial('id').primaryKey(),
  payrollId: integer('payroll_id')
    .references(() => payroll.id, { onDelete: 'cascade' })
    .notNull(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  hariHadir: integer('hari_hadir').notNull().default(0),
  hariTerlambat: integer('hari_terlambat').notNull().default(0),
  hariAlpha: integer('hari_alpha').notNull().default(0),
  skorKinerja: numeric('skor_kinerja', { precision: 5, scale: 2 }).notNull().default('100'),
  gajiPokok: numeric('gaji_pokok', { precision: 14, scale: 2 }).notNull().default('0'),
  totalTunjangan: numeric('total_tunjangan', { precision: 14, scale: 2 }).notNull().default('0'),
  tppDiterima: numeric('tpp_diterima', { precision: 14, scale: 2 }).notNull().default('0'),
  totalPenambah: numeric('total_penambah', { precision: 14, scale: 2 }).notNull().default('0'),
  totalPotongan: numeric('total_potongan', { precision: 14, scale: 2 }).notNull().default('0'),
  gajiBersih: numeric('gaji_bersih', { precision: 14, scale: 2 }).notNull().default('0'),
  rincianJson: jsonb('rincian_json').$type<Array<{ nama: string; kategori: string; sifat: string; jumlah: number }>>(),
  catatan: text('catatan'),
});

// 25. slip_gaji
export const slipGaji = pgTable('slip_gaji', {
  id: serial('id').primaryKey(),
  payrollId: integer('payroll_id')
    .references(() => payroll.id, { onDelete: 'cascade' })
    .notNull(),
  detailPayrollId: integer('detail_payroll_id')
    .references(() => detailPayroll.id, { onDelete: 'cascade' })
    .notNull(),
  pegawaiId: integer('pegawai_id')
    .references(() => pegawai.id, { onDelete: 'cascade' })
    .notNull(),
  opdId: integer('opd_id')
    .references(() => opd.id, { onDelete: 'cascade' })
    .notNull(),
  nomorSlip: text('nomor_slip').notNull().unique(),
  periodeLabel: text('periode_label').notNull(),
  diterbitkanPada: timestamp('diterbitkan_pada').defaultNow().notNull(),
  checksum: text('checksum').notNull(),
  isPublished: boolean('is_published').notNull().default(false),
});

// 26. backup
export const backup = pgTable('backup', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'set null' }), // null = seluruh sistem kabupaten
  namaBackup: text('nama_backup').notNull(),
  cakupan: text('cakupan').notNull().default('Seluruh Sistem'), // Seluruh Sistem | Per OPD | Database Pegawai | Presensi | Kinerja | Payroll | Dokumen
  metode: text('metode').notNull().default('Manual'), // Otomatis | Manual
  lokasiPenyimpanan: text('lokasi_penyimpanan').notNull().default('Server Utama + Eksternal (3-2-1)'),
  ukuranBytes: integer('ukuran_bytes').notNull().default(0),
  checksumSha256: text('checksum_sha256').notNull(),
  status: text('status').notNull().default('Diverifikasi'), // Berhasil | Diverifikasi | Gagal
  terenkripsi: boolean('terenkripsi').notNull().default(true),
  retensiHari: integer('retensi_hari').notNull().default(90),
  dibuatOleh: text('dibuat_oleh').notNull(),
  snapshotJson: jsonb('snapshot_json').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 27. backup_logs
export const backupLogs = pgTable('backup_logs', {
  id: serial('id').primaryKey(),
  backupId: integer('backup_id').references(() => backup.id, { onDelete: 'cascade' }),
  aksi: text('aksi').notNull(), // Backup | Verifikasi Integritas | Download | Restore
  status: text('status').notNull(),
  detail: text('detail').notNull(),
  dilakukanOleh: text('dilakukan_oleh').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 28. notifikasi
export const notifikasi = pgTable('notifikasi', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'cascade' }),
  kategori: text('kategori').notNull(), // Presensi | Izin/Cuti | Kinerja | Payroll | Backup | Keamanan
  judul: text('judul').notNull(),
  pesan: text('pesan').notNull(),
  tautan: text('tautan'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 29. audit_logs
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  userEmail: text('user_email').notNull(),
  roleName: text('role_name').notNull(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'set null' }),
  aksi: text('aksi').notNull(),
  modul: text('modul').notNull(),
  targetId: text('target_id'),
  detail: text('detail').notNull(),
  ipAddress: text('ip_address').default('127.0.0.1'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 30. pengaturan_sistem
export const pengaturanSistem = pgTable('pengaturan_sistem', {
  id: serial('id').primaryKey(),
  opdId: integer('opd_id').references(() => opd.id, { onDelete: 'cascade' }),
  kunci: text('kunci').notNull().unique(),
  nilai: text('nilai').notNull(),
  kategori: text('kategori').notNull().default('Umum'),
  deskripsi: text('deskripsi'),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const opdRelations = relations(opd, ({ many }) => ({
  pegawai: many(pegawai),
  unitKerja: many(unitKerja),
  bidang: many(bidang),
}));

export const pegawaiRelations = relations(pegawai, ({ one, many }) => ({
  opd: one(opd, { fields: [pegawai.opdId], references: [opd.id] }),
  unitKerja: one(unitKerja, { fields: [pegawai.unitKerjaId], references: [unitKerja.id] }),
  bidang: one(bidang, { fields: [pegawai.bidangId], references: [bidang.id] }),
  jabatan: one(jabatan, { fields: [pegawai.jabatanId], references: [jabatan.id] }),
  golongan: one(golongan, { fields: [pegawai.golonganId], references: [golongan.id] }),
  presensi: many(presensi),
}));

export const usersRelations = relations(users, ({ one }) => ({
  role: one(roles, { fields: [users.roleId], references: [roles.id] }),
  opd: one(opd, { fields: [users.opdId], references: [opd.id] }),
  pegawai: one(pegawai, { fields: [users.pegawaiId], references: [pegawai.id] }),
}));
