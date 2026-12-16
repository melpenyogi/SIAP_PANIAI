import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Award,
  Bell,
  CalendarDays,
  CalendarOff,
  ChevronRight,
  DatabaseBackup,
  FileBarChart,
  Fingerprint,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserCircle,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  auth,
  authFetch,
  getLocalSessionToken,
  logOutAll,
} from './lib/firebase.ts';
import type { ModuleKey, NotificationItem, OpdItem, RoleItem, SessionUser } from './types.ts';
import { RolePortalView, type PortalRoleOption } from './components/RolePortalView.tsx';
import { LoginView } from './components/LoginView.tsx';
import { DashboardModule } from './components/DashboardModule.tsx';
import { PegawaiPortalModule } from './components/PegawaiPortalModule.tsx';
import { MasterDataModule } from './components/MasterDataModule.tsx';
import { PresensiJadwalModule } from './components/PresensiJadwalModule.tsx';
import { IzinCutiModule } from './components/IzinCutiModule.tsx';
import { KinerjaModule } from './components/KinerjaModule.tsx';
import { PayrollModule } from './components/PayrollModule.tsx';
import { BackupLaporanSistemModule } from './components/BackupLaporanSistemModule.tsx';
import { PengaturanPenggunaModule } from './components/PengaturanPenggunaModule.tsx';

