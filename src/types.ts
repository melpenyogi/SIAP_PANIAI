export type ModuleKey =
  | 'dashboard'
  | 'pegawai_portal'
  | 'master'
  | 'presensi'
  | 'jadwal'
  | 'izin_cuti'
  | 'kinerja'
  | 'payroll'
  | 'backup'
  | 'laporan'
  | 'sistem'
  | 'pengaturan_pengguna';

export interface SessionUser {
  id: number;
  uid: string | null;
  email: string;
  username: string;
  namaTampilan: string;
  roleId: number;
  roleSlug: string;
  roleName: string;
  roleScope: 'kabupaten' | 'opd' | 'self' | string;
  roleLevel: number;
  opdId: number | null;
  opdNama: string | null;
  pegawaiId: number | null;
  twoFactorEnabled: boolean;
  permissions: string[];
  isPreviewMode?: boolean;
  actualRoleSlug?: string;
}

export interface OpdItem {
  id: number;
  kodeOpd: string;
  namaOpd: string;
  singkatan: string;
  alamat: string | null;
  email: string | null;
  telepon: string | null;
  latitude: string | null;
  longitude: string | null;
  radiusMeter: number;
  kepalaOpdNama: string | null;
  isActive: boolean;
}

export interface RoleItem {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  level: number;
  scope: string;
}

export interface PegawaiItem {
  id: number;
  opdId: number;
  unitKerjaId: number | null;
  bidangId: number | null;
  jabatanId: number | null;
  golonganId: number | null;
  nip: string;
  nik: string | null;
  namaLengkap: string;
  jenisKelamin: string;
  email: string;
  noHp: string | null;
  alamat: string | null;
  statusKepegawaian: string;
  statusAktif: boolean;
  fotoUrl: string | null;
  sisaCutiTahunan: number;
  tanggalMasuk: string | null;
  opdNama?: string;
  opdSingkatan?: string;
  jabatanNama?: string;
  golonganKode?: string;
  pangkatNama?: string;
  unitNama?: string;
  bidangNama?: string;
}

export interface DashboardSummary {
  kpis: {
    totalOpd: number;
    totalAsn: number;
    totalNonAsn: number;
    totalPegawaiAktif: number;
    hadirHariIni: number;
    terlambatHariIni: number;
    izinHariIni: number;
    sakitHariIni: number;
    cutiHariIni: number;
    tidakHadirHariIni: number;
    persentaseKehadiran: number;
    pendingApprovals: number;
  };
  charts: {
    dailyTrend: Array<{ tanggal: string; hadir: number; terlambat: number; lainnya: number }>;
    opdBreakdown: Array<{
      id: number;
      singkatan: string;
      namaOpd: string;
      totalPegawai: number;
      hadir: number;
      terlambat: number;
      persentase: number;
    }>;
    kinerjaTotalLaporan: number;
    aktivitasTotal: number;
    payrollSummary: Array<{
      kode: string;
      periode: string;
      bruto: number;
      netto: number;
      status: string;
    }>;
  };
  recentAudit: Array<{
    id: number;
    userEmail: string;
    roleName: string;
    aksi: string;
    modul: string;
    detail: string;
    createdAt: string;
  }>;
  selfSummary: {
    pegawai: PegawaiItem | null;
    presensiHariIni: {
      id: number;
      tanggal: string;
      jamMasuk: string | null;
      jamPulang: string | null;
      statusKehadiran: string;
      keterlambatanMenit: number;
      jarakMeter: number | null;
    } | null;
    totalHadirBulanIni: number;
    jumlahTerlambat: number;
    sisaCuti: number;
    totalAktivitasKinerja: number;
    aktivitasDisetujui: number;
  } | null;
}

export interface NotificationItem {
  id: number;
  kategori: string;
  judul: string;
  pesan: string;
  tautan: string | null;
  isRead: boolean;
  createdAt: string;
}
