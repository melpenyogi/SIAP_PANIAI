import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  FileSpreadsheet,
  LogIn,
  LogOut,
  MapPin,
  Receipt,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { DashboardSummary, ModuleKey, SessionUser } from '../types.ts';

interface PegawaiPortalModuleProps {
  user: SessionUser;
  onNavigate: (mod: ModuleKey) => void;
}

export function PegawaiPortalModule({ user, onNavigate }: PegawaiPortalModuleProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/dashboard/summary');
      const data = await res.json();
      if (res.ok) setSummary(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user.roleSlug, user.pegawaiId]);

  const handleQuickAttendance = async (type: 'checkin' | 'checkout') => {
    setActionBusy(true);
    setFeedback(null);
    try {
      let coords: { latitude?: number; longitude?: number } = {};
      if ('geolocation' in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3500 }),
          );
          coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        } catch {
          // Fallback to server-side office geofence check when browser denies GPS in iframe
        }
      }

      const res = await authFetch(`/api/presensi/${type}`, {
        method: 'POST',
        body: JSON.stringify({
          ...coords,
          gunakanLokasiKantor: !coords.latitude,
          deviceInfo: navigator.userAgent.slice(0, 60),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memproses presensi');
      setFeedback({
        type: 'ok',
        msg:
          type === 'checkin'
            ? `Presensi masuk berhasil tercatat pukul ${data.presensi.jamMasuk} WIT (${data.presensi.statusKehadiran}).`
            : `Presensi pulang berhasil tercatat pukul ${data.presensi.jamPulang} WIT.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Gagal mencatat presensi',
      });
    } finally {
      setActionBusy(false);
    }
  };

  if (loading && !summary) {
    return <div className="h-64 rounded-lg bg-white border border-slate-200 animate-pulse" />;
  }

  const self = summary?.selfSummary;
  const peg = self?.pegawai;
  const todayPres = self?.presensiHariIni;

  return (
    <div className="space-y-6">
      {/* Profile Banner Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={peg?.fotoUrl || '/src/assets/images/avatar_asn_male_1797327966813.jpg'}
            alt={peg?.namaLengkap || user.namaTampilan}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
          />
          <div>
            <p className="text-xs font-medium text-sky-700">
              {peg?.statusKepegawaian || 'ASN'} · {user.opdNama || 'Pemerintah Kabupaten Paniai'}
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5">
              {peg?.namaLengkap || user.namaTampilan}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1">
              <span className="font-mono tabular-nums">NIP: {peg?.nip || user.username}</span>
              <span aria-hidden="true">·</span>
              <span>{user.roleName}</span>
              <span aria-hidden="true">·</span>
              <span>{peg?.statusAktif !== false ? 'Status Aktif' : 'Non-Aktif'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => handleQuickAttendance('checkin')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            <span>Presensi Masuk</span>
          </button>
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => handleQuickAttendance('checkout')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Presensi Pulang</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2.5 p-4 rounded-lg border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Employee KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Status Presensi Hari Ini</p>
          <p className="text-lg font-bold text-[#0F294A] mt-1">
            {todayPres ? todayPres.statusKehadiran : 'Belum Presensi'}
          </p>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            <span>Jarak {todayPres?.jarakMeter ?? 0} m dari kantor</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Jam Masuk & Pulang</p>
          <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
            {todayPres?.jamMasuk || '--:--'} / {todayPres?.jamPulang || '--:--'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Waktu Server WIT</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Kehadiran Bulan Ini</p>
          <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {self?.totalHadirBulanIni ?? 0} Hari
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Terlambat: {self?.jumlahTerlambat ?? 0} kali
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Sisa Cuti & Kinerja</p>
          <p className="text-lg font-bold font-mono tabular-nums text-sky-700 mt-1">
            {self?.sisaCuti ?? 12} Hari Cuti
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {self?.aktivitasDisetujui ?? 0}/{self?.totalAktivitasKinerja ?? 0} Aktivitas Disetujui
          </p>
        </div>
      </div>

      {/* Quick Employee Action Tiles */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Layanan Mandiri Pegawai</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Ajukan Izin / Sakit', mod: 'izin_cuti' as ModuleKey, icon: Clock },
            { label: 'Ajukan Cuti Tahunan', mod: 'izin_cuti' as ModuleKey, icon: CalendarCheck },
            { label: 'Input Kinerja Harian', mod: 'kinerja' as ModuleKey, icon: ClipboardList },
            { label: 'Riwayat Presensi', mod: 'presensi' as ModuleKey, icon: FileSpreadsheet },
            { label: 'Unduh Slip Gaji', mod: 'payroll' as ModuleKey, icon: Receipt },
            { label: 'Jadwal Kerja OPD', mod: 'jadwal' as ModuleKey, icon: CalendarCheck },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                onClick={() => onNavigate(btn.mod)}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-left transition-colors cursor-pointer"
              >
                <Icon className="w-5 h-5 text-[#0F294A] mb-2" />
                <p className="text-xs font-semibold text-slate-800">{btn.label}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
