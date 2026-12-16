import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { setLocalSessionToken, setPreviewContext, signInWithGoogle } from '../lib/firebase.ts';
import type { PortalRoleOption } from './RolePortalView.tsx';

interface LoginViewProps {
  selectedRole: PortalRoleOption;
  onBackToRoles: () => void;
  onAuthenticated: () => void;
}

const LOGO_PANIAI =
  '/assets/aistudio/Lambang_Kabupaten_Paniai-fotor-bg-remover-20250513124026_a72f739f.png';

const HERO_SLIDES = [
  {
    src: '/assets/aistudio/469366709_560553186598249_2813429073384785879_n_45475e02.jpg',
    alt: 'Kantor Bupati Kabupaten Paniai tampak depan dengan bendera Merah Putih',
  },
  {
    src: '/assets/aistudio/Paniai_6d969e3e.jpg',
    alt: 'Pemandangan udara kompleks perkantoran Bupati Paniai di Madi, Papua Tengah',
  },
  {
    src: '/assets/aistudio/IMG-20231102-WA0106_469983f3.jpg',
    alt: 'Kegiatan resmi pemerintahan di halaman Kantor Bupati Paniai',
  },
  {
    src: '/assets/aistudio/12-7-22-Pilkakam-Paniai_650dc43e.jpeg',
    alt: 'Kompleks pemerintahan Kabupaten Paniai dengan latar perbukitan hijau',
  },
  {
    src: '/assets/aistudio/1528077877.Suasana_aksi_demo_memprotes_pelantikan_Penjabat_Bupati_Paniai_Musa_Isir_di_halaman_kantor_pemerintahan_setempat__baru-baru_ini_9e6aa43c.jpg',
    alt: 'Pelataran gedung utama Kantor Bupati Paniai, Provinsi Papua Tengah',
  },
];

