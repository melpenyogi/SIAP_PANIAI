import crypto from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  aktivitasKinerja,
  auditLogs,
  backup,
  backupLogs,
  bidang,
  dataKepegawaian,
  detailPayroll,
  dokumenPegawai,
  golongan,
  jabatan,
  jadwalKerja,
  kalenderKerja,
  komponenGaji,
  koreksiPresensi,
  laporanKinerja,
  notifikasi,
  opd,
  payroll,
  pegawai,
  pengajuanCuti,
  pengajuanIzin,
  pengaturanSistem,
  permissions,
  presensi,
  rolePermissions,
  roles,
  slipGaji,
  targetKinerja,
  unitKerja,
  users,
  verifikasiKinerja,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export async function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [roleCount] = await db.select({ count: sql<number>`count(*)::int` }).from(roles);
  if ((roleCount?.count ?? 0) > 0) {
    return;
  }

  // 1. Seed 11 Roles
  const roleDefs = [
    { name: 'Super Administrator Kabupaten', slug: 'super_admin', description: 'Kendali penuh seluruh OPD, user, payroll, backup, dan audit Kabupaten Paniai.', level: 1, scope: 'kabupaten' },
    { name: 'Administrator BKPSDM', slug: 'admin_bkpsdm', description: 'Pengelola kepegawaian, presensi, dan kinerja lintas OPD Kabupaten Paniai.', level: 2, scope: 'kabupaten' },
    { name: 'Administrator OPD', slug: 'admin_opd', description: 'Pengelola pegawai, presensi, izin, dan laporan pada OPD masing-masing.', level: 3, scope: 'opd' },
    { name: 'Kepala OPD', slug: 'kepala_opd', description: 'Pejabat berwenang menyetujui cuti, kinerja, dan penguncian payroll OPD.', level: 4, scope: 'opd' },
    { name: 'Sekretaris OPD', slug: 'sekretaris_opd', description: 'Verifikator administrasi kepegawaian, presensi, dan pelaporan OPD.', level: 5, scope: 'opd' },
    { name: 'Bendahara OPD', slug: 'bendahara_opd', description: 'Pengelola komponen gaji, simulasi, validasi payroll, dan slip gaji OPD.', level: 6, scope: 'opd' },
    { name: 'Operator Presensi', slug: 'operator_presensi', description: 'Pengelola presensi harian, koreksi presensi, dan integrasi mesin absensi OPD.', level: 7, scope: 'opd' },
    { name: 'Admin Kepegawaian', slug: 'admin_kepegawaian', description: 'Pengelola master data pegawai, SK, golongan, dan dokumen ASN OPD.', level: 8, scope: 'opd' },
    { name: 'Atasan Langsung', slug: 'atasan_langsung', description: 'Verifikator awal izin, cuti, koreksi presensi, dan aktivitas kinerja bawahan.', level: 9, scope: 'opd' },
    { name: 'Pegawai ASN', slug: 'pegawai_asn', description: 'Portal pribadi presensi, pengajuan cuti/izin, SKP/kinerja, dan slip gaji ASN.', level: 10, scope: 'self' },
    { name: 'Pegawai Non-ASN', slug: 'pegawai_non_asn', description: 'Portal pribadi presensi, pengajuan izin, laporan harian, dan honorarium Non-ASN.', level: 11, scope: 'self' },
  ];
  const insertedRoles = await db.insert(roles).values(roleDefs).returning();
  const roleBySlug = new Map(insertedRoles.map((r) => [r.slug, r]));

  // 2. Seed Permissions
  const permDefs = [
    { code: 'dashboard.kabupaten', module: 'Dashboard', name: 'Dashboard Kabupaten' },
    { code: 'dashboard.opd', module: 'Dashboard', name: 'Dashboard OPD' },
    { code: 'dashboard.pegawai', module: 'Dashboard', name: 'Dashboard Pegawai' },
    { code: 'master.read', module: 'Master Data', name: 'Lihat Master Data' },
    { code: 'master.write', module: 'Master Data', name: 'Kelola Master Data' },
    { code: 'presensi.read', module: 'Presensi', name: 'Lihat Presensi' },
    { code: 'presensi.self', module: 'Presensi', name: 'Presensi Pribadi' },
    { code: 'presensi.manage', module: 'Presensi', name: 'Kelola & Koreksi Presensi' },
    { code: 'jadwal.manage', module: 'Jadwal & Kalender', name: 'Kelola Jadwal & Kalender Kerja' },
    { code: 'izin_cuti.submit', module: 'Izin & Cuti', name: 'Ajukan Izin & Cuti' },
    { code: 'izin_cuti.verify_atasan', module: 'Izin & Cuti', name: 'Verifikasi Atasan Langsung' },
    { code: 'izin_cuti.approve_opd', module: 'Izin & Cuti', name: 'Persetujuan Pejabat / OPD' },
    { code: 'kinerja.submit', module: 'Kinerja', name: 'Input Kinerja & SKP' },
    { code: 'kinerja.verify', module: 'Kinerja', name: 'Verifikasi & Evaluasi Kinerja' },
    { code: 'payroll.read', module: 'Payroll', name: 'Lihat Payroll & Slip Gaji' },
    { code: 'payroll.manage', module: 'Payroll', name: 'Kelola & Validasi Payroll' },
    { code: 'payroll.approve', module: 'Payroll', name: 'Setujui & Kunci Payroll' },
    { code: 'backup.manage', module: 'Backup', name: 'Kelola Backup & Restore' },
    { code: 'laporan.export', module: 'Laporan', name: 'Export Laporan PDF/Excel/CSV' },
    { code: 'sistem.manage', module: 'Sistem', name: 'Pengaturan Sistem, Role & Audit Log' },
  ];
  const insertedPerms = await db.insert(permissions).values(permDefs).returning();
  const permByCode = new Map(insertedPerms.map((p) => [p.code, p]));

  const rolePermMap: Record<string, string[]> = {
    super_admin: permDefs.map((p) => p.code),
    admin_bkpsdm: [
      'dashboard.kabupaten', 'dashboard.opd', 'master.read', 'master.write',
      'presensi.read', 'presensi.manage', 'jadwal.manage', 'izin_cuti.verify_atasan',
      'izin_cuti.approve_opd', 'kinerja.verify', 'payroll.read', 'laporan.export',
    ],
    admin_opd: [
      'dashboard.opd', 'master.read', 'master.write', 'presensi.read', 'presensi.manage',
      'jadwal.manage', 'izin_cuti.verify_atasan', 'izin_cuti.approve_opd', 'kinerja.verify',
      'payroll.read', 'backup.manage', 'laporan.export',
    ],
    kepala_opd: [
      'dashboard.opd', 'master.read', 'presensi.read', 'izin_cuti.approve_opd',
      'kinerja.verify', 'payroll.read', 'payroll.approve', 'laporan.export',
    ],
    sekretaris_opd: [
      'dashboard.opd', 'master.read', 'master.write', 'presensi.read', 'presensi.manage',
      'izin_cuti.verify_atasan', 'izin_cuti.approve_opd', 'kinerja.verify', 'laporan.export',
    ],
    bendahara_opd: [
      'dashboard.opd', 'master.read', 'presensi.read', 'payroll.read', 'payroll.manage', 'laporan.export',
    ],
    operator_presensi: [
      'dashboard.opd', 'master.read', 'presensi.read', 'presensi.manage', 'jadwal.manage', 'laporan.export',
    ],
    admin_kepegawaian: [
      'dashboard.opd', 'master.read', 'master.write', 'presensi.read', 'izin_cuti.verify_atasan', 'laporan.export',
    ],
    atasan_langsung: [
      'dashboard.opd', 'dashboard.pegawai', 'presensi.read', 'presensi.self',
      'izin_cuti.submit', 'izin_cuti.verify_atasan', 'kinerja.submit', 'kinerja.verify', 'payroll.read',
    ],
    pegawai_asn: ['dashboard.pegawai', 'presensi.self', 'izin_cuti.submit', 'kinerja.submit', 'payroll.read'],
    pegawai_non_asn: ['dashboard.pegawai', 'presensi.self', 'izin_cuti.submit', 'kinerja.submit', 'payroll.read'],
  };

  const rpRows: Array<{ roleId: number; permissionId: number }> = [];
  for (const [slug, codes] of Object.entries(rolePermMap)) {
    const r = roleBySlug.get(slug);
    if (!r) continue;
    for (const c of codes) {
      const p = permByCode.get(c);
      if (p) rpRows.push({ roleId: r.id, permissionId: p.id });
    }
  }
  await db.insert(rolePermissions).values(rpRows);

  // 3. Seed OPD Pemerintah Kabupaten Paniai
  const opdRows = await db
    .insert(opd)
    .values([
      {
        kodeOpd: 'OPD-01',
        namaOpd: 'Sekretariat Daerah Kabupaten Paniai',
        singkatan: 'SETDA',
        alamat: 'Jl. Kompleks Perkantoran Bupati Madi, Enarotali, Kab. Paniai',
        email: 'setda@paniaikab.go.id',
        telepon: '(0984) 21001',
        latitude: '-3.9318000',
        longitude: '136.3652000',
        radiusMeter: 200,
        kepalaOpdNama: 'Drs. Yulianus Pigai, M.Si',
      },
      {
        kodeOpd: 'OPD-02',
        namaOpd: 'Badan Kepegawaian dan Pengembangan Sumber Daya Manusia',
        singkatan: 'BKPSDM',
        alamat: 'Jl. Poros Madi - Enarotali KM 3, Kab. Paniai',
        email: 'bkpsdm@paniaikab.go.id',
        telepon: '(0984) 21045',
        latitude: '-3.9325000',
        longitude: '136.3661000',
        radiusMeter: 150,
        kepalaOpdNama: 'Melpen Yogi, S.STP, M.AP',
      },
      {
        kodeOpd: 'OPD-03',
        namaOpd: 'Dinas Komunikasi dan Informatika',
        singkatan: 'DISKOMINFO',
        alamat: 'Kompleks Pusat Pemerintahan Madi, Kab. Paniai',
        email: 'diskominfo@paniaikab.go.id',
        telepon: '(0984) 21088',
        latitude: '-3.9331000',
        longitude: '136.3670000',
        radiusMeter: 150,
        kepalaOpdNama: 'Obetnego Gobai, S.Kom, M.T',
      },
      {
        kodeOpd: 'OPD-04',
        namaOpd: 'Badan Pengelola Keuangan dan Aset Daerah',
        singkatan: 'BPKAD',
        alamat: 'Jl. Perkantoran Pemda Madi, Kab. Paniai',
        email: 'bpkad@paniaikab.go.id',
        telepon: '(0984) 21019',
        latitude: '-3.9312000',
        longitude: '136.3645000',
        radiusMeter: 150,
        kepalaOpdNama: 'Martina Nawipa, S.E., M.Ak',
      },
      {
        kodeOpd: 'OPD-05',
        namaOpd: 'Dinas Pendidikan dan Kebudayaan',
        singkatan: 'DISDIKBUD',
        alamat: 'Jl. Pendidikan Enarotali, Kab. Paniai',
        email: 'disdikbud@paniaikab.go.id',
        telepon: '(0984) 21104',
        latitude: '-3.9344000',
        longitude: '136.3682000',
        radiusMeter: 200,
        kepalaOpdNama: 'Paskalis Kayame, S.Pd., M.Pd',
      },
      {
        kodeOpd: 'OPD-06',
        namaOpd: 'Dinas Kesehatan Kabupaten Paniai',
        singkatan: 'DINKES',
        alamat: 'Jl. Kesehatan RSUD Paniai, Madi, Kab. Paniai',
        email: 'dinkes@paniaikab.go.id',
        telepon: '(0984) 21122',
        latitude: '-3.9351000',
        longitude: '136.3694000',
        radiusMeter: 250,
        kepalaOpdNama: 'dr. Yohana Degei, M.Kes',
      },
    ])
    .returning();

  // 4. Unit Kerja & Bidang
  const unitRows = await db
    .insert(unitKerja)
    .values(
      opdRows.map((o, idx) => ({
        opdId: o.id,
        kodeUnit: `UK-${String(idx + 1).padStart(2, '0')}`,
        namaUnit: `Kantor Induk ${o.singkatan}`,
        alamat: o.alamat,
      })),
    )
    .returning();

  const bidangRows = await db
    .insert(bidang)
    .values([
      { opdId: opdRows[0].id, unitKerjaId: unitRows[0].id, kodeBidang: 'BID-01', namaBidang: 'Bagian Organisasi & Tata Laksana', namaSubbidang: 'Subbag Kepegawaian & Umum' },
      { opdId: opdRows[1].id, unitKerjaId: unitRows[1].id, kodeBidang: 'BID-02', namaBidang: 'Bidang Mutasi & Informasi Kepegawaian', namaSubbidang: 'Subbid Sistem Informasi ASN' },
      { opdId: opdRows[2].id, unitKerjaId: unitRows[2].id, kodeBidang: 'BID-03', namaBidang: 'Bidang Aplikasi & Infrastruktur TIK', namaSubbidang: 'Subbid Data Center & Keamanan' },
      { opdId: opdRows[3].id, unitKerjaId: unitRows[3].id, kodeBidang: 'BID-04', namaBidang: 'Bidang Perbendaharaan & Belanja Pegawai', namaSubbidang: 'Subbid Belanja Gaji & TPP' },
      { opdId: opdRows[4].id, unitKerjaId: unitRows[4].id, kodeBidang: 'BID-05', namaBidang: 'Bidang Pembinaan GTK & Kurikulum', namaSubbidang: 'Subbid Administrasi Guru' },
      { opdId: opdRows[5].id, unitKerjaId: unitRows[5].id, kodeBidang: 'BID-06', namaBidang: 'Bidang Pelayanan Kesehatan', namaSubbidang: 'Subbid SDM Kesehatan' },
    ])
    .returning();

  // 5. Golongan & Jabatan
  const golonganRows = await db
    .insert(golongan)
    .values([
      { kodeGolongan: 'IV/c', pangkat: 'Pembina Utama Muda', gajiPokokDasar: 4850000 },
      { kodeGolongan: 'IV/a', pangkat: 'Pembina', gajiPokokDasar: 4320000 },
      { kodeGolongan: 'III/d', pangkat: 'Penata Tingkat I', gajiPokokDasar: 3980000 },
      { kodeGolongan: 'III/c', pangkat: 'Penata', gajiPokokDasar: 3760000 },
      { kodeGolongan: 'III/b', pangkat: 'Penata Muda Tingkat I', gajiPokokDasar: 3540000 },
      { kodeGolongan: 'III/a', pangkat: 'Penata Muda', gajiPokokDasar: 3320000 },
      { kodeGolongan: 'II/c', pangkat: 'Pengatur', gajiPokokDasar: 2950000 },
      { kodeGolongan: 'NON-ASN', pangkat: 'Tenaga Kontrak Daerah', gajiPokokDasar: 2450000 },
    ])
    .returning();

  const jabatanRows = await db
    .insert(jabatan)
    .values([
      { opdId: null, namaJabatan: 'Kepala OPD / Kepala Dinas', jenisJabatan: 'Struktural', eselon: 'II.b', kelasJabatan: 14, tunjanganJabatan: 2025000 },
      { opdId: null, namaJabatan: 'Sekretaris OPD', jenisJabatan: 'Struktural', eselon: 'III.a', kelasJabatan: 12, tunjanganJabatan: 1260000 },
      { opdId: null, namaJabatan: 'Kepala Bidang', jenisJabatan: 'Struktural', eselon: 'III.b', kelasJabatan: 11, tunjanganJabatan: 980000 },
      { opdId: null, namaJabatan: 'Kepala Subbidang / Kasubbag', jenisJabatan: 'Struktural', eselon: 'IV.a', kelasJabatan: 9, tunjanganJabatan: 540000 },
      { opdId: null, namaJabatan: 'Pranata Komputer Ahli Muda', jenisJabatan: 'Fungsional', eselon: '-', kelasJabatan: 9, tunjanganJabatan: 600000 },
      { opdId: null, namaJabatan: 'Analis SDM Aparatur', jenisJabatan: 'Fungsional', eselon: '-', kelasJabatan: 8, tunjanganJabatan: 480000 },
      { opdId: null, namaJabatan: 'Bendahara Pengeluaran', jenisJabatan: 'Pelaksana', eselon: '-', kelasJabatan: 7, tunjanganJabatan: 420000 },
      { opdId: null, namaJabatan: 'Staf Administrasi / Operator', jenisJabatan: 'Pelaksana', eselon: '-', kelasJabatan: 5, tunjanganJabatan: 250000 },
    ])
    .returning();

  // 6. Pegawai (14 Pegawai lintas OPD Kab. Paniai)
  const avatarAdmin = '/src/assets/images/avatar_bupati_admin_1797327965791.jpg';
  const avatarMale = '/src/assets/images/avatar_asn_male_1797327966813.jpg';
  const avatarFemale = '/src/assets/images/avatar_asn_female_1797327966772.jpg';

  const pegawaiSeeds = [
    { opdIdx: 0, nip: '197204121998031004', nama: 'Drs. Yulianus Pigai, M.Si', jk: 'L', email: 'yulianus.pigai@paniaikab.go.id', jabIdx: 0, golIdx: 0, status: 'ASN', foto: avatarAdmin },
    { opdIdx: 1, nip: '198409182009031002', nama: 'Melpen Yogi, S.STP, M.AP', jk: 'L', email: 'melpenyogi2019@gmail.com', jabIdx: 0, golIdx: 1, status: 'ASN', foto: avatarAdmin },
    { opdIdx: 1, nip: '198805212014032005', nama: 'Yuliana Mote, S.Sos', jk: 'P', email: 'yuliana.mote@paniaikab.go.id', jabIdx: 3, golIdx: 3, status: 'ASN', foto: avatarFemale },
    { opdIdx: 1, nip: '199311042019031009', nama: 'Elias Bunai, S.Kom', jk: 'L', email: 'elias.bunai@paniaikab.go.id', jabIdx: 5, golIdx: 4, status: 'ASN', foto: avatarMale },
    { opdIdx: 2, nip: '198602142011041003', nama: 'Obetnego Gobai, S.Kom, M.T', jk: 'L', email: 'obetnego.gobai@paniaikab.go.id', jabIdx: 0, golIdx: 1, status: 'ASN', foto: avatarMale },
    { opdIdx: 2, nip: '199107192018031007', nama: 'Yohanes Yeimo, S.T', jk: 'L', email: 'yohanes.yeimo@paniaikab.go.id', jabIdx: 4, golIdx: 4, status: 'ASN', foto: avatarMale },
    { opdIdx: 2, nip: '199503122022032011', nama: 'Agustina Tebai, S.Kom', jk: 'P', email: 'agustina.tebai@paniaikab.go.id', jabIdx: 7, golIdx: 5, status: 'PPPK', foto: avatarFemale },
    { opdIdx: 3, nip: '198308292008032001', nama: 'Martina Nawipa, S.E., M.Ak', jk: 'P', email: 'martina.nawipa@paniaikab.go.id', jabIdx: 0, golIdx: 1, status: 'ASN', foto: avatarFemale },
    { opdIdx: 3, nip: '199006152015032006', nama: 'Fransiska Kudiai, S.E', jk: 'P', email: 'fransiska.kudiai@paniaikab.go.id', jabIdx: 6, golIdx: 3, status: 'ASN', foto: avatarFemale },
    { opdIdx: 4, nip: '197912052005021002', nama: 'Paskalis Kayame, S.Pd., M.Pd', jk: 'L', email: 'paskalis.kayame@paniaikab.go.id', jabIdx: 0, golIdx: 0, status: 'ASN', foto: avatarAdmin },
    { opdIdx: 4, nip: '199204082019031008', nama: 'Markus Kobepa, S.Pd', jk: 'L', email: 'markus.kobepa@paniaikab.go.id', jabIdx: 2, golIdx: 3, status: 'ASN', foto: avatarMale },
    { opdIdx: 5, nip: '198501222010032004', nama: 'dr. Yohana Degei, M.Kes', jk: 'P', email: 'yohana.degei@paniaikab.go.id', jabIdx: 0, golIdx: 1, status: 'ASN', foto: avatarFemale },
    { opdIdx: 5, nip: '199408112020121003', nama: 'Darius Zonggonau, S.Kep', jk: 'L', email: 'darius.zonggonau@paniaikab.go.id', jabIdx: 4, golIdx: 5, status: 'ASN', foto: avatarMale },
    { opdIdx: 2, nip: 'PTT-PANIAI-2024018', nama: 'Nataniel Pekei', jk: 'L', email: 'nataniel.pekei@paniaikab.go.id', jabIdx: 7, golIdx: 7, status: 'Non-ASN', foto: avatarMale },
  ];

  const insertedPegawai = await db
    .insert(pegawai)
    .values(
      pegawaiSeeds.map((p) => ({
        opdId: opdRows[p.opdIdx].id,
        unitKerjaId: unitRows[p.opdIdx].id,
        bidangId: bidangRows[p.opdIdx].id,
        jabatanId: jabatanRows[p.jabIdx].id,
        golonganId: golonganRows[p.golIdx].id,
        nip: p.nip,
        namaLengkap: p.nama,
        jenisKelamin: p.jk,
        tempatLahir: 'Enarotali',
        tanggalLahir: '1988-05-14',
        email: p.email,
        noHp: '081248001900',
        alamat: 'Distrik Paniai Timur, Kab. Paniai, Papua Tengah',
        statusKepegawaian: p.status,
        statusAktif: true,
        fotoUrl: p.foto,
        sisaCutiTahunan: 12,
        tanggalMasuk: '2015-03-01',
      })),
    )
    .returning();

  // Set atasan langsung (kepala OPD membawahi staf di OPD yang sama)
  for (const peg of insertedPegawai) {
    const kepala = insertedPegawai.find((k) => k.opdId === peg.opdId && k.id !== peg.id);
    if (kepala && peg.jabatanId !== jabatanRows[0].id) {
      await db.update(pegawai).set({ atasanLangsungId: kepala.id }).where(sql`${pegawai.id} = ${peg.id}`);
    }
  }

  // 7. Seed Users (Super Admin + OPD / ASN accounts)
  const superRole = roleBySlug.get('super_admin')!;
  const bkpsdmRole = roleBySlug.get('admin_bkpsdm')!;
  const adminOpdRole = roleBySlug.get('admin_opd')!;
  const bendaharaRole = roleBySlug.get('bendahara_opd')!;
  const pegawaiRole = roleBySlug.get('pegawai_asn')!;

  const insertedUsers = await db
    .insert(users)
    .values([
      {
        email: 'melpenyogi2019@gmail.com',
        username: 'superadmin.paniai',
        namaTampilan: 'Melpen Yogi (Super Admin Kab. Paniai)',
        roleId: superRole.id,
        opdId: null,
        pegawaiId: insertedPegawai[1].id,
        twoFactorEnabled: true,
        isActive: true,
      },
      {
        email: 'yuliana.mote@paniaikab.go.id',
        username: '198805212014032005',
        namaTampilan: 'Yuliana Mote, S.Sos',
        roleId: bkpsdmRole.id,
        opdId: opdRows[1].id,
        pegawaiId: insertedPegawai[2].id,
        isActive: true,
      },
      {
        email: 'obetnego.gobai@paniaikab.go.id',
        username: '198602142011041003',
        namaTampilan: 'Obetnego Gobai, S.Kom, M.T',
        roleId: adminOpdRole.id,
        opdId: opdRows[2].id,
        pegawaiId: insertedPegawai[4].id,
        isActive: true,
      },
      {
        email: 'fransiska.kudiai@paniaikab.go.id',
        username: '199006152015032006',
        namaTampilan: 'Fransiska Kudiai, S.E',
        roleId: bendaharaRole.id,
        opdId: opdRows[3].id,
        pegawaiId: insertedPegawai[8].id,
        isActive: true,
      },
      {
        email: 'yohanes.yeimo@paniaikab.go.id',
        username: '199107192018031007',
        namaTampilan: 'Yohanes Yeimo, S.T',
        roleId: pegawaiRole.id,
        opdId: opdRows[2].id,
        pegawaiId: insertedPegawai[5].id,
        isActive: true,
      },
    ])
    .returning();

  // 8. Data Kepegawaian & Dokumen Pegawai
  await db.insert(dataKepegawaian).values([
    { pegawaiId: insertedPegawai[1].id, jenisPerubahan: 'Kenaikan Pangkat', nomorSk: 'SK.823/114/BUP-PAN/2025', tanggalSk: '2025-04-01', tmt: '2025-04-01', keterangan: 'Pembina (IV/a) - Kepala BKPSDM', createdBy: 'BKPSDM Paniai' },
    { pegawaiId: insertedPegawai[5].id, jenisPerubahan: 'Penyesuaian Jabatan', nomorSk: 'SK.821/042/SETDA-PAN/2025', tanggalSk: '2025-07-15', tmt: '2025-08-01', keterangan: 'Pranata Komputer Ahli Muda Diskominfo', createdBy: 'BKPSDM Paniai' },
  ]);

  await db.insert(dokumenPegawai).values([
    { pegawaiId: insertedPegawai[1].id, opdId: opdRows[1].id, kategori: 'SK Jabatan', namaDokumen: 'SK Kepala BKPSDM Kab. Paniai', nomorDokumen: '821.2/014/BUP/2025', ukuranFile: '412 KB', checksum: 'sha256:9f82a10c4b', uploadedBy: 'Admin Kepegawaian' },
    { pegawaiId: insertedPegawai[5].id, opdId: opdRows[2].id, kategori: 'SK PNS', namaDokumen: 'SK Pengangkatan PNS Yohanes Yeimo', nomorDokumen: '813/198/BUP/2019', ukuranFile: '328 KB', checksum: 'sha256:3c48e91d22', uploadedBy: 'Admin OPD Diskominfo' },
  ]);

  // 9. Jadwal Kerja & Kalender Kerja
  const jadwalRows = await db
    .insert(jadwalKerja)
    .values([
      { opdId: null, namaJadwal: 'Jam Kerja Reguler Pemkab Paniai', jamMasuk: '08:00', jamPulang: '16:00', toleransiMenit: 15, batasAbsenMasuk: '11:30', batasAbsenPulang: '20:00', hariKerja: 'Senin-Jumat', isDefault: true },
      { opdId: opdRows[5].id, namaJadwal: 'Shift Pagi Layanan Kesehatan', jamMasuk: '07:30', jamPulang: '14:30', toleransiMenit: 10, batasAbsenMasuk: '10:00', batasAbsenPulang: '18:00', hariKerja: 'Senin-Sabtu', isDefault: false },
    ])
    .returning();

  await db.insert(kalenderKerja).values([
    { opdId: null, tanggal: '2026-12-25', jenisHari: 'Libur Nasional', keterangan: 'Hari Raya Natal 2026', tahun: 2026 },
    { opdId: null, tanggal: '2026-12-26', jenisHari: 'Libur Daerah', keterangan: 'Cuti Bersama Natal Provinsi Papua Tengah', tahun: 2026 },
    { opdId: null, tanggal: '2026-11-12', jenisHari: 'Libur Daerah', keterangan: 'Hari Jadi Kabupaten Paniai', tahun: 2026 },
  ]);

  // 10. Presensi (5 hari terakhir + hari ini untuk metrik & grafik dinamis)
  const presensiValues: Array<typeof presensi.$inferInsert> = [];
  for (let dayOffset = -4; dayOffset <= 0; dayOffset++) {
    const tgl = todayStr(dayOffset);
    insertedPegawai.forEach((p, idx) => {
      if (dayOffset === 0 && idx >= 12) return; // beberapa belum check-in hari ini
      let status = 'Hadir';
      let telat = 0;
      let jamM = '07:52:14';
      let jamP: string | null = dayOffset < 0 ? '16:04:30' : null;
      if (idx % 5 === 3) {
        status = 'Terlambat';
        telat = 18 + (idx % 12);
        jamM = `08:${String(16 + (idx % 20)).padStart(2, '0')}:10`;
      } else if (idx === 10 && dayOffset === 0) {
        status = 'Izin';
        jamM = '';
        jamP = null;
      } else if (idx === 11 && dayOffset === 0) {
        status = 'Cuti';
        jamM = '';
        jamP = null;
      }
      presensiValues.push({
        pegawaiId: p.id,
        opdId: p.opdId,
        jadwalId: jadwalRows[0].id,
        tanggal: tgl,
        jamMasuk: jamM || null,
        jamPulang: jamP,
        statusKehadiran: status,
        keterlambatanMenit: telat,
        latMasuk: '-3.9324',
        lngMasuk: '136.3660',
        jarakMeter: 24 + (idx * 7),
        deviceInfo: idx % 3 === 0 ? 'Fingerprint ZKTeco Madi-01' : 'Browser Web / GPS Terverifikasi',
        sumberPresensi: idx % 3 === 0 ? 'Fingerprint/API' : 'Web/GPS',
        catatan: status === 'Terlambat' ? 'Keterlambatan di atas toleransi 15 menit' : null,
      });
    });
  }
  const insertedPresensi = await db.insert(presensi).values(presensiValues).returning();

  // 11. Koreksi Presensi, Izin, Cuti
  await db.insert(koreksiPresensi).values([
    {
      presensiId: insertedPresensi[3]?.id ?? null,
      pegawaiId: insertedPegawai[3].id,
      opdId: insertedPegawai[3].opdId,
      tanggal: todayStr(-1),
      jamMasukBaru: '08:05:00',
      jamPulangBaru: '16:10:00',
      alasan: 'Gangguan jaringan lokal di kantor BKPSDM saat check-in pagi',
      status: 'Menunggu',
    },
  ]);

  await db.insert(pengajuanIzin).values([
    {
      pegawaiId: insertedPegawai[10].id,
      opdId: insertedPegawai[10].opdId,
      jenisIzin: 'Izin Dinas',
      tanggalMulai: todayStr(0),
      tanggalSelesai: todayStr(0),
      jumlahHari: 1,
      alasan: 'Koordinasi pengawasan ujian sekolah di Distrik Paniai Barat',
      lampiranNama: 'Surat_Tugas_Dinas_041.pdf',
      status: 'Menunggu Atasan',
    },
    {
      pegawaiId: insertedPegawai[6].id,
      opdId: insertedPegawai[6].opdId,
      jenisIzin: 'Sakit',
      tanggalMulai: todayStr(-2),
      tanggalSelesai: todayStr(-2),
      jumlahHari: 1,
      alasan: 'Demam ringan, istirahat sesuai keterangan dokter RSUD Paniai',
      lampiranNama: 'Surat_Ket_Dokter_RSUD.pdf',
      status: 'Disetujui',
      verifikasiAtasanOleh: 'Obetnego Gobai, S.Kom, M.T',
      persetujuanOpdOleh: 'Obetnego Gobai, S.Kom, M.T',
      catatanPersetujuan: 'Disetujui sesuai surat keterangan medis',
    },
  ]);

  await db.insert(pengajuanCuti).values([
    {
      pegawaiId: insertedPegawai[11].id,
      opdId: insertedPegawai[11].opdId,
      jenisCuti: 'Cuti Tahunan',
      tanggalMulai: todayStr(0),
      tanggalSelesai: todayStr(3),
      jumlahHari: 4,
      alasan: 'Keperluan keluarga di Nabire',
      alamatSelamaCuti: 'Kel. Karang Tumaritis, Nabire',
      status: 'Disetujui',
      verifikasiAtasanOleh: 'Drs. Yulianus Pigai, M.Si',
      verifikasiOpdOleh: 'Admin OPD Dinkes',
      persetujuanPejabatOleh: 'Melpen Yogi, S.STP, M.AP',
    },
    {
      pegawaiId: insertedPegawai[5].id,
      opdId: insertedPegawai[5].opdId,
      jenisCuti: 'Cuti Alasan Penting',
      tanggalMulai: todayStr(5),
      tanggalSelesai: todayStr(7),
      jumlahHari: 3,
      alasan: 'Menghadiri upacara adat keluarga di Distrik Bibida',
      alamatSelamaCuti: 'Distrik Bibida, Kab. Paniai',
      status: 'Menunggu Atasan',
    },
  ]);

  // 12. Kinerja (Target SKP, Aktivitas Harian, Laporan Kinerja, Verifikasi)
  const targetRows = await db
    .insert(targetKinerja)
    .values([
      {
        pegawaiId: insertedPegawai[5].id,
        opdId: opdRows[2].id,
        tahun: 2026,
        periode: 'Tahunan',
        judulSkp: 'Pemeliharaan Jaringan & Server SPBE Pemkab Paniai',
        indikatorKinerja: 'Persentase uptime aplikasi layanan pemerintahan daerah',
        targetKuantitas: 12,
        satuan: 'Laporan Bulanan',
        bobotPersen: 60,
      },
      {
        pegawaiId: insertedPegawai[3].id,
        opdId: opdRows[1].id,
        tahun: 2026,
        periode: 'Tahunan',
        judulSkp: 'Pemutakhiran Data Kepegawaian Terpadu SIMPEG',
        indikatorKinerja: 'Jumlah berkas ASN terverifikasi per bulan',
        targetKuantitas: 240,
        satuan: 'Berkas',
        bobotPersen: 100,
      },
    ])
    .returning();

  await db.insert(aktivitasKinerja).values([
    {
      pegawaiId: insertedPegawai[5].id,
      opdId: opdRows[2].id,
      targetKinerjaId: targetRows[0].id,
      tanggal: todayStr(0),
      judulAktivitas: 'Konfigurasi Firewall & Monitoring Backup Server Madi',
      deskripsi: 'Melakukan audit rule firewall jaringan antar-OPD serta pengujian sinkronisasi backup harian.',
      targetHarian: '1 Laporan Audit',
      realisasiHarian: '100% Selesai',
      durasiMenit: 180,
      buktiNama: 'Log_Audit_Firewall_Des2026.pdf',
      statusVerifikasi: 'Menunggu',
    },
    {
      pegawaiId: insertedPegawai[3].id,
      opdId: opdRows[1].id,
      targetKinerjaId: targetRows[1].id,
      tanggal: todayStr(-1),
      judulAktivitas: 'Verifikasi SK Kenaikan Pangkat Periode Desember',
      deskripsi: 'Memeriksa kelengkapan berkas administrasi 24 ASN dari 6 OPD Kabupaten Paniai.',
      targetHarian: '24 Berkas',
      realisasiHarian: '24 Berkas',
      durasiMenit: 240,
      buktiNama: 'Rekap_Verifikasi_KP.xlsx',
      statusVerifikasi: 'Disetujui',
      diverifikasiOleh: 'Melpen Yogi, S.STP, M.AP',
      catatanAtasan: 'Lengkap dan sesuai ketentuan BKN.',
    },
  ]);

  const laporanRows = await db
    .insert(laporanKinerja)
    .values([
      {
        pegawaiId: insertedPegawai[5].id,
        opdId: opdRows[2].id,
        jenisLaporan: 'Bulanan',
        periode: '2026-12',
        totalAktivitas: 18,
        totalDurasiMenit: 3420,
        capaianPersen: '94.50',
        ringkasan: 'Pelaksanaan pemeliharaan infrastruktur SPBE, dukungan presensi elektronik, dan integrasi jaringan OPD berjalan lancar.',
        status: 'Dikirim',
      },
    ])
    .returning();

  await db.insert(verifikasiKinerja).values([
    {
      laporanKinerjaId: laporanRows[0].id,
      verifikatorNama: 'Obetnego Gobai, S.Kom, M.T',
      statusKeputusan: 'Disetujui',
      nilaiKinerja: 95,
      catatanEvaluasi: 'Target indikator SPBE tercapai sangat baik.',
    },
  ]);

  // 13. Komponen Gaji (dapat dikonfigurasi oleh Administrator berwenang)
  await db.insert(komponenGaji).values([
    { kodeKomponen: 'GAPOK', namaKomponen: 'Gaji Pokok (Berdasarkan Golongan)', kategori: 'Gaji Pokok', sifat: 'Penambah', dasarPerhitungan: 'Nominal Tetap', nilaiDefault: '0', isAktif: true, keterangan: 'Mengikuti tabel golongan pegawai aktif' },
    { kodeKomponen: 'TUNJ-JAB', namaKomponen: 'Tunjangan Jabatan Struktural/Fungsional', kategori: 'Tunjangan', sifat: 'Penambah', dasarPerhitungan: 'Nominal Tetap', nilaiDefault: '0', isAktif: true, keterangan: 'Mengikuti master jabatan OPD' },
    { kodeKomponen: 'TUNJ-KEL', namaKomponen: 'Tunjangan Keluarga & Beras', kategori: 'Tunjangan', sifat: 'Penambah', dasarPerhitungan: 'Persentase Gaji Pokok', nilaiDefault: '12', isAktif: true, keterangan: 'Parameter persentase dapat disesuaikan peraturan Pemda' },
    { kodeKomponen: 'TPP-ASN', namaKomponen: 'Tambahan Penghasilan Pegawai (TPP)', kategori: 'TPP', sifat: 'Penambah', dasarPerhitungan: 'Berbasis Kehadiran & Kinerja', nilaiDefault: '2500000', isAktif: true, keterangan: 'Nilai dasar TPP dikalikan bobot kehadiran & skor kinerja' },
    { kodeKomponen: 'POT-PPH21', namaKomponen: 'Potongan PPh Pasal 21', kategori: 'Potongan Pajak', sifat: 'Pengurang', dasarPerhitungan: 'Persentase Gaji Pokok', nilaiDefault: '5', isAktif: true, keterangan: 'Parameter pajak sesuai ketentuan perpajakan berlaku' },
    { kodeKomponen: 'POT-BPJS', namaKomponen: 'Iuran JKN / BPJS Kesehatan & Taspen', kategori: 'Potongan Iuran', sifat: 'Pengurang', dasarPerhitungan: 'Persentase Gaji Pokok', nilaiDefault: '4', isAktif: true, keterangan: 'Iuran jaminan sosial ASN' },
  ]);

  // 14. Payroll Sample (Diskominfo & BKPSDM)
  const diskPegawai = insertedPegawai.filter((p) => p.opdId === opdRows[2].id);
  const [payrollRow] = await db
    .insert(payroll)
    .values({
      opdId: opdRows[2].id,
      periodeBulan: 12,
      periodeTahun: 2026,
      kodePayroll: 'PAY-DISKOMINFO-202612',
      status: 'Disetujui Pejabat',
      totalPegawai: diskPegawai.length,
      totalBruto: '24850000',
      totalPotongan: '1980000',
      totalNetto: '22870000',
      dibuatOleh: 'Fransiska Kudiai, S.E',
      disetujuiOleh: 'Obetnego Gobai, S.Kom, M.T',
    })
    .returning();

  for (const peg of diskPegawai) {
    const gol = golonganRows.find((g) => g.id === peg.golonganId);
    const jab = jabatanRows.find((j) => j.id === peg.jabatanId);
    const gapok = gol?.gajiPokokDasar ?? 2500000;
    const tunj = (jab?.tunjanganJabatan ?? 250000) + Math.round(gapok * 0.12);
    const tpp = peg.statusKepegawaian === 'Non-ASN' ? 1000000 : 2350000;
    const bruto = gapok + tunj + tpp;
    const pot = Math.round(gapok * 0.09);
    const netto = bruto - pot;

    const [det] = await db
      .insert(detailPayroll)
      .values({
        payrollId: payrollRow.id,
        pegawaiId: peg.id,
        opdId: peg.opdId,
        hariHadir: 21,
        hariTerlambat: 1,
        hariAlpha: 0,
        skorKinerja: '94.50',
        gajiPokok: String(gapok),
        totalTunjangan: String(tunj),
        tppDiterima: String(tpp),
        totalPenambah: String(bruto),
        totalPotongan: String(pot),
        gajiBersih: String(netto),
        rincianJson: [
          { nama: 'Gaji Pokok', kategori: 'Gaji Pokok', sifat: 'Penambah', jumlah: gapok },
          { nama: 'Tunjangan Jabatan & Keluarga', kategori: 'Tunjangan', sifat: 'Penambah', jumlah: tunj },
          { nama: 'TPP (Kehadiran & Kinerja)', kategori: 'TPP', sifat: 'Penambah', jumlah: tpp },
          { nama: 'Potongan Pajak & Iuran', kategori: 'Potongan', sifat: 'Pengurang', jumlah: pot },
        ],
      })
      .returning();

    await db.insert(slipGaji).values({
      payrollId: payrollRow.id,
      detailPayrollId: det.id,
      pegawaiId: peg.id,
      opdId: peg.opdId,
      nomorSlip: `SLIP-PAN-${payrollRow.periodeTahun}${String(payrollRow.periodeBulan).padStart(2, '0')}-${peg.id}`,
      periodeLabel: 'Desember 2026',
      checksum: crypto.createHash('sha256').update(`${peg.nip}-2026-12-${netto}`).digest('hex').slice(0, 24),
      isPublished: true,
    });
  }

  // 15. Backup & Backup Logs
  const [bkRow] = await db
    .insert(backup)
    .values([
      {
        opdId: null,
        namaBackup: 'Backup Penuh Kabupaten Paniai - Harian Otomatis',
        cakupan: 'Seluruh Sistem',
        metode: 'Otomatis',
        lokasiPenyimpanan: 'Server Utama + Eksternal (3-2-1)',
        ukuranBytes: 4829184,
        checksumSha256: crypto.createHash('sha256').update('paniai-full-backup-init').digest('hex'),
        status: 'Diverifikasi',
        terenkripsi: true,
        retensiHari: 90,
        dibuatOleh: 'Penjadwal Otomatis Sistem',
        snapshotJson: { opdCount: opdRows.length, pegawaiCount: insertedPegawai.length, tables: 30 },
      },
      {
        opdId: opdRows[2].id,
        namaBackup: 'Backup Data OPD Diskominfo - Desember 2026',
        cakupan: 'Per OPD',
        metode: 'Manual',
        lokasiPenyimpanan: 'Cloud Archive Terenkripsi',
        ukuranBytes: 1245184,
        checksumSha256: crypto.createHash('sha256').update('paniai-diskominfo-backup').digest('hex'),
        status: 'Diverifikasi',
        terenkripsi: true,
        retensiHari: 180,
        dibuatOleh: 'Obetnego Gobai, S.Kom, M.T',
        snapshotJson: { opd: 'DISKOMINFO', pegawaiCount: diskPegawai.length },
      },
    ])
    .returning();

  await db.insert(backupLogs).values([
    {
      backupId: bkRow.id,
      aksi: 'Backup',
      status: 'Berhasil',
      detail: 'Snapshot 30 tabel relasional berhasil dibuat dan dienkripsi AES-256.',
      dilakukanOleh: 'Penjadwal Otomatis Sistem',
    },
    {
      backupId: bkRow.id,
      aksi: 'Verifikasi Integritas',
      status: 'Valid',
      detail: 'Verifikasi checksum SHA-256 cocok pada salinan server utama dan penyimpanan eksternal (3-2-1).',
      dilakukanOleh: 'Melpen Yogi (Super Admin)',
    },
  ]);

  // 16. Notifikasi, Audit Logs & Pengaturan Sistem
  await db.insert(notifikasi).values([
    {
      userId: insertedUsers[0].id,
      opdId: null,
      kategori: 'Presensi',
      judul: 'Rekap Kehadiran Harian Kabupaten Paniai',
      pesan: '2 pegawai terdeteksi belum melakukan presensi masuk hari ini dan 1 koreksi presensi menunggu verifikasi.',
      tautan: 'presensi',
      isRead: false,
    },
    {
      userId: insertedUsers[0].id,
      opdId: opdRows[2].id,
      kategori: 'Payroll',
      judul: 'Payroll Diskominfo Periode Desember 2026 Disetujui',
      pesan: 'Penggajian periode Desember 2026 untuk Diskominfo telah disetujui pejabat dan siap dikunci.',
      tautan: 'payroll',
      isRead: false,
    },
    {
      userId: insertedUsers[0].id,
      opdId: null,
      kategori: 'Backup',
      judul: 'Backup Otomatis Terverifikasi',
      pesan: 'Cadangan database harian seluruh OPD berhasil disimpan pada lokasi 3-2-1 terenkripsi.',
      tautan: 'backup',
      isRead: true,
    },
  ]);

  await db.insert(auditLogs).values([
    {
      userId: insertedUsers[0].id,
      userEmail: 'melpenyogi2019@gmail.com',
      roleName: 'Super Administrator Kabupaten',
      opdId: null,
      aksi: 'INISIALISASI_SISTEM',
      modul: 'Sistem & Pengaturan',
      targetId: 'PANIAI-2026',
      detail: 'Inisialisasi master data OPD, RBAC 11 role, jadwal kerja, komponen gaji, dan backup 3-2-1 Pemkab Paniai.',
      ipAddress: '10.10.1.1',
    },
  ]);

  await db.insert(pengaturanSistem).values([
    { kunci: 'nama_instansi', nilai: 'Pemerintah Kabupaten Paniai', kategori: 'Instansi', deskripsi: 'Nama resmi instansi daerah' },
    { kunci: 'provinsi', nilai: 'Provinsi Papua Tengah', kategori: 'Instansi', deskripsi: 'Nama provinsi induk' },
    { kunci: 'tahun_anggaran', nilai: '2026', kategori: 'Umum', deskripsi: 'Tahun anggaran aktif' },
    { kunci: 'wajib_geofencing', nilai: 'true', kategori: 'Presensi', deskripsi: 'Validasi radius lokasi kantor saat presensi web/GPS' },
    { kunci: 'wajib_selfie', nilai: 'false', kategori: 'Presensi', deskripsi: 'Aktifkan verifikasi swafoto saat check-in/check-out' },
    { kunci: 'jadwal_backup_otomatis', nilai: 'Harian (02:00 WIT)', kategori: 'Backup', deskripsi: 'Jadwal pencadangan database otomatis 3-2-1' },
    { kunci: 'retensi_backup_hari', nilai: '90', kategori: 'Backup', deskripsi: 'Masa simpan arsip backup dalam hari' },
    { kunci: 'wajib_2fa_admin', nilai: 'true', kategori: 'Keamanan', deskripsi: 'Aktifkan verifikasi 2FA untuk akun administrator' },
  ]);
}
