import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileWarning,
  RefreshCw,
  UserCheck,
  UserMinus,
  Users,
  UserX,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { DashboardSummary, ModuleKey, OpdItem, SessionUser } from '../types.ts';
import { formatRupiah } from '../utils/exportHelpers.ts';
import { ChartCanvas } from './ChartCanvas.tsx';

interface DashboardModuleProps {
  user: SessionUser;
  opds: OpdItem[];
  onNavigate: (mod: ModuleKey) => void;
}

export function DashboardModule({ user, opds, onNavigate }: DashboardModuleProps) {
  const [selectedOpd, setSelectedOpd] = useState<string>('');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = selectedOpd ? `?opdId=${encodeURIComponent(selectedOpd)}` : '';
      const res = await authFetch(`/api/dashboard/summary${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat ringkasan dashboard');
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, [selectedOpd, user.roleSlug, user.opdId]);

  const dailyChartConfig = useMemo(() => {
    const trend = summary?.charts.dailyTrend ?? [];
    return {
      type: 'bar' as const,
      data: {
        labels: trend.map((t) => t.tanggal),
        datasets: [
          {
            label: 'Hadir Tepat Waktu',
            data: trend.map((t) => t.hadir),
            backgroundColor: '#0F294A',
            borderRadius: 4,
          },
          {
            label: 'Terlambat',
            data: trend.map((t) => t.terlambat),
            backgroundColor: '#D97706',
            borderRadius: 4,
          },
          {
            label: 'Izin / Sakit / Cuti',
            data: trend.map((t) => t.lainnya),
            backgroundColor: '#0284C7',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' as const } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    };
  }, [summary]);

  const opdChartConfig = useMemo(() => {
    const items = summary?.charts.opdBreakdown ?? [];
    return {
      type: 'bar' as const,
      data: {
        labels: items.map((o) => o.singkatan),
        datasets: [
          {
            label: 'Total Pegawai',
            data: items.map((o) => o.totalPegawai),
            backgroundColor: '#CBD5E1',
            borderRadius: 4,
          },
          {
            label: 'Hadir Hari Ini',
            data: items.map((o) => o.hadir),
            backgroundColor: '#059669',
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: 'y' as const,
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' as const } },
        scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    };
  }, [summary]);

  const payrollChartConfig = useMemo(() => {
    const items = summary?.charts.payrollSummary ?? [];
    return {
      type: 'bar' as const,
      data: {
        labels: items.length > 0 ? items.map((p) => p.kode) : ['Belum Ada Periode'],
        datasets: [
          {
            label: 'Bruto (IDR)',
            data: items.length > 0 ? items.map((p) => p.bruto) : [0],
            backgroundColor: '#0284C7',
            borderRadius: 4,
          },
          {
            label: 'Netto Dibayarkan (IDR)',
            data: items.length > 0 ? items.map((p) => p.netto) : [0],
            backgroundColor: '#0F294A',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' as const } },
        scales: { y: { beginAtZero: true } },
      },
    };
  }, [summary]);

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-lg bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-lg bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-lg bg-white border border-red-200 text-red-700 text-sm">
        {error}
      </div>
    );
  }

  const k = summary!.kpis;
  const kpiCards = [
    { label: 'Total OPD Aktif', value: k.totalOpd, icon: Building2, tone: 'text-[#0F294A]' },
    { label: 'Pegawai ASN / PPPK', value: k.totalAsn, icon: Users, tone: 'text-[#0F294A]' },
    { label: 'Pegawai Non-ASN', value: k.totalNonAsn, icon: Users, tone: 'text-slate-700' },
    { label: 'Total Pegawai Aktif', value: k.totalPegawaiAktif, icon: UserCheck, tone: 'text-sky-700' },
    { label: 'Hadir Hari Ini', value: k.hadirHariIni, icon: CheckCircle2, tone: 'text-emerald-700' },
    { label: 'Terlambat Hari Ini', value: k.terlambatHariIni, icon: Clock, tone: 'text-amber-700' },
    { label: 'Izin Hari Ini', value: k.izinHariIni, icon: FileCheck2, tone: 'text-sky-700' },
    { label: 'Sakit Hari Ini', value: k.sakitHariIni, icon: FileWarning, tone: 'text-amber-700' },
    { label: 'Sedang Cuti', value: k.cutiHariIni, icon: CalendarClock, tone: 'text-sky-700' },
    { label: 'Belum Hadir / Alpha', value: k.tidakHadirHariIni, icon: UserX, tone: 'text-red-700' },
    { label: 'Persentase Kehadiran', value: `${k.persentaseKehadiran}%`, icon: UserCheck, tone: 'text-emerald-700' },
    { label: 'Menunggu Persetujuan', value: k.pendingApprovals, icon: UserMinus, tone: 'text-amber-700' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & OPD Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {user.roleScope === 'kabupaten' ? 'Dashboard Pusat Kabupaten Paniai' : `Dashboard OPD · ${user.opdNama || 'Unit Kerja'}`}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pemantauan langsung presensi, disiplin aparatur, kinerja, dan penggajian berbasis database terpadu.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user.roleScope === 'kabupaten' && (
            <select
              value={selectedOpd}
              onChange={(e) => setSelectedOpd(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              <option value="">Seluruh OPD Kabupaten Paniai</option>
              {opds.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.singkatan} — {o.namaOpd}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={loadSummary}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* 12 KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <p className={`text-2xl font-bold mt-1.5 font-mono tabular-nums ${item.tone}`}>
                  {item.value}
                </p>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 text-slate-500 border border-slate-200/70">
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Tren Presensi Harian (7 Hari)</h2>
              <p className="text-xs text-slate-500">Perbandingan tepat waktu, terlambat, dan izin/cuti</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('presensi')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Buka Presensi
            </button>
          </div>
          <ChartCanvas config={dailyChartConfig} heightClass="h-64" />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Distribusi & Kehadiran per OPD</h2>
              <p className="text-xs text-slate-500">Total pegawai aktif dibandingkan kehadiran hari ini</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('master')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Data OPD
            </button>
          </div>
          <ChartCanvas config={opdChartConfig} heightClass="h-64" />
        </div>
      </div>

      {/* Payroll Trend & OPD Monitoring Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Tren Penggajian OPD</h2>
              <p className="text-xs text-slate-500">Total Bruto vs Netto periode berjalan</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('payroll')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Payroll
            </button>
          </div>
          <ChartCanvas config={payrollChartConfig} heightClass="h-56" />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monitoring Kehadiran OPD Hari Ini</h2>
              <p className="text-xs text-slate-500">Rekapitulasi langsung seluruh unit organisasi perangkat daerah</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Export Laporan
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">OPD</th>
                  <th className="py-2.5 px-3 text-right">Pegawai</th>
                  <th className="py-2.5 px-3 text-right">Hadir</th>
                  <th className="py-2.5 px-3 text-right">Terlambat</th>
                  <th className="py-2.5 pl-3 text-right">Capaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary?.charts.opdBreakdown.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4">
                      <span className="font-semibold text-slate-900">{row.singkatan}</span>
                      <span className="text-xs text-slate-500 ml-2 hidden sm:inline">{row.namaOpd}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{row.totalPegawai}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{row.hadir}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">{row.terlambat}</td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-[#0F294A]">
                      {row.persentase}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Audit & Payroll Snapshot */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Aktivitas Sistem Terbaru</h2>
            <p className="text-xs text-slate-500">Jejak audit operasional real-time</p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {summary?.charts.kinerjaTotalLaporan ?? 0} Laporan Kinerja · {summary?.charts.aktivitasTotal ?? 0} Aktivitas
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {summary?.recentAudit.map((log) => (
            <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
              <div className="text-slate-700">
                <span className="font-semibold text-slate-900">{log.aksi}</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <span>{log.detail}</span>
              </div>
              <div className="text-slate-500 font-mono tabular-nums shrink-0">
                {log.roleName} · {new Date(log.createdAt).toLocaleString('id-ID')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Payroll Summary Line */}
      {summary && summary.charts.payrollSummary.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <span>
            Periode Payroll Terbaru:{' '}
            <strong className="text-slate-900">{summary.charts.payrollSummary[0].kode}</strong>
          </span>
          <span className="font-mono tabular-nums">
            Total Netto: <strong className="text-emerald-700">{formatRupiah(summary.charts.payrollSummary[0].netto)}</strong>
          </span>
        </div>
      )}
    </div>
  );
}