export function LoginView({ selectedRole, onBackToRoles, onAuthenticated }: LoginViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // First-run Super Admin password claim state
  const [adminClaimed, setAdminClaimed] = useState<boolean>(true);
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimPassword, setClaimPassword] = useState('');

  // Forgot password modal state
  const [showForgot, setShowForgot] = useState(false);
  const [forgotId, setForgotId] = useState('');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.adminClaimed === 'boolean') {
          setAdminClaimed(data.adminClaimed);
        }
      })
      .catch(() => {});
  }, []);

  const applySelectedPortalContext = () => {
    setPreviewContext(selectedRole.slug === 'super_admin' ? null : selectedRole.slug, null);
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      setLocalSessionToken(null);
      applySelectedPortalContext();
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleCredentialLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password, rememberMe }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login gagal.');
        return;
      }
      setLocalSessionToken(data.token);
      applySelectedPortalContext();
      onAuthenticated();
    } catch {
      setError('Tidak dapat terhubung ke server otentikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/claim-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: claimPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal mengaktifkan kata sandi admin.');
        return;
      }
      setLocalSessionToken(data.token);
      applySelectedPortalContext();
      onAuthenticated();
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: forgotId }),
    });
    const data = await res.json();
    if (res.ok) {
      setNotice(data.message);
      setShowForgot(false);
      setForgotId('');
    } else {
      setError(data.error || 'Gagal mengajukan reset password.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
      {/* Left Civic Visual Column with 5-Photo Slideshow */}
      <div className="relative lg:w-7/12 bg-[#0F294A] text-white flex flex-col justify-between overflow-hidden min-h-[360px] lg:min-h-screen">
        {HERO_SLIDES.map((slide, idx) => (
          <img
            key={slide.src}
            src={slide.src}
            alt={slide.alt}
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-out ${
              idx === slideIndex ? 'opacity-55' : 'opacity-0 pointer-events-none'
            }`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/95 via-[#0F294A]/70 to-[#0B1F3A]/75" />

        <div className="relative z-10 p-8 lg:p-12 flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-white/95 p-1.5 shadow-sm shrink-0 flex items-center justify-center">
            <img
              src={LOGO_PANIAI}
              alt="Lambang Pemerintah Kabupaten Paniai"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-medium tracking-wide text-sky-200">
              PEMERINTAH KABUPATEN PANIAI · PROVINSI PAPUA TENGAH
            </p>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-white">
              SIAP-Paniai
            </h1>
            <p className="text-xs text-slate-200">Sistem Informasi Absen Pegawai</p>
          </div>
        </div>

        <div className="relative z-10 px-8 lg:px-12 pb-10 lg:pb-14 max-w-2xl">
          <h2 className="text-2xl lg:text-3xl font-semibold leading-tight text-white mb-4 [text-wrap:balance]">
            SIAP-Paniai Sistem Informasi Absen Pegawai, Payroll, Kinerja Pegawai &amp; Backup Terpadu Kabupaten Paniai
          </h2>
          <p className="text-sm lg:text-base text-slate-100 leading-relaxed mb-6">
            Platform digital terpusat seluruh Organisasi Perangkat Daerah (OPD) Kabupaten Paniai
            untuk pengelolaan kehadiran berbasis GPS, persetujuan berjenjang, penilaian kinerja SKP,
            penggajian terintegrasi, dan pencadangan data 3-2-1 terenkripsi.
          </p>

          {/* Slideshow Controls */}
          <div className="flex items-center gap-2 mb-6" aria-label="Navigasi foto kantor">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.src}
                type="button"
                onClick={() => setSlideIndex(idx)}
                aria-label={`Tampilkan foto ${idx + 1}`}
                className={`h-1.5 rounded-full transition-opacity cursor-pointer ${
                  idx === slideIndex ? 'w-8 bg-white opacity-100' : 'w-4 bg-white opacity-40 hover:opacity-75'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-white/20 pt-6">
            <div>
              <p className="text-xs text-sky-200">Arsitektur</p>
              <p className="text-sm font-semibold text-white mt-0.5">Multi-OPD Terpadu</p>
            </div>
            <div>
              <p className="text-xs text-sky-200">Hak Akses</p>
              <p className="text-sm font-semibold text-white mt-0.5 tabular-nums">11 Level Role</p>
            </div>
            <div>
              <p className="text-xs text-sky-200">Keamanan</p>
              <p className="text-sm font-semibold text-white mt-0.5">RBAC & Audit Log</p>
            </div>
            <div>
              <p className="text-xs text-sky-200">Pencadangan</p>
              <p className="text-sm font-semibold text-white mt-0.5">Strategi 3-2-1</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="lg:w-5/12 flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-3">
            <button
              type="button"
              onClick={onBackToRoles}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Pilihan Role Pengguna</span>
            </button>
            <div>
              <p className="text-xs font-semibold text-emerald-700">
                Portal Autentikasi · {selectedRole.name}
              </p>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">Masuk ke SIAP-Paniai</h2>
              <p className="text-sm text-slate-600 mt-1">
                Masuk dengan akun Google instansi atau kredensial NIP / Email untuk mengakses ruang kerja{' '}
                <strong className="text-slate-800">{selectedRole.name}</strong>.
              </p>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {/* Google OAuth Sign-In */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className="w-5 h-5 text-[#0F294A]" />
            <span>Masuk dengan Akun Google Resmi</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-xs text-slate-400">atau masuk dengan NIP / Email</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {!showClaimForm ? (
            <form onSubmit={handleCredentialLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username, Email, atau NIP
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="contoh: superadmin.paniai atau NIP"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-10 pr-11 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F294A] focus:ring-sky-600"
                  />
                  <span>Ingat sesi saya</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgot(true)}
                  className="text-sky-700 hover:text-sky-900 font-medium cursor-pointer"
                >
                  Lupa password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Memverifikasi...' : 'Login ke Sistem'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleClaimAdmin} className="space-y-4 p-4 rounded-lg border border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <KeyRound className="w-4 h-4 text-emerald-700" />
                <span>Aktivasi Password Awal Super Admin</span>
              </div>
              <p className="text-xs text-slate-600">
                Tetapkan kata sandi lokal untuk akun Super Administrator Kabupaten (<span className="font-mono">melpenyogi2019@gmail.com</span>). Langkah ini hanya tersedia satu kali.
              </p>
              <input
                type="password"
                required
                minLength={8}
                value={claimPassword}
                onChange={(e) => setClaimPassword(e.target.value)}
                placeholder="Buat kata sandi minimal 8 karakter"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Aktifkan & Masuk
                </button>
                <button
                  type="button"
                  onClick={() => setShowClaimForm(false)}
                  className="py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          {!adminClaimed && !showClaimForm && (
            <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
              <p className="text-xs text-sky-900">
                Belum pernah mengatur password lokal Super Admin?
              </p>
              <button
                type="button"
                onClick={() => setShowClaimForm(true)}
                className="text-xs font-semibold text-sky-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Aktivasi Awal
              </button>
            </div>
          )}

          {showForgot && (
            <form onSubmit={handleForgotSubmit} className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
              <p className="text-xs font-semibold text-slate-800">Pengajuan Reset Password</p>
              <input
                type="text"
                required
                value={forgotId}
                onChange={(e) => setForgotId(e.target.value)}
                placeholder="Masukkan Email atau NIP Anda"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer"
                >
                  Kirim Permintaan
                </button>
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <span>© {new Date().getFullYear()} Pemerintah Kabupaten Paniai</span>
            <span>Provinsi Papua Tengah · Hak Cipta Dilindungi</span>
          </div>
        </div>
      </div>
    </div>
  );
}
