import { useEffect, useState, type FormEvent } from 'react';
import { CalendarOff, CheckCircle2, FileText, XCircle } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { SessionUser } from '../types.ts';

interface IzinCutiModuleProps {
  user: SessionUser;
}

export function IzinCutiModule({ user }: IzinCutiModuleProps) {
  const [tab, setTab] = useState<'cuti' | 'izin'>('cuti');
  const [izinList, setIzinList] = useState<Array<{
    id: number;
    pegawaiNama: string;
    pegawaiNip: string;
    opdSingkatan: string;
    jenisIzin: string;
    tanggalMulai: string;
    tanggalSelesai: string;
    jumlahHari: number;
    alasan: string;
    status: string;
    verifikasiAtasanOleh: string | null;
    persetujuanOpdOleh: string | null;
  }>>([]);

  const [cutiList, setCutiList] = useState<Array<{
    id: number;
    pegawaiNama: string;
    pegawaiNip: string;
    opdSingkatan: string;
    jenisCuti: string;
    tanggalMulai: string;
    tanggalSelesai: string;
    jumlahHari: number;
    sisaCuti: number;
    alasan: string;
    alamatSelamaCuti: string | null;
    status: string;
    verifikasiAtasanOleh: string | null;
    verifikasiOpdOleh: string | null;
    persetujuanPejabatOleh: string | null;
  }>>([]);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [izinForm, setIzinForm] = useState({
    jenisIzin: 'Izin Pribadi',
    tanggalMulai: new Date().toISOString().slice(0, 10),
    tanggalSelesai: new Date().toISOString().slice(0, 10),
    alasan: '',
    lampiranNama: '',
  });

  const [cutiForm, setCutiForm] = useState({
    jenisCuti: 'Cuti Tahunan',
    tanggalMulai: new Date().toISOString().slice(0, 10),
    tanggalSelesai: new Date().toISOString().slice(0, 10),
    alasan: '',
    alamatSelamaCuti: '',
    lampiranNama: '',
  });

  const canVerifyAtasan = user.roleSlug === 'super_admin' || user.permissions.includes('izin_cuti.verify_atasan');
  const canApproveOpd = user.roleSlug === 'super_admin' || user.permissions.includes('izin_cuti.approve_opd');

  const loadData = async () => {
    try {
      const [iRes, cRes] = await Promise.all([
        authFetch('/api/izin-cuti/izin'),
        authFetch('/api/izin-cuti/cuti'),
      ]);
      if (iRes.ok) setIzinList((await iRes.json()).izin || []);
      if (cRes.ok) setCutiList((await cRes.json()).cuti || []);
    } catch {
      setError('Gagal memuat data izin dan cuti.');
    }
  };

  useEffect(() => {
    loadData();
  }, [user.roleSlug, user.opdId]);

  const submitIzin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await authFetch('/api/izin-cuti/izin', {
      method: 'POST',
      body: JSON.stringify(izinForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice('Pengajuan izin berhasil dikirim ke Atasan Langsung.');
    setIzinForm({ ...izinForm, alasan: '', lampiranNama: '' });
    loadData();
  };

  const submitCuti = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await authFetch('/api/izin-cuti/cuti', {
      method: 'POST',
      body: JSON.stringify(cutiForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice('Pengajuan cuti berhasil dikirim ke alur persetujuan berjenjang.');
    setCutiForm({ ...cutiForm, alasan: '', alamatSelamaCuti: '', lampiranNama: '' });
    loadData();
  };

  const actionIzin = async (id: number, aksi: 'verifikasi_atasan' | 'setujui' | 'tolak') => {
    setError(null);
    const res = await authFetch(`/api/izin-cuti/izin/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ aksi }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(`Status izin diperbarui menjadi: ${data.izin.status}`);
    loadData();
  };

  const actionCuti = async (id: number, aksi: 'verifikasi_atasan' | 'verifikasi_opd' | 'setujui' | 'tolak') => {
    setError(null);
    const res = await authFetch(`/api/izin-cuti/cuti/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ aksi }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(`Status cuti diperbarui menjadi: ${data.cuti.status}`);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pengajuan Izin, Sakit & Cuti ASN</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Alur persetujuan berjenjang: Pegawai → Atasan Langsung → Administrator OPD → Pejabat Berwenang.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('cuti')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'cuti' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Pengajuan Cuti
          </button>
          <button
            type="button"
            onClick={() => setTab('izin')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'izin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Izin & Sakit
          </button>
        </div>
      </div>

      {notice && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</div>}
      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

      {tab === 'cuti' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={submitCuti} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CalendarOff className="w-4 h-4 text-[#0F294A]" />
              <h2 className="text-base font-semibold text-slate-900">Formulir Pengajuan Cuti</h2>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Jenis Cuti</label>
              <select
                value={cutiForm.jenisCuti}
                onChange={(e) => setCutiForm({ ...cutiForm, jenisCuti: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="Cuti Tahunan">Cuti Tahunan</option>
                <option value="Cuti Sakit">Cuti Sakit</option>
                <option value="Cuti Melahirkan">Cuti Melahirkan</option>
                <option value="Cuti Alasan Penting">Cuti Alasan Penting</option>
                <option value="Cuti di Luar Tanggungan Negara">Cuti di Luar Tanggungan Negara</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mulai</label>
                <input
                  type="date"
                  required
                  value={cutiForm.tanggalMulai}
                  onChange={(e) => setCutiForm({ ...cutiForm, tanggalMulai: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Selesai</label>
                <input
                  type="date"
                  required
                  value={cutiForm.tanggalSelesai}
                  onChange={(e) => setCutiForm({ ...cutiForm, tanggalSelesai: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>
            <input
              type="text"
              placeholder="Alamat selama menjalankan cuti"
              value={cutiForm.alamatSelamaCuti}
              onChange={(e) => setCutiForm({ ...cutiForm, alamatSelamaCuti: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <textarea
              required
              rows={3}
              placeholder="Alasan / keterangan cuti..."
              value={cutiForm.alasan}
              onChange={(e) => setCutiForm({ ...cutiForm, alasan: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
              Kirim Pengajuan Cuti
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Riwayat & Verifikasi Cuti</h2>
            <div className="divide-y divide-slate-100">
              {cutiList.map((c) => (
                <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-sm">
                    <p className="font-semibold text-slate-900">
                      {c.pegawaiNama} <span className="text-xs font-normal text-slate-500">· {c.opdSingkatan}</span>
                    </p>
                    <p className="text-xs text-slate-700 mt-0.5">
                      {c.jenisCuti} · <span className="font-mono">{c.tanggalMulai} s.d. {c.tanggalSelesai} ({c.jumlahHari} hari)</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{c.alasan}</p>
                    <p className="text-xs font-semibold mt-1 text-[#0F294A]">
                      Status: {c.status}
                      {c.persetujuanPejabatOleh ? ` · Disetujui oleh ${c.persetujuanPejabatOleh}` : ''}
                    </p>
                  </div>

                  {(canVerifyAtasan || canApproveOpd) && c.status.startsWith('Menunggu') && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {c.status === 'Menunggu Atasan' && canVerifyAtasan && (
                        <button
                          type="button"
                          onClick={() => actionCuti(c.id, 'verifikasi_atasan')}
                          className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Verifikasi Atasan
                        </button>
                      )}
                      {canApproveOpd && (
                        <button
                          type="button"
                          onClick={() => actionCuti(c.id, 'setujui')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Setujui Final</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => actionCuti(c.id, 'tolak')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={submitIzin} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0F294A]" />
              <h2 className="text-base font-semibold text-slate-900">Formulir Izin / Sakit</h2>
            </div>
            <select
              value={izinForm.jenisIzin}
              onChange={(e) => setIzinForm({ ...izinForm, jenisIzin: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="Izin Pribadi">Izin Pribadi</option>
              <option value="Izin Dinas">Izin Dinas / Tugas Luar</option>
              <option value="Sakit">Sakit (dengan Surat Dokter)</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={izinForm.tanggalMulai}
                onChange={(e) => setIzinForm({ ...izinForm, tanggalMulai: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
              <input
                type="date"
                required
                value={izinForm.tanggalSelesai}
                onChange={(e) => setIzinForm({ ...izinForm, tanggalSelesai: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <input
              type="text"
              placeholder="Nama file lampiran / surat tugas (opsional)"
              value={izinForm.lampiranNama}
              onChange={(e) => setIzinForm({ ...izinForm, lampiranNama: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <textarea
              required
              rows={3}
              placeholder="Alasan izin atau keterangan sakit..."
              value={izinForm.alasan}
              onChange={(e) => setIzinForm({ ...izinForm, alasan: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
              Kirim Pengajuan Izin
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Daftar Pengajuan Izin & Sakit</h2>
            <div className="divide-y divide-slate-100">
              {izinList.map((i) => (
                <div key={i.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-sm">
                    <p className="font-semibold text-slate-900">
                      {i.pegawaiNama} <span className="text-xs font-normal text-slate-500">· {i.opdSingkatan}</span>
                    </p>
                    <p className="text-xs text-slate-700 mt-0.5">
                      {i.jenisIzin} · <span className="font-mono">{i.tanggalMulai} s.d. {i.tanggalSelesai} ({i.jumlahHari} hari)</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{i.alasan}</p>
                    <p className="text-xs font-semibold mt-1 text-[#0F294A]">Status: {i.status}</p>
                  </div>

                  {(canVerifyAtasan || canApproveOpd) && i.status.startsWith('Menunggu') && (
                    <div className="flex items-center gap-2 shrink-0">
                      {i.status === 'Menunggu Atasan' && canVerifyAtasan && (
                        <button
                          type="button"
                          onClick={() => actionIzin(i.id, 'verifikasi_atasan')}
                          className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Verifikasi Atasan
                        </button>
                      )}
                      {canApproveOpd && (
                        <button
                          type="button"
                          onClick={() => actionIzin(i.id, 'setujui')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Setujui
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => actionIzin(i.id, 'tolak')}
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
    </div>
  );
}
