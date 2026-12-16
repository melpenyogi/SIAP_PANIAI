import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import * as XLSX from 'xlsx';
import { Calendar, CheckCircle2, Clock, Download, LogIn, LogOut, MapPin, Upload } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { OpdItem, SessionUser } from '../types.ts';
import { exportTableToPdf, exportToExcel } from '../utils/exportHelpers.ts';

interface PresensiJadwalModuleProps {
  user: SessionUser;
  opds: OpdItem[];
  initialSubView: 'presensi' | 'jadwal';
}

export function PresensiJadwalModule({ user, opds, initialSubView }: PresensiJadwalModuleProps) {
  const [subView, setSubView] = useState<'harian' | 'koreksi' | 'mesin' | 'jadwal'>(
    initialSubView === 'jadwal' ? 'jadwal' : 'harian',
  );

  useEffect(() => {
    setSubView(initialSubView === 'jadwal' ? 'jadwal' : 'harian');
  }, [initialSubView]);

  const [rows, setRows] = useState<Array<{
    id: number;
    pegawaiNama: string;
    pegawaiNip: string;
    opdSingkatan: string;
    tanggal: string;
    jamMasuk: string | null;
    jamPulang: string | null;
    statusKehadiran: string;
    keterlambatanMenit: number;
    jarakMeter: number | null;
    sumberPresensi: string;
    deviceInfo: string | null;
  }>>([]);

  const [koreksiList, setKoreksiList] = useState<Array<{
    id: number;
    pegawaiNama: string;
    pegawaiNip: string;
    tanggal: string;
    jamMasukBaru: string | null;
    jamPulangBaru: string | null;
    alasan: string;
    status: string;
    disetujuiOleh: string | null;
  }>>([]);

  const [jadwalList, setJadwalList] = useState<Array<{
    id: number;
    opdNama: string;
    namaJadwal: string;
    jamMasuk: string;
    jamPulang: string;
    toleransiMenit: number;
    hariKerja: string;
  }>>([]);

  const [kalenderList, setKalenderList] = useState<Array<{
    id: number;
    tanggal: string;
    jenisHari: string;
    keterangan: string;
  }>>([]);

  const [filterOpd, setFilterOpd] = useState('');
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [filterTanggal, setFilterTanggal] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [koreksiForm, setKoreksiForm] = useState({
    tanggal: new Date().toISOString().slice(0, 10),
    jamMasukBaru: '08:00:00',
    jamPulangBaru: '16:00:00',
    alasan: '',
  });

  const [jadwalForm, setJadwalForm] = useState({
    namaJadwal: '',
    jamMasuk: '08:00',
    jamPulang: '16:00',
    toleransiMenit: '15',
    hariKerja: 'Senin-Jumat',
  });

  const [kalenderForm, setKalenderForm] = useState({
    tanggal: '',
    jenisHari: 'Libur Daerah',
    keterangan: '',
  });

  const canManage = user.roleSlug === 'super_admin' || user.permissions.includes('presensi.manage');
  const canManageJadwal = user.roleSlug === 'super_admin' || user.permissions.includes('jadwal.manage');

  const loadAll = async () => {
    try {
      const qs = new URLSearchParams();
      if (filterOpd) qs.set('opdId', filterOpd);
      if (filterStatus !== 'Semua') qs.set('status', filterStatus);
      if (filterTanggal) qs.set('tanggal', filterTanggal);

      const [pRes, kRes, jRes] = await Promise.all([
        authFetch(`/api/presensi?${qs.toString()}`),
        authFetch('/api/presensi/koreksi'),
        authFetch('/api/presensi/jadwal-kalender'),
      ]);
      if (pRes.ok) setRows((await pRes.json()).presensi || []);
      if (kRes.ok) setKoreksiList((await kRes.json()).koreksi || []);
      if (jRes.ok) {
        const jd = await jRes.json();
        setJadwalList(jd.jadwal || []);
        setKalenderList(jd.kalender || []);
      }
    } catch {
      setError('Gagal memuat data presensi.');
    }
  };

  useEffect(() => {
    loadAll();
  }, [filterOpd, filterStatus, filterTanggal, user.roleSlug, user.opdId]);

  const handleClock = async (type: 'checkin' | 'checkout') => {
    setError(null);
    setNotice(null);
    let coords: { latitude?: number; longitude?: number } = {};
    if ('geolocation' in navigator) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 }),
        );
        coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      } catch {
        // fallback handled below
      }
    }
    const res = await authFetch(`/api/presensi/${type}`, {
      method: 'POST',
      body: JSON.stringify({ ...coords, gunakanLokasiKantor: !coords.latitude }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(
      type === 'checkin'
        ? `Check-in tercatat pukul ${data.presensi.jamMasuk} WIT (${data.presensi.statusKehadiran}).`
        : `Check-out tercatat pukul ${data.presensi.jamPulang} WIT.`,
    );
    loadAll();
  };

  const handleImportDevice = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const mapped = raw.map((r) => ({
        nip: r['NIP'] ?? r['nip'],
        tanggal: r['Tanggal'] ?? r['tanggal'],
        jamMasuk: r['JamMasuk'] ?? r['jamMasuk'] ?? '07:55:00',
        jamPulang: r['JamPulang'] ?? r['jamPulang'] ?? '16:05:00',
        statusKehadiran: r['Status'] ?? r['statusKehadiran'] ?? 'Hadir',
        sumberPresensi: 'Fingerprint/API',
      }));
      const res = await authFetch('/api/presensi/import-device', {
        method: 'POST',
        body: JSON.stringify({ rows: mapped }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNotice(`Sinkronisasi berhasil: ${data.importedCount} log mesin fingerprint diimpor.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal impor log mesin');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitKoreksi = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/presensi/koreksi', {
      method: 'POST',
      body: JSON.stringify(koreksiForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice('Pengajuan koreksi presensi telah dikirim.');
    setKoreksiForm({ ...koreksiForm, alasan: '' });
    loadAll();
  };

  const handleVerifyKoreksi = async (id: number, status: 'Disetujui' | 'Ditolak') => {
    const res = await authFetch(`/api/presensi/koreksi/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setNotice(`Koreksi presensi #${id} ${status}.`);
      loadAll();
    }
  };

  const handleAddJadwal = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/presensi/jadwal', {
      method: 'POST',
      body: JSON.stringify(jadwalForm),
    });
    if (res.ok) {
      setNotice('Jadwal kerja berhasil ditambahkan.');
      setJadwalForm({ namaJadwal: '', jamMasuk: '08:00', jamPulang: '16:00', toleransiMenit: '15', hariKerja: 'Senin-Jumat' });
      loadAll();
    }
  };

  const handleAddKalender = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/presensi/kalender', {
      method: 'POST',
      body: JSON.stringify(kalenderForm),
    });
    if (res.ok) {
      setNotice('Hari libur / kalender kerja berhasil disimpan.');
      setKalenderForm({ tanggal: '', jenisHari: 'Libur Daerah', keterangan: '' });
      loadAll();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Presensi & Jadwal Kerja</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Presensi GPS geofencing, rekap kehadiran OPD, koreksi presensi, sinkronisasi mesin, dan kalender kerja.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'harian' as const, label: 'Rekap Presensi' },
            { id: 'koreksi' as const, label: 'Koreksi Presensi' },
            { id: 'mesin' as const, label: 'Mesin / CSV' },
            { id: 'jadwal' as const, label: 'Jadwal & Kalender' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubView(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subView === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick GPS Check-in Bar */}
      {user.pegawaiId && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <MapPin className="w-5 h-5 text-emerald-700 shrink-0" />
            <div>
              <p className="font-semibold text-slate-900">Terminal Presensi Web & Validasi Geofencing</p>
              <p className="text-xs text-slate-500">Waktu tercatat otomatis berdasarkan jam server WIT (Papua Tengah).</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleClock('checkin')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Check-In Sekarang</span>
            </button>
            <button
              type="button"
              onClick={() => handleClock('checkout')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Check-Out Sekarang</span>
            </button>
          </div>
        </div>
      )}

      {notice && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</div>}
      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

      {/* SUBVIEW: REKAP PRESENSI */}
      {subView === 'harian' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {user.roleScope === 'kabupaten' && (
                <select
                  value={filterOpd}
                  onChange={(e) => setFilterOpd(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Seluruh OPD</option>
                  {opds.map((o) => (
                    <option key={o.id} value={o.id}>{o.singkatan}</option>
                  ))}
                </select>
              )}
              <input
                type="date"
                value={filterTanggal}
                onChange={(e) => setFilterTanggal(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="Semua">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Cuti">Cuti</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportToExcel(
                    'Rekap-Presensi-Paniai',
                    'Presensi',
                    rows.map((r) => ({
                      Tanggal: r.tanggal,
                      NIP: r.pegawaiNip,
                      Nama: r.pegawaiNama,
                      OPD: r.opdSingkatan,
                      JamMasuk: r.jamMasuk || '-',
                      JamPulang: r.jamPulang || '-',
                      Status: r.statusKehadiran,
                      TerlambatMenit: r.keterlambatanMenit,
                      Sumber: r.sumberPresensi,
                    })),
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableToPdf({
                    filename: 'Rekap-Presensi-Paniai',
                    title: 'LAPORAN REKAPITULASI PRESENSI ASN KABUPATEN PANIAI',
                    subtitle: `Total Catatan: ${rows.length}`,
                    columns: ['Tanggal', 'NIP', 'Nama Pegawai', 'OPD', 'Masuk', 'Pulang', 'Status'],
                    rows: rows.slice(0, 100).map((r) => [
                      r.tanggal,
                      r.pegawaiNip,
                      r.pegawaiNama,
                      r.opdSingkatan,
                      r.jamMasuk || '-',
                      r.jamPulang || '-',
                      r.statusKehadiran,
                    ]),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Tanggal</th>
                  <th className="py-2.5 px-3">Pegawai</th>
                  <th className="py-2.5 px-3">OPD</th>
                  <th className="py-2.5 px-3">Masuk</th>
                  <th className="py-2.5 px-3">Pulang</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Sumber / Jarak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.slice(0, 40).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-xs text-slate-700">{r.tanggal}</td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-900">{r.pegawaiNama}</p>
                      <p className="text-xs font-mono text-slate-500">{r.pegawaiNip}</p>
                    </td>
                    <td className="py-2.5 px-3 text-xs font-medium text-slate-700">{r.opdSingkatan}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-xs">{r.jamMasuk || '-'}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-xs">{r.jamPulang || '-'}</td>
                    <td className="py-2.5 px-3 text-xs font-semibold">
                      <span
                        className={
                          r.statusKehadiran === 'Hadir'
                            ? 'text-emerald-700'
                            : r.statusKehadiran === 'Terlambat'
                              ? 'text-amber-700'
                              : 'text-sky-700'
                        }
                      >
                        {r.statusKehadiran}
                        {r.keterlambatanMenit > 0 ? ` (${r.keterlambatanMenit}m)` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right text-xs text-slate-500">
                      {r.sumberPresensi} · <span className="font-mono">{r.jarakMeter ?? 0}m</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW: KOREKSI PRESENSI */}
      {subView === 'koreksi' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSubmitKoreksi} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Ajukan Koreksi Presensi</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tanggal Presensi</label>
              <input
                type="date"
                required
                value={koreksiForm.tanggal}
                onChange={(e) => setKoreksiForm({ ...koreksiForm, tanggal: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Jam Masuk Baru</label>
                <input
                  type="text"
                  value={koreksiForm.jamMasukBaru}
                  onChange={(e) => setKoreksiForm({ ...koreksiForm, jamMasukBaru: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Jam Pulang Baru</label>
                <input
                  type="text"
                  value={koreksiForm.jamPulangBaru}
                  onChange={(e) => setKoreksiForm({ ...koreksiForm, jamPulangBaru: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Alasan Koreksi</label>
              <textarea
                required
                rows={3}
                value={koreksiForm.alasan}
                onChange={(e) => setKoreksiForm({ ...koreksiForm, alasan: e.target.value })}
                placeholder="Jelaskan kendala atau alasan perubahan jam presensi..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
              Kirim Pengajuan Koreksi
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Daftar Pengajuan Koreksi Presensi</h2>
            <div className="divide-y divide-slate-100">
              {koreksiList.map((k) => (
                <div key={k.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {k.pegawaiNama} <span className="text-xs font-mono text-slate-500">({k.tanggal})</span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{k.alasan}</p>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      Usulan: {k.jamMasukBaru} - {k.jamPulangBaru} · Status: {k.status}
                    </p>
                  </div>
                  {canManage && k.status === 'Menunggu' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleVerifyKoreksi(k.id, 'Disetujui')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerifyKoreksi(k.id, 'Ditolak')}
                        className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW: MESIN FINGERPRINT / CSV */}
      {subView === 'mesin' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Integrasi Mesin Fingerprint & Impor CSV/Excel</h2>
          <p className="text-sm text-slate-600">
            Unggah log tarikan mesin fingerprint (kolom: <span className="font-mono">NIP, Tanggal, JamMasuk, JamPulang, Status</span>) atau kirim payload langsung ke endpoint REST <span className="font-mono">/api/presensi/import-device</span>.
          </p>
          {canManage ? (
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Pilih File Log Mesin (.xlsx / .csv)</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportDevice} className="hidden" />
            </label>
          ) : (
            <p className="text-xs text-amber-700">Diperlukan akses Operator Presensi atau Administrator OPD untuk mengimpor log mesin.</p>
          )}
        </div>
      )}

      {/* SUBVIEW: JADWAL & KALENDER */}
      {subView === 'jadwal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0F294A]" />
              <h2 className="text-base font-semibold text-slate-900">Pengaturan Jadwal & Shift Kerja</h2>
            </div>

            {canManageJadwal && (
              <form onSubmit={handleAddJadwal} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2.5">
                <input
                  required
                  placeholder="Nama Jadwal / Shift"
                  value={jadwalForm.namaJadwal}
                  onChange={(e) => setJadwalForm({ ...jadwalForm, namaJadwal: e.target.value })}
                  className="col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
                <input
                  required
                  placeholder="Jam Masuk (08:00)"
                  value={jadwalForm.jamMasuk}
                  onChange={(e) => setJadwalForm({ ...jadwalForm, jamMasuk: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white font-mono"
                />
                <input
                  required
                  placeholder="Jam Pulang (16:00)"
                  value={jadwalForm.jamPulang}
                  onChange={(e) => setJadwalForm({ ...jadwalForm, jamPulang: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white font-mono"
                />
                <input
                  type="number"
                  placeholder="Toleransi (menit)"
                  value={jadwalForm.toleransiMenit}
                  onChange={(e) => setJadwalForm({ ...jadwalForm, toleransiMenit: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white font-mono"
                />
                <button type="submit" className="px-3 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
                  Simpan Jadwal
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 text-sm">
              {jadwalList.map((j) => (
                <div key={j.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{j.namaJadwal}</p>
                    <p className="text-xs text-slate-500">{j.opdNama} · {j.hariKerja}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs">
                    <p className="font-semibold text-[#0F294A]">{j.jamMasuk} - {j.jamPulang}</p>
                    <p className="text-slate-500">Toleransi {j.toleransiMenit} menit</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-700" />
              <h2 className="text-base font-semibold text-slate-900">Kalender Hari Libur Nasional & Daerah</h2>
            </div>

            {canManageJadwal && (
              <form onSubmit={handleAddKalender} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2.5">
                <input
                  type="date"
                  required
                  value={kalenderForm.tanggal}
                  onChange={(e) => setKalenderForm({ ...kalenderForm, tanggal: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
                <select
                  value={kalenderForm.jenisHari}
                  onChange={(e) => setKalenderForm({ ...kalenderForm, jenisHari: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="Libur Nasional">Libur Nasional</option>
                  <option value="Libur Daerah">Libur Daerah</option>
                  <option value="Libur Khusus">Libur Khusus</option>
                </select>
                <input
                  required
                  placeholder="Keterangan Hari Libur"
                  value={kalenderForm.keterangan}
                  onChange={(e) => setKalenderForm({ ...kalenderForm, keterangan: e.target.value })}
                  className="col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
                <button type="submit" className="col-span-2 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                  Tambahkan ke Kalender Kerja
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 text-sm">
              {kalenderList.map((kal) => (
                <div key={kal.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{kal.keterangan}</p>
                    <p className="text-xs text-slate-500">{kal.jenisHari}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    {kal.tanggal}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
