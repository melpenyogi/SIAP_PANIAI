import {
  Award,
  BadgeCheck,
  Building2,
  FileSignature,
  Fingerprint,
  FolderKanban,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';

export interface PortalRoleOption {
  slug: string;
  name: string;
  subtitle: string;
  icon: typeof ShieldCheck;
  iconBg: string;
  iconColor: string;
}

export const PORTAL_ROLES: PortalRoleOption[] = [
  {
    slug: 'super_admin',
    name: 'Super Administrator Kabupaten',
    subtitle: 'Kendali penuh lintas OPD & sistem',
    icon: ShieldCheck,
    iconBg: 'bg-sky-50',
    iconColor: 'text-[#0F294A]',
  },
  {
    slug: 'admin_bkpsdm',
    name: 'Administrator BKPSDM',
    subtitle: 'Kepegawaian & disiplin ASN kabupaten',
    icon: UserCog,
    iconBg: 'bg-blue-50',
    iconColor: 'text-blue-700',
  },
  {
    slug: 'admin_opd',
    name: 'Administrator OPD',
    subtitle: 'Pengelola operasional instansi OPD',
    icon: Building2,
    iconBg: 'bg-indigo-50',
    iconColor: 'text-indigo-700',
  },
  {
    slug: 'kepala_opd',
    name: 'Kepala OPD',
    subtitle: 'Persetujuan pejabat & evaluasi OPD',
    icon: Award,
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-700',
  },
  {
    slug: 'sekretaris_opd',
    name: 'Sekretaris OPD',
    subtitle: 'Verifikasi administrasi & laporan OPD',
    icon: FileSignature,
    iconBg: 'bg-teal-50',
    iconColor: 'text-teal-700',
  },
  {
    slug: 'bendahara_opd',
    name: 'Bendahara OPD',
    subtitle: 'Penggajian, TPP & slip gaji OPD',
    icon: Wallet,
    iconBg: 'bg-emerald-50',
    iconColor: 'text-emerald-700',
  },
  {
    slug: 'operator_presensi',
    name: 'Operator Presensi',
    subtitle: 'Kehadiran harian, koreksi & mesin',
    icon: Fingerprint,
    iconBg: 'bg-cyan-50',
    iconColor: 'text-cyan-700',
  },
  {
    slug: 'admin_kepegawaian',
    name: 'Admin Kepegawaian',
    subtitle: 'Master pegawai, SK & arsip digital',
    icon: FolderKanban,
    iconBg: 'bg-slate-100',
    iconColor: 'text-slate-700',
  },
  {
    slug: 'atasan_langsung',
    name: 'Atasan Langsung',
    subtitle: 'Verifikasi izin, cuti & kinerja staf',
    icon: UserCheck,
    iconBg: 'bg-sky-50',
    iconColor: 'text-sky-700',
  },
  {
    slug: 'pegawai_asn',
    name: 'Pegawai ASN',
    subtitle: 'Presensi, cuti, SKP & slip gaji PNS/PPPK',
    icon: BadgeCheck,
    iconBg: 'bg-emerald-50',
    iconColor: 'text-emerald-700',
  },
  {
    slug: 'pegawai_non_asn',
    name: 'Pegawai Non-ASN',
    subtitle: 'Presensi, izin & laporan harian kontrak',
    icon: Users,
    iconBg: 'bg-blue-50',
    iconColor: 'text-blue-700',
  },
];

interface RolePortalViewProps {
  onSelectRole: (role: PortalRoleOption) => void;
}

const LOGO_PANIAI =
  '/assets/aistudio/Lambang_Kabupaten_Paniai-fotor-bg-remover-20250513124026_a72f739f.png';

export function RolePortalView({ onSelectRole }: RolePortalViewProps) {
  return (
    <div className="min-h-screen bg-[#1E7AE8] flex flex-col items-center justify-center px-4 py-8 sm:p-8 relative overflow-hidden">
      {/* Subtle geometric background sheen */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 15% 20%, rgba(255,255,255,0.35), transparent 45%), radial-gradient(circle at 85% 80%, rgba(15,41,74,0.4), transparent 50%)',
        }}
      />

      <main className="relative z-10 w-full max-w-4xl bg-white rounded-xl shadow-2xl px-6 py-8 sm:px-12 sm:py-10 overflow-hidden">
        {/* Decorative top-left concentric arcs matching reference aesthetic */}
        <svg
          className="pointer-events-none absolute -top-12 -left-12 w-48 h-48 text-emerald-500/10"
          viewBox="0 0 200 200"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="40" cy="40" r="60" stroke="currentColor" strokeWidth="14" />
          <circle cx="40" cy="40" r="95" stroke="currentColor" strokeWidth="14" />
          <circle cx="40" cy="40" r="130" stroke="currentColor" strokeWidth="14" />
        </svg>

        {/* Top-center Official Logo & App Title */}
        <div className="relative flex flex-col items-center text-center mb-8">
          <div className="flex items-center justify-center gap-3">
            <img
              src={LOGO_PANIAI}
              alt="Lambang Kabupaten Paniai"
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain shrink-0"
            />
            <div className="text-left">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#0F294A]">
                SIAP-Paniai
              </h1>
              <p className="text-xs font-medium text-slate-600">
                Sistem Informasi Absen Pegawai
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3">
            Pilih akun atau peran pengguna untuk melanjutkan ke halaman masuk Pemerintah Kabupaten Paniai
          </p>
        </div>

        {/* 2-Column Role Cards Grid */}
        <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-4">
          {PORTAL_ROLES.map((role) => {
            const Icon = role.icon;
            return (
              <button
                key={role.slug}
                type="button"
                onClick={() => onSelectRole(role)}
                className="group flex items-center gap-4 p-4 sm:px-5 sm:py-4 rounded-xl bg-white border border-slate-100 shadow-[0_4px_18px_rgba(15,41,74,0.06)] hover:shadow-[0_8px_24px_rgba(30,122,232,0.16)] hover:border-sky-300 transition-all text-left cursor-pointer"
              >
                <div
                  className={`w-12 h-12 rounded-xl ${role.iconBg} flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105`}
                >
                  <Icon className={`w-6 h-6 ${role.iconColor}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-semibold text-slate-800 group-hover:text-[#0F294A] truncate">
                    {role.name}
                  </p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">{role.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </main>

      <footer className="relative z-10 mt-6 text-center text-xs text-white/90">
        2026 © Pemerintah Kabupaten Paniai · Provinsi Papua Tengah · SIAP-Paniai
      </footer>
    </div>
  );
}
