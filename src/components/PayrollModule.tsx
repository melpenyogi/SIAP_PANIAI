import { useEffect, useState, type FormEvent } from 'react';
import { Calculator, Download, Lock, Plus, Receipt, ShieldCheck } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { OpdItem, SessionUser } from '../types.ts';
import { exportSlipGajiPdf, exportToExcel, formatRupiah } from '../utils/exportHelpers.ts';

interface PayrollModuleProps {
  user: SessionUser;
  opds: OpdItem[];
}

export function PayrollModule({ user, opds }: PayrollModuleProps) {
  const isSelfOnly = user.roleScope === 'self';
  const [tab, setTab] = useState<'periode' | 'komponen' | 'slip_saya'>(isSelfOnly ? 'slip_saya' : 'periode');

  const [payrolls, setPayrolls] = useState<Array<{
    id: number;
    kodePayroll: string;
    opdNama: string;
    opdSingkatan: string;
    periodeBulan: number;
    periodeTahun: number;
    status: string;
    totalPegawai: number;
    totalBruto: string;
    totalPotongan: string;
    totalNetto: string;
  }>>([]);

  const [selectedPayroll, setSelectedPayroll] = useState<{
    payroll: { id: number; kodePayroll: string; opdNama: string; status: string };
    details: Array<{
      id: number;
      pegawaiNama: string;
      pegawaiNip: string;
      statusKepegawaian: string;
      hariHadir: number;
      hariTerlambat: number;
      skorKinerja: string;
      gajiPokok: string;
      totalTunjangan: string;
      tppDiterima: string;
      totalPotongan: string;
      gajiBersih: string;
      nomorSlip: string | null;
    }>;
  } | null>(null);

  const [komponen, setKomponen] = useState<Array<{
    id: number;
    kodeKomponen: string;
    namaKomponen: string;
    kategori: string;
    sifat: string;
    dasarPerhitungan: string;
    nilaiDefault: string;
    isAktif: boolean;
    keterangan: string | null;
  }>>([]);

  const [mySlips, setMySlips] = useState<Array<{
    id: number;
    nomorSlip: string;
    periodeLabel: string;
    pegawaiNama: string;
    pegawaiNip: string;
    jabatanNama: string;
    pangkatGolongan: string;
    opdNama: string;
    checksum: string;
    detail: {
      hariHadir: number;
      hariTerlambat: number;
      skorKinerja: string;
      gajiPokok: string;
      totalTunjangan: string;
      tppDiterima: string;
      totalPenambah: string;
      totalPotongan: string;
      gajiBersih: string;
      rincianJson?: Array<{ nama: string; kategori: string; sifat: string; jumlah: number }> | null;
    } | null;
  }>>([]);

  const [simOpdId, setSimOpdId] = useState(String(user.opdId || opds[0]?.id || ''));
  const [simBulan, setSimBulan] = useState('12');
  const [simTahun, setSimTahun] = useState('2026');

  const [kompForm, setKompForm] = useState({
    kodeKomponen: '',
    namaKomponen: '',
    kategori: 'Tunjangan',
    sifat: 'Penambah',
    dasarPerhitungan: 'Nominal Tetap',
    nilaiDefault: '500000',
    keterangan: '',
  });

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = user.roleSlug === 'super_admin' || user.permissions.includes('payroll.manage');
  const canApprove = user.roleSlug === 'super_admin' || user.permissions.includes('payroll.approve');

  const loadData = async () => {
    try {
      const [pRes, kRes, sRes] = await Promise.all([
        authFetch('/api/payroll'),
        authFetch('/api/payroll/komponen'),
        authFetch('/api/payroll/my-slips'),
      ]);
      if (pRes.ok) setPayrolls((await pRes.json()).payrolls || []);
      if (kRes.ok) setKomponen((await kRes.json()).komponen || []);
      if (sRes.ok) setMySlips((await sRes.json()).slips || []);
    } catch {
      setError('Gagal memuat data payroll.');
    }
  };

  useEffect(() => {
    loadData();
  }, [user.roleSlug, user.opdId]);

  const runSimulation = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await authFetch('/api/payroll/simulate', {
      method: 'POST',
      body: JSON.stringify({
        opdId: simOpdId,
        periodeBulan: Number(simBulan),
        periodeTahun: Number(simTahun),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(`Simulasi payroll ${data.payroll.kodePayroll} selesai dihitung.`);
    loadData();
    openDetail(data.payroll.id);
  };

  const openDetail = async (id: number) => {
    const res = await authFetch(`/api/payroll/${id}`);
    if (res.ok) {
      setSelectedPayroll(await res.json());
    }
  };

  const updateStatus = async (id: number, status: 'Validasi Bendahara' | 'Disetujui Pejabat' | 'Terkunci') => {
    setError(null);
    const res = await authFetch(`/api/payroll/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(`Status payroll diperbarui menjadi: ${data.payroll.status}`);
    loadData();
    openDetail(id);
  };

  const addKomponen = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/payroll/komponen', {
      method: 'POST',
      body: JSON.stringify(kompForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setNotice(`Komponen gaji ${data.komponen.namaKomponen} berhasil ditambahkan.`);
    setKompForm({ ...kompForm, kodeKomponen: '', namaKomponen: '', keterangan: '' });
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payroll & Penggajian ASN</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Parameter komponen gaji yang dapat dikonfigurasi, simulasi berbasis presensi & kinerja, penguncian periode, dan slip gaji PDF.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {!isSelfOnly && (
            <>
              <button
                type="button"
                onClick={() => setTab('periode')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  tab === 'periode' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Perhitungan Payroll
              </button>
              <button
                type="button"
                onClick={() => setTab('komponen')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  tab === 'komponen' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Komponen Gaji
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setTab('slip_saya')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'slip_saya' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Slip Gaji Saya
          </button>
        </div>
      </div>

      {notice && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</div>}
      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

      {tab === 'periode' && !isSelfOnly && (
        <div className="space-y-6">
          {canManage && (
            <form onSubmit={runSimulation} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end gap-3">
              {user.roleScope === 'kabupaten' && (
                <div className="min-w-[220px] flex-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Pilih OPD</label>
                  <select
                    value={simOpdId}
                    onChange={(e) => setSimOpdId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    {opds.map((o) => (
                      <option key={o.id} value={o.id}>{o.namaOpd}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bulan</label>
                <select
                  value={simBulan}
                  onChange={(e) => setSimBulan(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white font-mono"
                >
                  {Array.from({ length: 12 }).map((_, i) => (
                    <option key={i + 1} value={i + 1}>Bulan {i + 1}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tahun</label>
                <input
                  type="number"
                  value={simTahun}
                  onChange={(e) => setSimTahun(e.target.value)}
                  className="w-24 px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-xs font-semibold cursor-pointer"
              >
                <Calculator className="w-4 h-4" />
                <span>Jalankan Simulasi Payroll</span>
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Daftar Periode Penggajian OPD</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-3">Kode & Periode</th>
                    <th className="py-2.5 px-3">OPD</th>
                    <th className="py-2.5 px-3 text-right">Pegawai</th>
                    <th className="py-2.5 px-3 text-right">Total Bruto</th>
                    <th className="py-2.5 px-3 text-right">Total Netto</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payrolls.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-[#0F294A]">
                        {p.kodePayroll}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-medium text-slate-800">{p.opdSingkatan}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">{p.totalPegawai}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">{formatRupiah(p.totalBruto)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-emerald-700">
                        {formatRupiah(p.totalNetto)}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-semibold text-slate-700">{p.status}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(p.id)}
                          className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                        >
                          Rincian & Validasi
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selectedPayroll && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Rincian {selectedPayroll.payroll.kodePayroll} · {selectedPayroll.payroll.opdNama}
                  </h3>
                  <p className="text-xs text-slate-500">Status saat ini: {selectedPayroll.payroll.status}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canManage && selectedPayroll.payroll.status === 'Simulasi' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(selectedPayroll.payroll.id, 'Validasi Bendahara')}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Validasi Bendahara
                    </button>
                  )}
                  {canApprove && selectedPayroll.payroll.status !== 'Terkunci' && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateStatus(selectedPayroll.payroll.id, 'Disetujui Pejabat')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Setujui & Terbitkan Slip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(selectedPayroll.payroll.id, 'Terkunci')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Kunci Periode</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      exportToExcel(
                        selectedPayroll.payroll.kodePayroll,
                        'Payroll',
                        selectedPayroll.details.map((d) => ({
                          NIP: d.pegawaiNip,
                          Nama: d.pegawaiNama,
                          Hadir: d.hariHadir,
                          KinerjaPersen: d.skorKinerja,
                          GajiPokok: Number(d.gajiPokok),
                          Tunjangan: Number(d.totalTunjangan),
                          TPP: Number(d.tppDiterima),
                          Potongan: Number(d.totalPotongan),
                          GajiBersih: Number(d.gajiBersih),
                        })),
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Rekap Excel</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-2">Pegawai</th>
                      <th className="py-2 px-2 text-right">Hadir / Kinerja</th>
                      <th className="py-2 px-2 text-right">Gaji Pokok</th>
                      <th className="py-2 px-2 text-right">Tunjangan</th>
                      <th className="py-2 px-2 text-right">TPP</th>
                      <th className="py-2 px-2 text-right">Potongan</th>
                      <th className="py-2 pl-2 text-right">Netto Diterima</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {selectedPayroll.details.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 pr-2 font-sans">
                          <p className="font-semibold text-slate-900">{d.pegawaiNama}</p>
                          <p className="text-slate-500 font-mono">{d.pegawaiNip}</p>
                        </td>
                        <td className="py-2 px-2 text-right">{d.hariHadir}h · {d.skorKinerja}%</td>
                        <td className="py-2 px-2 text-right">{formatRupiah(d.gajiPokok)}</td>
                        <td className="py-2 px-2 text-right">{formatRupiah(d.totalTunjangan)}</td>
                        <td className="py-2 px-2 text-right">{formatRupiah(d.tppDiterima)}</td>
                        <td className="py-2 px-2 text-right text-red-700">{formatRupiah(d.totalPotongan)}</td>
                        <td className="py-2 pl-2 text-right font-bold text-emerald-700">{formatRupiah(d.gajiBersih)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'komponen' && !isSelfOnly && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManage && (
            <form onSubmit={addKomponen} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#0F294A]" />
                <h2 className="text-base font-semibold text-slate-900">Tambah Parameter Komponen</h2>
              </div>
              <input
                required
                placeholder="Kode (mis. TUNJ-KHUSUS)"
                value={kompForm.kodeKomponen}
                onChange={(e) => setKompForm({ ...kompForm, kodeKomponen: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
              />
              <input
                required
                placeholder="Nama Komponen Gaji / Potongan"
                value={kompForm.namaKomponen}
                onChange={(e) => setKompForm({ ...kompForm, namaKomponen: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={kompForm.kategori}
                  onChange={(e) => setKompForm({ ...kompForm, kategori: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="Tunjangan">Tunjangan</option>
                  <option value="TPP">TPP</option>
                  <option value="Potongan Pajak">Potongan Pajak</option>
                  <option value="Potongan Iuran">Potongan Iuran</option>
                  <option value="Potongan Lainnya">Potongan Lainnya</option>
                </select>
                <select
                  value={kompForm.sifat}
                  onChange={(e) => setKompForm({ ...kompForm, sifat: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="Penambah">Penambah</option>
                  <option value="Pengurang">Pengurang</option>
                </select>
              </div>
              <select
                value={kompForm.dasarPerhitungan}
                onChange={(e) => setKompForm({ ...kompForm, dasarPerhitungan: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="Nominal Tetap">Nominal Tetap (Rp)</option>
                <option value="Persentase Gaji Pokok">Persentase Gaji Pokok (%)</option>
                <option value="Berbasis Kehadiran & Kinerja">Berbasis Kehadiran & Kinerja</option>
              </select>
              <input
                type="number"
                required
                placeholder="Nilai / Persentase Default"
                value={kompForm.nilaiDefault}
                onChange={(e) => setKompForm({ ...kompForm, nilaiDefault: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
              />
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
                Simpan Komponen
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Master Komponen Penghasilan & Potongan</h2>
            <div className="divide-y divide-slate-100">
              {komponen.map((k) => (
                <div key={k.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      <span className="font-mono text-xs text-sky-700 mr-2">{k.kodeKomponen}</span>
                      {k.namaKomponen}
                    </p>
                    <p className="text-xs text-slate-500">
                      {k.kategori} · {k.sifat} · {k.dasarPerhitungan}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs font-semibold text-slate-800 shrink-0">
                    {k.dasarPerhitungan.includes('Persentase') ? `${k.nilaiDefault}%` : formatRupiah(k.nilaiDefault)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'slip_saya' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#0F294A]" />
            <h2 className="text-base font-semibold text-slate-900">Slip Gaji Elektronik Pribadi</h2>
          </div>

          {mySlips.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada slip gaji yang diterbitkan untuk akun pegawai ini.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {mySlips.map((s) => (
                <div key={s.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {s.nomorSlip} · Periode {s.periodeLabel}
                    </p>
                    <p className="text-xs text-slate-600">
                      {s.pegawaiNama} · {s.opdNama}
                    </p>
                    {s.detail && (
                      <p className="text-xs font-mono tabular-nums text-emerald-700 font-semibold mt-0.5">
                        Penghasilan Bersih: {formatRupiah(s.detail.gajiBersih)}
                      </p>
                    )}
                  </div>
                  {s.detail && (
                    <button
                      type="button"
                      onClick={() =>
                        exportSlipGajiPdf({
                          nomorSlip: s.nomorSlip,
                          periodeLabel: s.periodeLabel,
                          pegawaiNama: s.pegawaiNama,
                          pegawaiNip: s.pegawaiNip,
                          jabatanNama: s.jabatanNama,
                          pangkatGolongan: s.pangkatGolongan,
                          opdNama: s.opdNama,
                          checksum: s.checksum,
                          detail: s.detail!,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Slip PDF</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
