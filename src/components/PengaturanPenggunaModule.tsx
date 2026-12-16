import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LockOpen,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { OpdItem, PegawaiItem, RoleItem, SessionUser } from '../types.ts';

interface ManagedUserItem {
  id: number;
  email: string;
  username: string;
  namaTampilan: string;
  roleId: number;
  roleSlug: string;
  roleName: string;
  opdId: number | null;
  opdNama: string;
  pegawaiId: number | null;
  twoFactorEnabled: boolean;
  isActive: boolean;
  hasLocalPassword: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
}

interface PengaturanPenggunaModuleProps {
  user: SessionUser;
  opds: OpdItem[];
  roles: RoleItem[];
}

function generateStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%';
  const all = upper + lower + digits + symbols;
  const array = new Uint32Array(length);
  window.crypto.getRandomValues(array);
  const chars = [
    upper[array[0] % upper.length],
    lower[array[1] % lower.length],
    digits[array[2] % digits.length],
    symbols[array[3] % symbols.length],
  ];
  for (let i = 4; i < length; i++) {
    chars.push(all[array[i] % all.length]);
  }
  return chars.join('');
}

export function PengaturanPenggunaModule({ user, opds, roles }: PengaturanPenggunaModuleProps) {
  const [usersList, setUsersList] = useState<ManagedUserItem[]>([]);
  const [pegawaiList, setPegawaiList] = useState<PegawaiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterOpd, setFilterOpd] = useState('');
  const [filterPassword, setFilterPassword] = useState<'semua' | 'ada' | 'belum'>('semua');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Edit Credentials Modal / Panel
  const [editingUser, setEditingUser] = useState<ManagedUserItem | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editNama, setEditNama] = useState('');
  const [editRoleId, setEditRoleId] = useState('');
  const [editOpdId, setEditOpdId] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editConfirmPassword, setEditConfirmPassword] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [showEditPwd, setShowEditPwd] = useState(false);
  const [copiedPwd, setCopiedPwd] = useState(false);

  // Create User Modal / Panel
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedPegawaiId, setSelectedPegawaiId] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newRoleId, setNewRoleId] = useState(String(roles[roles.length - 1]?.id || ''));
  const [newOpdId, setNewOpdId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const [uRes, pRes] = await Promise.all([
        authFetch('/api/master/users'),
        authFetch('/api/master/pegawai'),
      ]);
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsersList(uData.users || []);
      }
      if (pRes.ok) {
        const pData = await pRes.json();
        setPegawaiList(pData.pegawai || []);
      }
    } catch {
      setError('Gagal memuat daftar pengguna sistem.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [user.roleSlug]);

  if (user.roleSlug !== 'super_admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="text-base font-semibold text-slate-900">Akses Khusus Super Administrator Kabupaten</h2>
        <p className="text-sm text-slate-600">
          Menu Pengaturan Pengguna hanya dapat diakses oleh akun Super Administrator Kabupaten Paniai.
        </p>
      </div>
    );
  }

  const openEditor = (target: ManagedUserItem) => {
    setError(null);
    setNotice(null);
    setEditingUser(target);
    setEditUsername(target.username);
    setEditEmail(target.email);
    setEditNama(target.namaTampilan);
    setEditRoleId(String(target.roleId));
    setEditOpdId(target.opdId ? String(target.opdId) : '');
    setEditPassword('');
    setEditConfirmPassword('');
    setEditActive(target.isActive);
    setShowEditPwd(false);
    setCopiedPwd(false);
  };

  const handleSaveCredentials = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setError(null);
    setNotice(null);

    if (editPassword && editPassword.length < 8) {
      setError('Password baru minimal harus 8 karakter.');
      return;
    }
    if (editPassword && editPassword !== editConfirmPassword) {
      setError('Konfirmasi password tidak cocok dengan password baru.');
      return;
    }

    setSaving(true);
    try {
      const res = await authFetch(`/api/master/users/${editingUser.id}/credentials`, {
        method: 'PATCH',
        body: JSON.stringify({
          username: editUsername,
          email: editEmail,
          namaTampilan: editNama,
          roleId: Number(editRoleId),
          opdId: editOpdId ? Number(editOpdId) : null,
          isActive: editActive,
          password: editPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal memperbarui username/password.');
        return;
      }
      setNotice(data.message || `Pengaturan akun ${editUsername} berhasil disimpan.`);
      setEditingUser(null);
      await loadUsers();
    } catch {
      setError('Terjadi kesalahan jaringan saat menyimpan kredensial pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlockUser = async (target: ManagedUserItem) => {
    setError(null);
    setNotice(null);
    const res = await authFetch(`/api/master/users/${target.id}/credentials`, {
      method: 'PATCH',
      body: JSON.stringify({ unlockAccount: true }),
    });
    const data = await res.json();
    if (res.ok) {
      setNotice(`Kunci login untuk akun ${target.username} telah dibuka.`);
      await loadUsers();
    } else {
      setError(data.error || 'Gagal membuka kunci akun.');
    }
  };

  const handlePickPegawai = (pegIdStr: string) => {
    setSelectedPegawaiId(pegIdStr);
    const found = pegawaiList.find((p) => String(p.id) === pegIdStr);
    if (found) {
      setNewNama(found.namaLengkap);
      setNewEmail(found.email);
      setNewUsername(found.nip);
      setNewOpdId(String(found.opdId));
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 8) {
      setError('Password awal minimal 8 karakter.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/master/users', {
        method: 'POST',
        body: JSON.stringify({
          namaTampilan: newNama,
          email: newEmail,
          username: newUsername,
          roleId: Number(newRoleId),
          opdId: newOpdId ? Number(newOpdId) : null,
          pegawaiId: selectedPegawaiId ? Number(selectedPegawaiId) : null,
          password: newPassword,
          twoFactorEnabled: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal membuat akun pengguna.');
        return;
      }
      setNotice(`Akun baru (${newUsername}) berhasil dibuat dengan password lokal aktif.`);
      setShowCreateForm(false);
      setSelectedPegawaiId('');
      setNewNama('');
      setNewEmail('');
      setNewUsername('');
      setNewPassword('');
      await loadUsers();
    } catch {
      setError('Gagal menghubungi server saat membuat akun baru.');
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = usersList.filter((u) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      u.namaTampilan.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.roleName.toLowerCase().includes(q) ||
      u.opdNama.toLowerCase().includes(q);
    const matchRole = !filterRole || String(u.roleId) === filterRole;
    const matchOpd = !filterOpd || (filterOpd === 'kab' ? !u.opdId : String(u.opdId) === filterOpd);
    const matchPwd =
      filterPassword === 'semua' ||
      (filterPassword === 'ada' && u.hasLocalPassword) ||
      (filterPassword === 'belum' && !u.hasLocalPassword);
    return matchSearch && matchRole && matchOpd && matchPwd;
  });

  const totalWithPassword = usersList.filter((u) => u.hasLocalPassword).length;
  const totalWithoutPassword = usersList.length - totalWithPassword;
  const totalInactiveOrLocked = usersList.filter(
    (u) => !u.isActive || (u.lockedUntil && new Date(u.lockedUntil) > new Date()),
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pengaturan Pengguna</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Otoritas khusus Super Administrator Kabupaten untuk mengatur username, password login, dan status akun setiap pengguna.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowCreateForm((v) => !v);
            setEditingUser(null);
            setError(null);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>{showCreateForm ? 'Tutup Form Tambah' : 'Tambah Akun & Kredensial'}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Total Akun Pengguna</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{usersList.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Password Lokal Aktif</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{totalWithPassword}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Belum Atur Password</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">{totalWithoutPassword}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Nonaktif / Terkunci</p>
          <p className="text-2xl font-bold text-slate-700 tabular-nums mt-1">{totalInactiveOrLocked}</p>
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

      {/* Create New Account Form */}
      {showCreateForm && (
        <form onSubmit={handleCreateUser} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0F294A]" />
              <h2 className="text-base font-semibold text-slate-900">Buat Akun Pengguna Baru &amp; Atur Password</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ambil Data dari Master Pegawai (Opsional)
              </label>
              <select
                value={selectedPegawaiId}
                onChange={(e) => handlePickPegawai(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="">— Isi manual atau pilih pegawai ASN / Non-ASN —</option>
                {pegawaiList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.namaLengkap} — NIP {p.nip} ({p.opdSingkatan})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Tampilan</label>
              <input
                required
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                placeholder="Nama lengkap pengguna"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Instansi / Google</label>
              <input
                required
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nama@paniaikab.go.id"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username Login</label>
              <input
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Username atau NIP"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role RBAC</label>
              <select
                value={newRoleId}
                onChange={(e) => setNewRoleId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lingkup OPD</label>
              <select
                value={newOpdId}
                onChange={(e) => setNewOpdId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Lintas Kabupaten</option>
                {opds.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.singkatan} — {o.namaOpd}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password Awal (Min. 8 Karakter)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    required
                    minLength={8}
                    type={showNewPwd ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full pl-3 pr-9 py-2 text-sm rounded-lg border border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewPassword(generateStrongPassword(12));
                    setShowNewPwd(true);
                  }}
                  title="Buat Password Acak"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  Acak
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Akun & Password'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 cursor-pointer"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Credential Editor Panel */}
      {editingUser && (
        <form onSubmit={handleSaveCredentials} className="bg-white border-2 border-sky-600 rounded-lg p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-sky-50 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-[#0F294A]" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Atur Username &amp; Password · {editingUser.namaTampilan}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingUser.roleName} · {editingUser.opdNama}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username Login</label>
              <input
                required
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                placeholder="minimal 3 karakter"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Akun</label>
              <input
                required
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Tampilan</label>
              <input
                required
                value={editNama}
                onChange={(e) => setEditNama(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password Baru <span className="font-normal text-slate-400">(kosongkan jika tidak diubah)</span>
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <input
                    type={showEditPwd ? 'text' : 'password'}
                    minLength={8}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Min. 8 karakter"
                    className="w-full pl-3 pr-9 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPwd((v) => !v)}
                    aria-label="Lihat atau sembunyikan password"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showEditPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const pwd = generateStrongPassword(12);
                    setEditPassword(pwd);
                    setEditConfirmPassword(pwd);
                    setShowEditPwd(true);
                    setCopiedPwd(false);
                  }}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  Acak
                </button>
                {editPassword && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(editPassword);
                      setCopiedPwd(true);
                    }}
                    title="Salin Password"
                    className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0"
                  >
                    {copiedPwd ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Konfirmasi Password Baru</label>
              <input
                type={showEditPwd ? 'text' : 'password'}
                value={editConfirmPassword}
                onChange={(e) => setEditConfirmPassword(e.target.value)}
                required={editPassword.length > 0}
                placeholder="Ulangi password baru"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role RBAC</label>
                <select
                  value={editRoleId}
                  onChange={(e) => setEditRoleId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lingkup OPD</label>
                <select
                  value={editOpdId}
                  onChange={(e) => setEditOpdId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Kabupaten</option>
                  {opds.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.singkatan}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="rounded border-slate-300 text-[#0F294A]"
              />
              <span>Akun aktif dan diizinkan login ke sistem</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Username & Password'}
              </button>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </form>
      )}

      {/* User Directory Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, username, email..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Semua Role</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              value={filterOpd}
              onChange={(e) => setFilterOpd(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Semua OPD</option>
              <option value="kab">Lintas Kabupaten</option>
              {opds.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.singkatan}
                </option>
              ))}
            </select>

            <select
              value={filterPassword}
              onChange={(e) => setFilterPassword(e.target.value as 'semua' | 'ada' | 'belum')}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="semua">Semua Status Password</option>
              <option value="ada">Sudah Ada Password</option>
              <option value="belum">Belum Diatur</option>
            </select>
          </div>

          <button
            type="button"
            onClick={loadUsers}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Pengguna &amp; Email</th>
                <th className="py-2.5 px-3">Username Login</th>
                <th className="py-2.5 px-3">Role &amp; OPD</th>
                <th className="py-2.5 px-3">Password Lokal</th>
                <th className="py-2.5 px-3">Status Akun</th>
                <th className="py-2.5 pl-3 text-right">Pengaturan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    {loading ? 'Memuat data akun pengguna...' : 'Tidak ada akun pengguna yang sesuai dengan filter.'}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil) > new Date());
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{u.namaTampilan}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono text-xs font-semibold text-[#0F294A]">{u.username}</span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-xs font-semibold text-slate-800">{u.roleName}</p>
                        <p className="text-xs text-slate-500">{u.opdNama}</p>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {u.hasLocalPassword ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Sudah Diatur</span>
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700">Belum Diatur (SSO / Klaim)</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {isLocked ? (
                          <span className="font-semibold text-red-700">Terkunci ({u.failedLoginAttempts}x gagal)</span>
                        ) : u.isActive ? (
                          <span className="font-semibold text-emerald-700">Aktif</span>
                        ) : (
                          <span className="font-semibold text-slate-500">Nonaktif</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right space-x-2 whitespace-nowrap">
                        {(isLocked || u.failedLoginAttempts > 0) && (
                          <button
                            type="button"
                            onClick={() => handleUnlockUser(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold cursor-pointer hover:bg-amber-100"
                          >
                            <LockOpen className="w-3.5 h-3.5" />
                            <span>Buka Kunci</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditor(u)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F294A] hover:bg-[#163B6B] text-white text-xs font-semibold cursor-pointer"
                        >
                          <UserCog className="w-3.5 h-3.5" />
                          <span>Atur Username &amp; Password</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