interface NavItem {
  key: ModuleKey;
  label: string;
  section: string;
  icon: typeof LayoutDashboard;
  rolesAllowed?: (user: SessionUser) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard Utama',
    section: 'Dashboard',
    icon: LayoutDashboard,
    rolesAllowed: (u) => u.roleScope !== 'self',
  },
  {
    key: 'pegawai_portal',
    label: 'Portal Pegawai',
    section: 'Dashboard',
    icon: UserCircle,
    rolesAllowed: (u) => Boolean(u.pegawaiId) || u.roleScope === 'self',
  },
  {
    key: 'master',
    label: 'Master Data',
    section: 'Kepegawaian',
    icon: Users,
    rolesAllowed: (u) => u.roleScope !== 'self',
  },
  {
    key: 'presensi',
    label: 'Manajemen Presensi',
    section: 'Kehadiran',
    icon: Fingerprint,
  },
  {
    key: 'jadwal',
    label: 'Jadwal & Kalender',
    section: 'Kehadiran',
    icon: CalendarDays,
  },
  {
    key: 'izin_cuti',
    label: 'Izin, Sakit & Cuti',
    section: 'Layanan',
    icon: CalendarOff,
  },
  {
    key: 'kinerja',
    label: 'Kinerja & SKP ASN',
    section: 'Layanan',
    icon: Award,
  },
  {
    key: 'payroll',
    label: 'Payroll & Slip Gaji',
    section: 'Keuangan',
    icon: Wallet,
  },
  {
    key: 'backup',
    label: 'Backup & Restore',
    section: 'Administrasi',
    icon: DatabaseBackup,
    rolesAllowed: (u) => u.roleSlug === 'super_admin' || u.permissions.includes('backup.manage'),
  },
  {
    key: 'laporan',
    label: 'Laporan & Analitik',
    section: 'Administrasi',
    icon: FileBarChart,
    rolesAllowed: (u) => u.roleScope !== 'self',
  },
  {
    key: 'sistem',
    label: 'Sistem & Audit Log',
    section: 'Administrasi',
    icon: Settings,
    rolesAllowed: (u) => u.roleScope !== 'self',
  },
  {
    key: 'pengaturan_pengguna',
    label: 'Pengaturan Pengguna',
    section: 'Administrasi',
    icon: UserCog,
    rolesAllowed: (u) => u.roleSlug === 'super_admin',
  },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [selectedPortalRole, setSelectedPortalRole] = useState<PortalRoleOption | null>(null);
  const [opds, setOpds] = useState<OpdItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadSession = async () => {
    try {
      const res = await authFetch('/api/auth/me');
      if (!res.ok) {
        setSessionUser(null);
        return;
      }
      const data = await res.json();
      setSessionUser(data.user);
      setOpds(data.opds || []);
      setRoles(data.roles || []);
      if (data.user.roleScope === 'self') {
        setActiveModule('pegawai_portal');
      }

      const notifRes = await authFetch('/api/dashboard/notifications');
      if (notifRes.ok) {
        const nd = await notifRes.json();
        setNotifications(nd.notifications || []);
      }
    } catch {
      setSessionUser(null);
    } finally {
      setAuthChecked(true);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser || getLocalSessionToken()) {
        loadSession();
      } else {
        setSessionUser(null);
        setAuthChecked(true);
      }
    });
    return () => unsub();
  }, []);

  const handleLogout = async () => {
    await logOutAll();
    setSessionUser(null);
    setSelectedPortalRole(null);
    setActiveModule('dashboard');
  };

  const handleMarkAllRead = async () => {
    await authFetch('/api/dashboard/notifications/mark-all-read', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Memuat sistem SIAP-Paniai...
      </div>
    );
  }

  if (!sessionUser) {
    if (!selectedPortalRole) {
      return <RolePortalView onSelectRole={setSelectedPortalRole} />;
    }
    return (
      <LoginView
        selectedRole={selectedPortalRole}
        onBackToRoles={() => setSelectedPortalRole(null)}
        onAuthenticated={loadSession}
      />
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.rolesAllowed || item.rolesAllowed(sessionUser));
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeNavLabel = visibleNav.find((n) => n.key === activeModule)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#0F294A] text-white transition-all duration-200 shrink-0 no-print ${
          sidebarOpen ? 'w-64' : 'w-20'
        }`}
      >
        <div className="h-16 px-4 flex items-center gap-3 border-b border-white/10">
          <div className="w-10 h-10 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center">
            <img
              src="/assets/aistudio/Lambang_Kabupaten_Paniai-fotor-bg-remover-20250513124026_a72f739f.png"
              alt="Logo Kab. Paniai"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          {sidebarOpen && (
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight truncate">SIAP-Paniai</p>
              <p className="text-[11px] text-sky-200 truncate">Sistem Informasi Absen Pegawai</p>
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveModule(item.key)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {sidebarOpen && <span>Keluar Sesi</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#0F294A] text-white flex flex-col h-full">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/Lambang_Kabupaten_Paniai-fotor-bg-remover-20250513124026_a72f739f.png"
                  alt="Logo Kab. Paniai"
                  className="w-9 h-9 rounded bg-white p-0.5 object-contain"
                />
                <span className="font-bold text-sm">SIAP-Paniai</span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      activeModule === item.key ? 'bg-sky-600 text-white' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar Sesi</span>
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle Sidebar"
              className="hidden lg:inline-flex p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open Mobile Menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 truncate">
              <span className="font-medium text-slate-700 hidden sm:inline">Kabupaten Paniai</span>
              <ChevronRight className="w-4 h-4 hidden sm:inline shrink-0" />
              <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifikasi"
                className="relative p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.2 bg-sky-600 text-white text-[10px] font-mono rounded-full">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-lg shadow-lg z-40 p-3 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-slate-900">Notifikasi Sistem</span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      Tandai semua dibaca
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">Tidak ada notifikasi.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (n.tautan) setActiveModule(n.tautan as ModuleKey);
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left py-2 px-1.5 rounded hover:bg-slate-50 cursor-pointer ${
                            n.isRead ? 'opacity-70' : ''
                          }`}
                        >
                          <p className="text-xs font-semibold text-slate-900">{n.judul}</p>
                          <p className="text-[11px] text-slate-600 mt-0.5">{n.pesan}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Account Identity */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-semibold text-slate-900 truncate max-w-[160px]">
                  {sessionUser.namaTampilan}
                </p>
                <p className="text-[11px] text-slate-500 truncate max-w-[160px]">
                  {sessionUser.roleName}
                </p>
              </div>
              <img
                src="/src/assets/images/avatar_bupati_admin_1797327965791.jpg"
                alt={sessionUser.namaTampilan}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover border border-slate-200"
              />
            </div>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeModule === 'dashboard' && (
            <DashboardModule user={sessionUser} opds={opds} onNavigate={setActiveModule} />
          )}
          {activeModule === 'pegawai_portal' && (
            <PegawaiPortalModule user={sessionUser} onNavigate={setActiveModule} />
          )}
          {activeModule === 'master' && (
            <MasterDataModule
              user={sessionUser}
              opds={opds}
              roles={roles}
              onRefreshGlobal={loadSession}
            />
          )}
          {(activeModule === 'presensi' || activeModule === 'jadwal') && (
            <PresensiJadwalModule
              user={sessionUser}
              opds={opds}
              initialSubView={activeModule === 'jadwal' ? 'jadwal' : 'presensi'}
            />
          )}
          {activeModule === 'izin_cuti' && <IzinCutiModule user={sessionUser} />}
          {activeModule === 'kinerja' && <KinerjaModule user={sessionUser} />}
          {activeModule === 'payroll' && <PayrollModule user={sessionUser} opds={opds} />}
          {(activeModule === 'backup' || activeModule === 'laporan' || activeModule === 'sistem') && (
            <BackupLaporanSistemModule
              mode={activeModule}
              user={sessionUser}
              opds={opds}
              roles={roles}
            />
          )}
          {activeModule === 'pengaturan_pengguna' && (
            <PengaturanPenggunaModule user={sessionUser} opds={opds} roles={roles} />
          )}
        </main>

        <footer className="px-6 py-4 border-t border-slate-200 bg-white text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 no-print">
          <span>SIAP-Paniai · Sistem Informasi Absen Pegawai Pemerintah Kabupaten Paniai, Provinsi Papua Tengah</span>
          <span>Sistem Terintegrasi Multi-OPD</span>
        </footer>
      </div>
    </div>
  );
}
