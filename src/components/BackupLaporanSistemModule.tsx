import { useEffect, useState, type FormEvent } from 'react';
import {
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  Printer,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { OpdItem, RoleItem, SessionUser } from '../types.ts';
import { exportTableToPdf, exportToCsv, exportToExcel, formatRupiah } from '../utils/exportHelpers.ts';

interface BackupLaporanSistemModuleProps {
  mode: 'backup' | 'laporan' | 'sistem';
  user: SessionUser;
  opds: OpdItem[];
  roles: RoleItem[];
}

export function BackupLaporanSistemModule({ mode, user, opds, roles }: BackupLaporanSistemModuleProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Backup State
  const [backups, setBackups] = useState<Array<{
    id: number;
    opdNama: string;
    namaBackup: string;
    cakupan: string;
    metode: string;
    lokasiPenyimpanan: string;
    ukuranBytes: number;
    checksumSha256: string;
    status: string;
    terenkripsi: boolean;
    retensiHari: number;
    dibuatOleh: string;
    createdAt: string;
  }>>([]);
  const [backupLogs, setBackupLogs] = useState<Array<{
    id: number;
    aksi: string;
    status: string;
    detail: string;
    dilakukanOleh: string;
    createdAt: string;
  }>>([]);
  const [cakupan, setCakupan] = useState('Seluruh Sistem');
  const [lokasi, setLokasi] = useState('Server Utama + Eksternal (3-2-1)');
  const [restoreTargetId, setRestoreTargetId] = useState<number | null>(null);
  const [restorePhrase, setRestorePhrase] = useState('');

  // Laporan State
  const [lapJenis, setLapJenis] = useState<'presensi' | 'pegawai' | 'kinerja' | 'payroll'>('presensi');
  const [lapOpd, setLapOpd] = useState('');
  const [lapBulan, setLapBulan] = useState('');
  const [lapRows, setLapRows] = useState<Array<Record<string, unknown>>>([]);

  // Sistem & Audit State
  const [pengaturan, setPengaturan] = useState<Array<{
    id: number;
    kunci: string;
    nilai: string;
    kategori: string;
    deskripsi: string | null;
  }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{
    id: number;
    userEmail: string;
    roleName: string;
    aksi: string;
    modul: string;
    detail: string;
    ipAddress: string | null;
    createdAt: string;
  }>>([]);
  const [sysTab, setSysTab] = useState<'pengaturan' | 'rbac' | 'audit'>('pengaturan');

  const loadBackup = async () => {
    const res = await authFetch('/api/backup');
    if (res.ok) {
      const data = await res.json();
      setBackups(data.backups || []);
      setBackupLogs(data.logs || []);
    }
  };

  const loadLaporan = async () => {
    setError(null);
    if (lapJenis === 'presensi') {
      const qs = new URLSearchParams();
      if (lapOpd) qs.set('opdId', lapOpd);
      if (lapBulan) qs.set('bulan', lapBulan);
      const res = await authFetch(`/api/presensi?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setLapRows(
          (d.presensi || []).map((r: Record<string, unknown>) => ({
            Tanggal: r.tanggal,
            NIP: r.pegawaiNip,
            Nama: r.pegawaiNama,
            OPD: r.opdSingkatan,
            Masuk: r.jamMasuk || '-',
            Pulang: r.jamPulang || '-',
            Status: r.statusKehadiran,
          })),
        );
      }
    } else if (lapJenis === 'pegawai') {
      const qs = lapOpd ? `?opdId=${lapOpd}` : '';
      const res = await authFetch(`/api/master/pegawai${qs}`);
      if (res.ok) {
        const d = await res.json();
        setLapRows(
          (d.pegawai || []).map((p: Record<string, unknown>) => ({
            NIP: p.nip,
            Nama: p.namaLengkap,
            OPD: p.opdSingkatan,
            Jabatan: p.jabatanNama,
            Golongan: p.golonganKode,
            Status: p.statusKepegawaian,
          })),
        );
      }
    } else if (lapJenis === 'kinerja') {
      const qs = lapOpd ? `?opdId=${lapOpd}` : '';
      const res = await authFetch(`/api/kinerja${qs}`);
      if (res.ok) {
        const d = await res.json();
        setLapRows(
          (d.laporan || []).map((l: Record<string, unknown>) => ({
            Periode: l.periode,
            Pegawai: l.pegawaiNama,
            OPD: l.opdSingkatan,
            Aktivitas: l.totalAktivitas,
            Capaian: `${l.capaianPersen}%`,
            Status: l.status,
          })),
        );
      }
    } else if (lapJenis === 'payroll') {
      const res = await authFetch('/api/payroll');
      if (res.ok) {
        const d = await res.json();
        setLapRows(
          (d.payrolls || []).map((p: Record<string, unknown>) => ({
            Kode: p.kodePayroll,
            OPD: p.opdSingkatan,
            Periode: `${p.periodeBulan}/${p.periodeTahun}`,
            Pegawai: p.totalPegawai,
            Bruto: formatRupiah(p.totalBruto as string),
            Netto: formatRupiah(p.totalNetto as string),
            Status: p.status,
          })),
        );
      }
    }
  };

  const loadSistem = async () => {
    const [pRes, aRes] = await Promise.all([
      authFetch('/api/sistem/pengaturan'),
      authFetch('/api/sistem/audit-logs'),
    ]);
    if (pRes.ok) setPengaturan((await pRes.json()).pengaturan || []);
    if (aRes.ok) setAuditLogs((await aRes.json()).logs || []);
  };

  useEffect(() => {
    setNotice(null);
    setError(null);
    if (mode === 'backup') loadBackup();
    if (mode === 'laporan') loadLaporan();
    if (mode === 'sistem') loadSistem();
  }, [mode, lapJenis, lapOpd, lapBulan, user.roleSlug]);

  const handleCreateBackup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/backup/create', {
      method: 'POST',
      body: JSON.stringify({ cakupan, lokasiPenyimpanan: lokasi, metode: 'Manual', retensiHari: 90 }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(`Backup terenkripsi ${data.backup.namaBackup} berhasil dibuat dan diverifikasi SHA-256.`);
    loadBackup();
  };

  const handleVerifyBackup = async (id: number) => {
    const res = await authFetch(`/api/backup/${id}/verify`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setNotice(`Verifikasi integritas SHA-256: ${data.valid ? 'VALID' : 'GAGAL'} (${data.checksum.slice(0, 16)}...)`);
      loadBackup();
    }
  };

  const handleDownloadBackup = async (id: number, nama: string) => {
    const res = await authFetch(`/api/backup/${id}/download`);
    if (res.ok) {
      const payload = await res.json();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${nama.replace(/[^a-zA-Z0-9_-]/g, '_')}.paniai.json`;
      a.click();
      URL.revokeObjectURL(url);
      loadBackup();
    }
  };

  const handleConfirmRestore = async (e: FormEvent) => {
    e.preventDefault();
    if (!restoreTargetId) return;
    setError(null);
    const res = await authFetch(`/api/backup/${restoreTargetId}/restore`, {
      method: 'POST',
      body: JSON.stringify({ konfirmasiFrasa: restorePhrase }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(`${data.message} (Pre-Restore Snapshot #${data.preSnapshotId})`);
    setRestoreTargetId(null);
    setRestorePhrase('');
    loadBackup();
  };

  const handleSavePengaturan = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/sistem/pengaturan', {
      method: 'PUT',
      body: JSON.stringify({ items: pengaturan }),
    });
    if (res.ok) {
      setNotice('Pengaturan sistem berhasil disimpan.');
      loadSistem();
    } else {
      setError('Gagal menyimpan pengaturan.');
    }
  };

  // ========================
  // VIEW: BACKUP & RESTORE
  // ========================
  if (mode === 'backup') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Backup & Restore Data Terenkripsi</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pencadangan berkala strategi 3-2-1, verifikasi integritas SHA-256, dan pemulihan database dengan konfirmasi berlapis.
          </p>
        </div>

        {notice && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

        <form onSubmit={handleCreateBackup} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cakupan Pencadangan</label>
            <select
              value={cakupan}
              onChange={(e) => setCakupan(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              {user.roleScope === 'kabupaten' && <option value="Seluruh Sistem">Seluruh Sistem Kabupaten</option>}
              <option value="Per OPD">Data OPD Terpilih</option>
              <option value="Database Pegawai">Database Pegawai</option>
              <option value="Presensi">Data Presensi</option>
              <option value="Kinerja">Data Kinerja</option>
              <option value="Payroll">Data Payroll</option>
            </select>
          </div>
          <div className="min-w-[240px] flex-1">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Target Penyimpanan (3-2-1)</label>
            <select
              value={lokasi}
              onChange={(e) => setLokasi(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="Server Utama + Eksternal (3-2-1)">Server Utama + Storage Eksternal (3-2-1)</option>
              <option value="Cloud Archive Terenkripsi">Cloud Archive Terenkripsi AES-256</option>
            </select>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-xs font-semibold cursor-pointer"
          >
            <DatabaseBackup className="w-4 h-4" />
            <span>Buat Backup Sekarang</span>
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Riwayat & Arsip Backup Terenkripsi</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3">Nama Backup</th>
                  <th className="py-2.5 px-3">Cakupan / OPD</th>
                  <th className="py-2.5 px-3">SHA-256 & Ukuran</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900">{b.namaBackup}</p>
                      <p className="text-slate-500">{b.lokasiPenyimpanan} · Retensi {b.retensiHari} hari</p>
                    </td>
                    <td className="py-2.5 px-3">{b.cakupan} · {b.opdNama}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                      {b.checksumSha256.slice(0, 14)}... ({Math.round(b.ukuranBytes / 1024)} KB)
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-700">{b.status}</td>
                    <td className="py-2.5 pl-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleVerifyBackup(b.id)}
                        className="inline-flex items-center gap-1 text-sky-700 font-semibold hover:underline cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Verifikasi</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadBackup(b.id, b.namaBackup)}
                        className="inline-flex items-center gap-1 text-[#0F294A] font-semibold hover:underline cursor-pointer"
                      >
                        <HardDriveDownload className="w-3.5 h-3.5" />
                        <span>Unduh</span>
                      </button>
                      {user.roleScope === 'kabupaten' && (
                        <button
                          type="button"
                          onClick={() => setRestoreTargetId(b.id)}
                          className="inline-flex items-center gap-1 text-amber-700 font-semibold hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {restoreTargetId && (
            <form onSubmit={handleConfirmRestore} className="mt-4 p-4 rounded-lg bg-amber-50 border border-amber-300 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                <ShieldAlert className="w-4 h-4" />
                <span>Konfirmasi Berlapis Pemulihan Database (Backup #{restoreTargetId})</span>
              </div>
              <p className="text-xs text-amber-800">
                Sistem akan membuat Pre-Restore Safety Snapshot secara otomatis sebelum menjalankan pemulihan. Ketik <span className="font-mono font-bold">PULIHKAN-PANIAI</span> untuk melanjutkan.
              </p>
              <div className="flex items-center gap-2">
                <input
                  required
                  value={restorePhrase}
                  onChange={(e) => setRestorePhrase(e.target.value)}
                  placeholder="Ketik PULIHKAN-PANIAI"
                  className="px-3 py-2 text-sm rounded-lg border border-amber-400 bg-white font-mono"
                />
                <button type="submit" className="px-4 py-2 rounded-lg bg-amber-700 text-white text-xs font-semibold cursor-pointer">
                  Jalankan Restore
                </button>
                <button type="button" onClick={() => setRestoreTargetId(null)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs cursor-pointer">
                  Batal
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Log Aktivitas Backup & Restore</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {backupLogs.map((l) => (
              <div key={l.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-slate-900">{l.aksi}</span> · {l.detail}
                </div>
                <span className="font-mono text-slate-500 shrink-0">
                  {l.dilakukanOleh} · {new Date(l.createdAt).toLocaleString('id-ID')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ========================
  // VIEW: LAPORAN & ANALITIK
  // ========================
  if (mode === 'laporan') {
    const cols = lapRows.length > 0 ? Object.keys(lapRows[0]) : [];
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Laporan & Analitik Terpadu</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Unduh laporan resmi Kabupaten & OPD dalam format PDF, Excel (.xlsx), CSV, atau cetak langsung.
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={lapJenis}
                onChange={(e) => setLapJenis(e.target.value as typeof lapJenis)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="presensi">Laporan Presensi & Kehadiran</option>
                <option value="pegawai">Laporan Master Pegawai ASN/Non-ASN</option>
                <option value="kinerja">Laporan Kinerja Pegawai</option>
                <option value="payroll">Laporan Rekap Payroll OPD</option>
              </select>

              {user.roleScope === 'kabupaten' && (
                <select
                  value={lapOpd}
                  onChange={(e) => setLapOpd(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Seluruh OPD</option>
                  {opds.map((o) => (
                    <option key={o.id} value={o.id}>{o.singkatan}</option>
                  ))}
                </select>
              )}

              {lapJenis === 'presensi' && (
                <input
                  type="month"
                  value={lapBulan}
                  onChange={(e) => setLapBulan(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={lapRows.length === 0}
                onClick={() => exportToExcel(`Laporan-${lapJenis}-Paniai`, lapJenis, lapRows)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={lapRows.length === 0}
                onClick={() => exportToCsv(`Laporan-${lapJenis}-Paniai`, lapRows)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={lapRows.length === 0}
                onClick={() =>
                  exportTableToPdf({
                    filename: `Laporan-${lapJenis}-Paniai`,
                    title: `LAPORAN ${lapJenis.toUpperCase()} PEMERINTAH KABUPATEN PANIAI`,
                    subtitle: `Jumlah Data: ${lapRows.length} baris`,
                    columns: cols,
                    rows: lapRows.map((r) => cols.map((c) => String(r[c] ?? '-'))),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {lapRows.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">Tidak ada data untuk filter laporan yang dipilih.</p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    {cols.map((c) => (
                      <th key={c} className="py-2.5 px-3 font-semibold">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lapRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {cols.map((c) => (
                        <td key={c} className="py-2 px-3 font-mono tabular-nums text-slate-800">
                          {String(row[c] ?? '-')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ========================
  // VIEW: SISTEM & PENGATURAN
  // ========================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sistem, Pengaturan & Audit Log</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Profil instansi, konfigurasi keamanan/geofencing/backup, matriks 11 role RBAC, dan riwayat audit sistem.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'pengaturan' as const, label: 'Pengaturan Sistem' },
            { id: 'rbac' as const, label: 'Matriks 11 Role' },
            { id: 'audit' as const, label: 'Audit Log' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSysTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                sysTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {notice && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</div>}
      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

      {sysTab === 'pengaturan' && (
        <form onSubmit={handleSavePengaturan} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pengaturan.map((item, idx) => (
              <div key={item.id} className="p-3.5 rounded-lg border border-slate-200 space-y-1">
                <label className="block text-xs font-semibold text-slate-800">
                  {item.kunci} <span className="text-slate-400 font-normal">({item.kategori})</span>
                </label>
                <p className="text-xs text-slate-500">{item.deskripsi}</p>
                <input
                  value={item.nilai}
                  onChange={(e) => {
                    const next = [...pengaturan];
                    next[idx] = { ...next[idx], nilai: e.target.value };
                    setPengaturan(next);
                  }}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-300 mt-1"
                />
              </div>
            ))}
          </div>
          {user.roleSlug === 'super_admin' && (
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan</span>
            </button>
          )}
        </form>
      )}

      {sysTab === 'rbac' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Struktur 11 Role & Lingkup Kewenangan</h2>
          <div className="divide-y divide-slate-100">
            {roles.map((r) => (
              <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{r.name}</p>
                  <p className="text-xs text-slate-600">{r.description}</p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#0F294A] shrink-0">
                  Level {r.level} · Lingkup: {r.scope.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sysTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Log Audit Aktivitas Keamanan & Data</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Waktu</th>
                  <th className="py-2 px-3">Pengguna & Role</th>
                  <th className="py-2 px-3">Modul / Aksi</th>
                  <th className="py-2 pl-3">Detail Aktivitas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('id-ID')}
                    </td>
                    <td className="py-2 px-3">
                      <p className="font-semibold text-slate-900">{log.userEmail}</p>
                      <p className="text-slate-500">{log.roleName}</p>
                    </td>
                    <td className="py-2 px-3 font-mono text-[#0F294A]">
                      {log.modul} · {log.aksi}
                    </td>
                    <td className="py-2 pl-3 text-slate-700">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
