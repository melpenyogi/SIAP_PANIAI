import { useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, ClipboardList, Target } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { SessionUser } from '../types.ts';

interface KinerjaModuleProps {
  user: SessionUser;
}

export function KinerjaModule({ user }: KinerjaModuleProps) {
  const [tab, setTab] = useState<'aktivitas' | 'skp' | 'laporan'>('aktivitas');
  const [data, setData] = useState<{
    targets: Array<{ id: number; pegawaiNama: string; judulSkp: string; indikatorKinerja: string; targetKuantitas: number; satuan: string; bobotPersen: number }>;
    aktivitas: Array<{ id: number; pegawaiNama: string; opdSingkatan: string; tanggal: string; judulAktivitas: string; deskripsi: string; durasiMenit: number; realisasiHarian: string; buktiNama: string | null; statusVerifikasi: string; catatanAtasan: string | null }>;
    laporan: Array<{ id: number; pegawaiNama: string; opdSingkatan: string; jenisLaporan: string; periode: string; totalAktivitas: number; totalDurasiMenit: number; capaianPersen: string; ringkasan: string; status: string; verifikasi: { nilaiKinerja: number; catatanEvaluasi: string | null } | null }>;
  }>({ targets: [], aktivitas: [], laporan: [] });

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [actForm, setActForm] = useState({
    targetKinerjaId: '',
    tanggal: new Date().toISOString().slice(0, 10),
    judulAktivitas: '',
    deskripsi: '',
    durasiMenit: '120',
    realisasiHarian: '100% Output',
    buktiNama: '',
  });

  const [skpForm, setSkpForm] = useState({
    judulSkp: '',
    indikatorKinerja: '',
    targetKuantitas: '12',
    satuan: 'Laporan',
    bobotPersen: '100',
  });

  const [lapForm, setLapForm] = useState({
    jenisLaporan: 'Bulanan',
    periode: new Date().toISOString().slice(0, 7),
    capaianPersen: '95',
    ringkasan: '',
  });

  const canVerify = user.roleSlug === 'super_admin' || user.permissions.includes('kinerja.verify');

  const loadData = async () => {
    try {
      const res = await authFetch('/api/kinerja');
      if (res.ok) setData(await res.json());
    } catch {
      setError('Gagal memuat data kinerja.');
    }
  };

  useEffect(() => {
    loadData();
  }, [user.roleSlug, user.opdId]);

  const submitAktivitas = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/kinerja/aktivitas', {
      method: 'POST',
      body: JSON.stringify(actForm),
    });
    const body = await res.json();
    if (!res.ok) {
      setError(body.error);
      return;
    }
    setNotice('Aktivitas harian berhasil dicatat dan dikirim untuk verifikasi atasan.');
    setActForm({ ...actForm, judulAktivitas: '', deskripsi: '', buktiNama: '' });
    loadData();
  };

  const verifyAktivitas = async (id: number, statusVerifikasi: 'Disetujui' | 'Revisi') => {
    const res = await authFetch(`/api/kinerja/aktivitas/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ statusVerifikasi }),
    });
    if (res.ok) {
      setNotice(`Aktivitas #${id} diberi status ${statusVerifikasi}.`);
      loadData();
    }
  };

  const submitSkp = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/kinerja/target', {
      method: 'POST',
      body: JSON.stringify(skpForm),
    });
    if (res.ok) {
      setNotice('Target SKP berhasil ditambahkan.');
      setSkpForm({ judulSkp: '', indikatorKinerja: '', targetKuantitas: '12', satuan: 'Laporan', bobotPersen: '100' });
      loadData();
    }
  };

  const submitLaporan = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/kinerja/laporan', {
      method: 'POST',
      body: JSON.stringify(lapForm),
    });
    if (res.ok) {
      setNotice('Laporan kinerja periodik berhasil dikirim.');
      setLapForm({ ...lapForm, ringkasan: '' });
      loadData();
    }
  };

  const verifyLaporan = async (id: number) => {
    const res = await authFetch(`/api/kinerja/laporan/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ statusKeputusan: 'Disetujui', nilaiKinerja: 94, catatanEvaluasi: 'Memenuhi target SKP' }),
    });
    if (res.ok) {
      setNotice(`Laporan kinerja #${id} telah dievaluasi dan disetujui.`);
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pelaporan Kinerja & SKP ASN</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pengelolaan target SKP, log aktivitas harian, verifikasi atasan langsung, dan laporan kinerja OPD.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'aktivitas' as const, label: 'Aktivitas Harian' },
            { id: 'skp' as const, label: 'Target SKP' },
            { id: 'laporan' as const, label: 'Laporan & Evaluasi' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {notice && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</div>}
      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

      {tab === 'aktivitas' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={submitAktivitas} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#0F294A]" />
              <h2 className="text-base font-semibold text-slate-900">Input Aktivitas Harian</h2>
            </div>
            <select
              value={actForm.targetKinerjaId}
              onChange={(e) => setActForm({ ...actForm, targetKinerjaId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Kaitkan Target SKP (Opsional)</option>
              {data.targets.map((t) => (
                <option key={t.id} value={t.id}>{t.judulSkp}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={actForm.tanggal}
                onChange={(e) => setActForm({ ...actForm, tanggal: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
              <input
                type="number"
                required
                min={15}
                placeholder="Durasi (menit)"
                value={actForm.durasiMenit}
                onChange={(e) => setActForm({ ...actForm, durasiMenit: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <input
              required
              placeholder="Judul Kegiatan / Pekerjaan"
              value={actForm.judulAktivitas}
              onChange={(e) => setActForm({ ...actForm, judulAktivitas: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <textarea
              required
              rows={3}
              placeholder="Deskripsi uraian tugas dan hasil pekerjaan..."
              value={actForm.deskripsi}
              onChange={(e) => setActForm({ ...actForm, deskripsi: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <input
              placeholder="Nama file bukti kegiatan (mis. Dokumen_Rapat.pdf)"
              value={actForm.buktiNama}
              onChange={(e) => setActForm({ ...actForm, buktiNama: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
              Simpan Aktivitas
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Daftar Aktivitas & Verifikasi Atasan</h2>
            <div className="divide-y divide-slate-100">
              {data.aktivitas.map((a) => (
                <div key={a.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {a.judulAktivitas} <span className="text-xs font-mono text-slate-500">· {a.tanggal}</span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{a.deskripsi}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {a.pegawaiNama} ({a.opdSingkatan}) · <span className="font-mono">{a.durasiMenit} menit</span> · Status:{' '}
                      <strong className={a.statusVerifikasi === 'Disetujui' ? 'text-emerald-700' : 'text-amber-700'}>
                        {a.statusVerifikasi}
                      </strong>
                    </p>
                  </div>
                  {canVerify && a.statusVerifikasi === 'Menunggu' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => verifyAktivitas(a.id, 'Disetujui')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => verifyAktivitas(a.id, 'Revisi')}
                        className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 text-xs font-semibold cursor-pointer"
                      >
                        Revisi
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'skp' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={submitSkp} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#0F294A]" />
              <h2 className="text-base font-semibold text-slate-900">Tambah Target SKP</h2>
            </div>
            <input
              required
              placeholder="Rencana Hasil Kerja / Judul SKP"
              value={skpForm.judulSkp}
              onChange={(e) => setSkpForm({ ...skpForm, judulSkp: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <textarea
              required
              rows={2}
              placeholder="Indikator Kinerja Individu"
              value={skpForm.indikatorKinerja}
              onChange={(e) => setSkpForm({ ...skpForm, indikatorKinerja: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                placeholder="Target"
                value={skpForm.targetKuantitas}
                onChange={(e) => setSkpForm({ ...skpForm, targetKuantitas: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
              />
              <input
                required
                placeholder="Satuan"
                value={skpForm.satuan}
                onChange={(e) => setSkpForm({ ...skpForm, satuan: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
              <input
                type="number"
                required
                placeholder="Bobot %"
                value={skpForm.bobotPersen}
                onChange={(e) => setSkpForm({ ...skpForm, bobotPersen: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
              Simpan Target SKP
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Daftar Target SKP & Indikator</h2>
            <div className="divide-y divide-slate-100">
              {data.targets.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{t.judulSkp}</p>
                    <p className="text-xs text-slate-600">{t.indikatorKinerja}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t.pegawaiNama}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs shrink-0">
                    <p className="font-semibold text-[#0F294A]">{t.targetKuantitas} {t.satuan}</p>
                    <p className="text-slate-500">Bobot {t.bobotPersen}%</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'laporan' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={submitLaporan} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-700" />
              <h2 className="text-base font-semibold text-slate-900">Kirim Laporan Kinerja</h2>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={lapForm.jenisLaporan}
                onChange={(e) => setLapForm({ ...lapForm, jenisLaporan: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="Harian">Harian</option>
                <option value="Bulanan">Bulanan</option>
                <option value="Tahunan">Tahunan</option>
              </select>
              <input
                required
                placeholder="Periode (2026-12)"
                value={lapForm.periode}
                onChange={(e) => setLapForm({ ...lapForm, periode: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <input
              type="number"
              min={0}
              max={100}
              placeholder="Capaian Realisasi (%)"
              value={lapForm.capaianPersen}
              onChange={(e) => setLapForm({ ...lapForm, capaianPersen: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
            />
            <textarea
              required
              rows={3}
              placeholder="Ringkasan capaian kinerja periodik..."
              value={lapForm.ringkasan}
              onChange={(e) => setLapForm({ ...lapForm, ringkasan: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
              Kirim Laporan Periodik
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Rekapitulasi & Penilaian Atasan</h2>
            <div className="divide-y divide-slate-100">
              {data.laporan.map((l) => (
                <div key={l.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {l.pegawaiNama} <span className="text-xs font-mono text-slate-500">({l.jenisLaporan} · {l.periode})</span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{l.ringkasan}</p>
                    <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                      Capaian: {l.capaianPersen}% · {l.totalAktivitas} Aktivitas · Status: {l.status}
                      {l.verifikasi ? ` · Nilai Evaluasi: ${l.verifikasi.nilaiKinerja}` : ''}
                    </p>
                  </div>
                  {canVerify && l.status !== 'Disetujui' && (
                    <button
                      type="button"
                      onClick={() => verifyLaporan(l.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Evaluasi & Setujui</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
