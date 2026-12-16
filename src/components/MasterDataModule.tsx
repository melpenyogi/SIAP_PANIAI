import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import * as XLSX from 'xlsx';
import { Download, Plus, Search, Upload, UserPlus, Building2, Shield, Eye } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { OpdItem, PegawaiItem, RoleItem, SessionUser } from '../types.ts';
import { exportTableToPdf, exportToExcel } from '../utils/exportHelpers.ts';

interface MasterDataModuleProps {
  user: SessionUser;
  opds: OpdItem[];
  roles: RoleItem[];
  onRefreshGlobal: () => void;
}

type MasterTab = 'pegawai' | 'opd' | 'struktur' | 'users';

export function MasterDataModule({ user, opds, roles, onRefreshGlobal }: MasterDataModuleProps) {
  const [tab, setTab] = useState<MasterTab>('pegawai');
  const [pegawaiList, setPegawaiList] = useState<PegawaiItem[]>([]);
  const [userList, setUserList] = useState<Array<{
    id: number;
    email: string;
    username: string;
    namaTampilan: string;
    roleName: string;
    opdNama: string;
    twoFactorEnabled: boolean;
    isActive: boolean;
    hasLocalPassword: boolean;
  }>>([]);
  const [struktur, setStruktur] = useState<{
    unitKerja: Array<{ id: number; opdId: number; kodeUnit: string; namaUnit: string }>;
    bidang: Array<{ id: number; opdId: number; kodeBidang: string; namaBidang: string; namaSubbidang: string | null }>;
    jabatan: Array<{ id: number; namaJabatan: string; jenisJabatan: string; eselon: string | null; kelasJabatan: number; tunjanganJabatan: number }>;
    golongan: Array<{ id: number; kodeGolongan: string; pangkat: string; gajiPokokDasar: number }>;
  }>({ unitKerja: [], bidang: [], jabatan: [], golongan: [] });

  const [search, setSearch] = useState('');
  const [filterOpd, setFilterOpd] = useState('');
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Forms
  const [showAddPegawai, setShowAddPegawai] = useState(false);
  const [pegForm, setPegForm] = useState({
    opdId: String(user.opdId || opds[0]?.id || ''),
    nip: '',
    namaLengkap: '',
    jenisKelamin: 'L',
    email: '',
    noHp: '',
    statusKepegawaian: 'ASN',
    jabatanId: '',
    golonganId: '',
  });

  const [selectedDetail, setSelectedDetail] = useState<{
    pegawai: PegawaiItem;
    riwayat: Array<{ id: number; jenisPerubahan: string; nomorSk: string; tmt: string; keterangan: string }>;
    dokumen: Array<{ id: number; kategori: string; namaDokumen: string; nomorDokumen: string }>;
  } | null>(null);

  const [showAddOpd, setShowAddOpd] = useState(false);
  const [opdForm, setOpdForm] = useState({
    kodeOpd: '',
    namaOpd: '',
    singkatan: '',
    alamat: '',
    kepalaOpdNama: '',
    radiusMeter: '150',
  });

  const [showAddUser, setShowAddUser] = useState(false);
  const [userForm, setUserForm] = useState({
    email: '',
    username: '',
    namaTampilan: '',
    roleId: String(roles[roles.length - 1]?.id || ''),
    opdId: String(user.opdId || ''),
    password: '',
    twoFactorEnabled: false,
  });

  const canWrite = user.roleSlug === 'super_admin' || user.permissions.includes('master.write');

  const loadData = async () => {
    try {
      const [pegRes, strRes] = await Promise.all([
        authFetch('/api/master/pegawai'),
        authFetch('/api/master/struktur'),
      ]);
      const pegData = await pegRes.json();
      const strData = await strRes.json();
      if (pegRes.ok) setPegawaiList(pegData.pegawai || []);
      if (strRes.ok) setStruktur(strData);

      if (user.roleSlug === 'super_admin' || user.permissions.includes('master.read')) {
        const usrRes = await authFetch('/api/master/users');
        if (usrRes.ok) {
          const usrData = await usrRes.json();
          setUserList(usrData.users || []);
        }
      }
    } catch {
      setError('Gagal memuat master data.');
    }
  };

  useEffect(() => {
    loadData();
  }, [user.roleSlug, user.opdId]);

  const filteredPegawai = pegawaiList.filter((p) => {
    const matchQ =
      !search ||
      p.namaLengkap.toLowerCase().includes(search.toLowerCase()) ||
      p.nip.toLowerCase().includes(search.toLowerCase()) ||
      p.email.toLowerCase().includes(search.toLowerCase());
    const matchOpd = !filterOpd || String(p.opdId) === filterOpd;
    const matchStatus = filterStatus === 'Semua' || p.statusKepegawaian === filterStatus;
    return matchQ && matchOpd && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredPegawai.length / pageSize));
  const pagedPegawai = filteredPegawai.slice((page - 1) * pageSize, page * pageSize);

  const handleCreatePegawai = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await authFetch('/api/master/pegawai', {
      method: 'POST',
      body: JSON.stringify(pegForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Gagal menambah pegawai');
      return;
    }
    setNotice(`Pegawai ${data.pegawai.namaLengkap} berhasil ditambahkan.`);
    setShowAddPegawai(false);
    setPegForm({ ...pegForm, nip: '', namaLengkap: '', email: '', noHp: '' });
    loadData();
  };

  const handleCreateOpd = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/master/opd', {
      method: 'POST',
      body: JSON.stringify(opdForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Gagal menambah OPD');
      return;
    }
    setNotice(`OPD ${data.opd.namaOpd} berhasil ditambahkan.`);
    setShowAddOpd(false);
    onRefreshGlobal();
    loadData();
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/master/users', {
      method: 'POST',
      body: JSON.stringify(userForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Gagal membuat akun pengguna');
      return;
    }
    setNotice(`Akun pengguna ${data.email} berhasil dibuat.`);
    setShowAddUser(false);
    loadData();
  };

  const handleExcelUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const mapped = rows.map((r) => ({
        nip: r['NIP'] ?? r['nip'],
        namaLengkap: r['Nama'] ?? r['namaLengkap'] ?? r['Nama Lengkap'],
        email: r['Email'] ?? r['email'],
        opdSingkatan: r['OPD'] ?? r['opdSingkatan'],
        statusKepegawaian: r['Status'] ?? r['statusKepegawaian'] ?? 'ASN',
        jenisKelamin: r['JK'] ?? r['jenisKelamin'] ?? 'L',
      }));
      const res = await authFetch('/api/master/pegawai/import', {
        method: 'POST',
        body: JSON.stringify({ rows: mapped }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNotice(`Berhasil mengimpor ${data.importedCount} pegawai dari file Excel.`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file Excel');
    } finally {
      e.target.value = '';
    }
  };

  const openDetail = async (id: number) => {
    const res = await authFetch(`/api/master/pegawai/${id}/detail`);
    if (res.ok) {
      const data = await res.json();
      setSelectedDetail(data);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Data Kepegawaian & OPD</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pengelolaan OPD, unit kerja, bidang, jabatan, golongan, data ASN/Non-ASN, serta akun pengguna.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'pegawai' as MasterTab, label: 'Pegawai' },
            { id: 'opd' as MasterTab, label: 'Data OPD' },
            { id: 'struktur' as MasterTab, label: 'Jabatan & Struktur' },
            { id: 'users' as MasterTab, label: 'Akun Pengguna' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      {/* TAB 1: PEGAWAI */}
      {tab === 'pegawai' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama, NIP, atau email..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              {user.roleScope === 'kabupaten' && (
                <select
                  value={filterOpd}
                  onChange={(e) => {
                    setFilterOpd(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Semua OPD</option>
                  {opds.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.singkatan}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="Semua">Semua Status</option>
                <option value="ASN">ASN</option>
                <option value="PPPK">PPPK</option>
                <option value="Non-ASN">Non-ASN</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canWrite && (
                <>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Impor Excel</span>
                    <input type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddPegawai((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Pegawai</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  exportToExcel(
                    'Data-Pegawai-Paniai',
                    'Pegawai',
                    filteredPegawai.map((p) => ({
                      NIP: p.nip,
                      Nama: p.namaLengkap,
                      Status: p.statusKepegawaian,
                      OPD: p.opdSingkatan,
                      Jabatan: p.jabatanNama,
                      Golongan: p.golonganKode,
                      Email: p.email,
                    })),
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableToPdf({
                    filename: 'Data-Pegawai-Paniai',
                    title: 'DAFTAR PEGAWAI ASN & NON-ASN KABUPATEN PANIAI',
                    subtitle: `Total: ${filteredPegawai.length} Pegawai`,
                    columns: ['NIP', 'Nama Lengkap', 'OPD', 'Jabatan', 'Gol', 'Status'],
                    rows: filteredPegawai.map((p) => [
                      p.nip,
                      p.namaLengkap,
                      p.opdSingkatan || '-',
                      p.jabatanNama || '-',
                      p.golonganKode || '-',
                      p.statusKepegawaian,
                    ]),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
          </div>

          {showAddPegawai && (
            <form onSubmit={handleCreatePegawai} className="p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="NIP / NRP"
                value={pegForm.nip}
                onChange={(e) => setPegForm({ ...pegForm, nip: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                type="text"
                required
                placeholder="Nama Lengkap & Gelar"
                value={pegForm.namaLengkap}
                onChange={(e) => setPegForm({ ...pegForm, namaLengkap: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                type="email"
                required
                placeholder="Email Resmi"
                value={pegForm.email}
                onChange={(e) => setPegForm({ ...pegForm, email: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              {user.roleScope === 'kabupaten' && (
                <select
                  value={pegForm.opdId}
                  onChange={(e) => setPegForm({ ...pegForm, opdId: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  {opds.map((o) => (
                    <option key={o.id} value={o.id}>{o.namaOpd}</option>
                  ))}
                </select>
              )}
              <select
                value={pegForm.statusKepegawaian}
                onChange={(e) => setPegForm({ ...pegForm, statusKepegawaian: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="ASN">ASN (PNS)</option>
                <option value="PPPK">PPPK</option>
                <option value="Non-ASN">Non-ASN / Kontrak</option>
              </select>
              <select
                value={pegForm.jabatanId}
                onChange={(e) => setPegForm({ ...pegForm, jabatanId: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Pilih Jabatan</option>
                {struktur.jabatan.map((j) => (
                  <option key={j.id} value={j.id}>{j.namaJabatan}</option>
                ))}
              </select>
              <select
                value={pegForm.golonganId}
                onChange={(e) => setPegForm({ ...pegForm, golonganId: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Pilih Golongan</option>
                {struktur.golongan.map((g) => (
                  <option key={g.id} value={g.id}>{g.kodeGolongan} — {g.pangkat}</option>
                ))}
              </select>
              <div className="sm:col-span-2 flex items-center gap-2">
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
                  Simpan Pegawai
                </button>
                <button type="button" onClick={() => setShowAddPegawai(false)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs cursor-pointer">
                  Batal
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Pegawai</th>
                  <th className="py-2.5 px-3">NIP</th>
                  <th className="py-2.5 px-3">OPD</th>
                  <th className="py-2.5 px-3">Jabatan & Gol.</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedPegawai.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={p.fotoUrl || '/src/assets/images/avatar_asn_male_1797327966813.jpg'}
                          alt={p.namaLengkap}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{p.namaLengkap}</p>
                          <p className="text-xs text-slate-500">{p.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-700">{p.nip}</td>
                    <td className="py-2.5 px-3 text-xs font-medium text-slate-800">{p.opdSingkatan}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">
                      {p.jabatanNama} · <span className="font-mono">{p.golonganKode}</span>
                    </td>
                    <td className="py-2.5 px-3 text-xs font-medium text-slate-700">
                      {p.statusKepegawaian} · {p.statusAktif ? 'Aktif' : 'Non-Aktif'}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(p.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs text-slate-600">
            <span className="tabular-nums">
              Menampilkan {pagedPegawai.length} dari {filteredPegawai.length} pegawai
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <span className="font-mono tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
            </div>
          </div>

          {selectedDetail && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Riwayat Kepegawaian & Dokumen · {selectedDetail.pegawai.namaLengkap}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-700 mb-1.5">Riwayat SK & Perubahan</p>
                  {selectedDetail.riwayat.length === 0 ? (
                    <p className="text-slate-500">Belum ada catatan SK tercatat.</p>
                  ) : (
                    selectedDetail.riwayat.map((r) => (
                      <div key={r.id} className="py-1.5 border-b border-slate-200">
                        <span className="font-semibold">{r.jenisPerubahan}</span> · {r.nomorSk} (TMT {r.tmt})
                      </div>
                    ))
                  )}
                </div>
                <div>
                  <p className="font-semibold text-slate-700 mb-1.5">Dokumen Digital Pegawai</p>
                  {selectedDetail.dokumen.length === 0 ? (
                    <p className="text-slate-500">Belum ada dokumen diunggah.</p>
                  ) : (
                    selectedDetail.dokumen.map((d) => (
                      <div key={d.id} className="py-1.5 border-b border-slate-200">
                        <span className="font-semibold">{d.kategori}:</span> {d.namaDokumen} ({d.nomorDokumen})
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OPD */}
      {tab === 'opd' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Daftar Organisasi Perangkat Daerah (OPD)</h2>
            {user.roleScope === 'kabupaten' && (
              <button
                type="button"
                onClick={() => setShowAddOpd((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Tambah OPD</span>
              </button>
            )}
          </div>

          {showAddOpd && (
            <form onSubmit={handleCreateOpd} className="p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Kode OPD (mis. OPD-07)"
                value={opdForm.kodeOpd}
                onChange={(e) => setOpdForm({ ...opdForm, kodeOpd: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                required
                placeholder="Nama Lengkap OPD"
                value={opdForm.namaOpd}
                onChange={(e) => setOpdForm({ ...opdForm, namaOpd: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                required
                placeholder="Singkatan (mis. DINAS PUPR)"
                value={opdForm.singkatan}
                onChange={(e) => setOpdForm({ ...opdForm, singkatan: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                placeholder="Nama Kepala OPD"
                value={opdForm.kepalaOpdNama}
                onChange={(e) => setOpdForm({ ...opdForm, kepalaOpdNama: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                placeholder="Alamat Kantor"
                value={opdForm.alamat}
                onChange={(e) => setOpdForm({ ...opdForm, alamat: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
                Simpan OPD
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Kode</th>
                  <th className="py-2.5 px-3">Nama OPD</th>
                  <th className="py-2.5 px-3">Kepala OPD</th>
                  <th className="py-2.5 px-3">Koordinat Geofence</th>
                  <th className="py-2.5 pl-3 text-right">Radius</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {opds.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-[#0F294A]">{o.kodeOpd}</td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-900">{o.namaOpd}</p>
                      <p className="text-xs text-slate-500">{o.singkatan} · {o.alamat}</p>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-700">{o.kepalaOpdNama || '-'}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-500 tabular-nums">
                      {o.latitude}, {o.longitude}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-xs">{o.radiusMeter} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STRUKTUR, JABATAN, GOLONGAN */}
      {tab === 'struktur' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Master Jabatan & Tunjangan</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2">Jabatan</th>
                    <th className="py-2 px-2">Jenis / Eselon</th>
                    <th className="py-2 pl-2 text-right">Kelas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {struktur.jabatan.map((j) => (
                    <tr key={j.id}>
                      <td className="py-2 pr-2 font-medium text-slate-900">{j.namaJabatan}</td>
                      <td className="py-2 px-2 text-slate-600">{j.jenisJabatan} ({j.eselon || '-'})</td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums">{j.kelasJabatan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Master Pangkat, Golongan & Unit Kerja</h2>
            <div className="overflow-x-auto mb-5">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2">Golongan</th>
                    <th className="py-2 px-2">Pangkat</th>
                    <th className="py-2 pl-2 text-right">Gaji Dasar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {struktur.golongan.map((g) => (
                    <tr key={g.id}>
                      <td className="py-2 pr-2 font-mono font-semibold text-[#0F294A]">{g.kodeGolongan}</td>
                      <td className="py-2 px-2 text-slate-800">{g.pangkat}</td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums">
                        Rp {g.gajiPokokDasar.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="text-sm font-semibold text-slate-900 mb-2">Bidang & Subbidang OPD</h3>
            <div className="divide-y divide-slate-100 text-xs">
              {struktur.bidang.map((b) => (
                <div key={b.id} className="py-2">
                  <span className="font-mono font-semibold text-slate-700">{b.kodeBidang}</span> ·{' '}
                  <span className="font-medium text-slate-900">{b.namaBidang}</span>
                  {b.namaSubbidang && <span className="text-slate-500"> / {b.namaSubbidang}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AKUN PENGGUNA & RBAC */}
      {tab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Manajemen Akun Pengguna & Role RBAC</h2>
              <p className="text-xs text-slate-500">Setiap akun dibatasi kewenangan role dan isolasi OPD masing-masing.</p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setShowAddUser((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Buat Akun Baru</span>
              </button>
            )}
          </div>

          {showAddUser && (
            <form onSubmit={handleCreateUser} className="p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Nama Tampilan"
                value={userForm.namaTampilan}
                onChange={(e) => setUserForm({ ...userForm, namaTampilan: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                required
                type="email"
                placeholder="Email Akun"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <input
                required
                placeholder="Username / NIP"
                value={userForm.username}
                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <select
                value={userForm.roleId}
                onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              {user.roleScope === 'kabupaten' && (
                <select
                  value={userForm.opdId}
                  onChange={(e) => setUserForm({ ...userForm, opdId: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Lintas Kabupaten</option>
                  {opds.map((o) => (
                    <option key={o.id} value={o.id}>{o.singkatan}</option>
                  ))}
                </select>
              )}
              <input
                type="password"
                minLength={8}
                placeholder="Password lokal (opsional, min 8 kar.)"
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              />
              <div className="sm:col-span-3 flex items-center gap-3">
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-semibold cursor-pointer">
                  Simpan Akun
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Nama & Email</th>
                  <th className="py-2.5 px-3">Username / NIP</th>
                  <th className="py-2.5 px-3">Role RBAC</th>
                  <th className="py-2.5 px-3">Lingkup OPD</th>
                  <th className="py-2.5 pl-3 text-right">Keamanan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {userList.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900">{u.namaTampilan}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-700">{u.username}</td>
                    <td className="py-2.5 px-3 text-xs font-medium text-[#0F294A]">{u.roleName}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{u.opdNama}</td>
                    <td className="py-2.5 pl-3 text-right text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5 text-emerald-700" />
                        {u.twoFactorEnabled ? '2FA Aktif' : 'Standar'} · {u.isActive ? 'Aktif' : 'Non-Aktif'}
                      </span>
                    </td>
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
