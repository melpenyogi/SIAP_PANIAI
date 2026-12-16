import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  bidang,
  dataKepegawaian,
  dokumenPegawai,
  golongan,
  jabatan,
  opd,
  pegawai,
  roles,
  unitKerja,
  users,
} from '../db/schema.ts';
import { logAudit, requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

// --- OPD ---
router.get('/opd', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten' || !user.opdId
        ? await db.select().from(opd).orderBy(opd.kodeOpd)
        : await db.select().from(opd).where(eq(opd.id, user.opdId));
    res.json({ opds: rows });
  } catch (err) {
    console.error('Fetch OPD error:', err);
    res.status(500).json({ error: 'Gagal memuat data OPD.' });
  }
});

router.post('/opd', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    if (user.roleScope !== 'kabupaten') {
      res.status(403).json({ error: 'Hanya administrator tingkat Kabupaten yang dapat menambah OPD baru.' });
      return;
    }
    const { kodeOpd, namaOpd, singkatan, alamat, email, telepon, latitude, longitude, radiusMeter, kepalaOpdNama } =
      req.body;
    if (!kodeOpd || !namaOpd || !singkatan) {
      res.status(400).json({ error: 'Kode OPD, nama OPD, dan singkatan wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(opd)
      .values({
        kodeOpd: String(kodeOpd).trim(),
        namaOpd: String(namaOpd).trim(),
        singkatan: String(singkatan).trim().toUpperCase(),
        alamat: alamat || null,
        email: email || null,
        telepon: telepon || null,
        latitude: latitude ? String(latitude) : '-3.9333000',
        longitude: longitude ? String(longitude) : '136.3667000',
        radiusMeter: Number(radiusMeter) || 150,
        kepalaOpdNama: kepalaOpdNama || null,
      })
      .returning();

    await logAudit({
      user,
      aksi: 'TAMBAH_OPD',
      modul: 'Master Data',
      targetId: created.id,
      detail: `Menambahkan OPD baru: ${created.namaOpd} (${created.kodeOpd})`,
      ipAddress: req.ip,
    });
    res.status(201).json({ opd: created });
  } catch (err) {
    console.error('Create OPD error:', err);
    res.status(500).json({ error: 'Gagal menyimpan data OPD.' });
  }
});

router.put('/opd/:id', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    if (user.roleScope !== 'kabupaten' && user.opdId !== id) {
      res.status(403).json({ error: 'Anda tidak berwenang mengubah data OPD lain.' });
      return;
    }
    const { namaOpd, singkatan, alamat, email, telepon, latitude, longitude, radiusMeter, kepalaOpdNama, isActive } =
      req.body;
    const [updated] = await db
      .update(opd)
      .set({
        namaOpd,
        singkatan,
        alamat,
        email,
        telepon,
        latitude: latitude ? String(latitude) : undefined,
        longitude: longitude ? String(longitude) : undefined,
        radiusMeter: radiusMeter ? Number(radiusMeter) : undefined,
        kepalaOpdNama,
        isActive: typeof isActive === 'boolean' ? isActive : undefined,
      })
      .where(eq(opd.id, id))
      .returning();

    await logAudit({
      user,
      aksi: 'UBAH_OPD',
      modul: 'Master Data',
      targetId: id,
      detail: `Memperbarui data OPD ${updated?.namaOpd ?? id}`,
      ipAddress: req.ip,
    });
    res.json({ opd: updated });
  } catch (err) {
    console.error('Update OPD error:', err);
    res.status(500).json({ error: 'Gagal memperbarui OPD.' });
  }
});

// --- Unit Kerja, Bidang, Jabatan, Golongan ---
router.get('/struktur', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const unitList =
      user.roleScope === 'kabupaten' || !user.opdId
        ? await db.select().from(unitKerja).orderBy(unitKerja.id)
        : await db.select().from(unitKerja).where(eq(unitKerja.opdId, user.opdId));

    const bidangList =
      user.roleScope === 'kabupaten' || !user.opdId
        ? await db.select().from(bidang).orderBy(bidang.id)
        : await db.select().from(bidang).where(eq(bidang.opdId, user.opdId));

    const jabatanList = await db.select().from(jabatan).orderBy(desc(jabatan.kelasJabatan));
    const golonganList = await db.select().from(golongan).orderBy(golongan.id);

    res.json({
      unitKerja: unitList,
      bidang: bidangList,
      jabatan: jabatanList,
      golongan: golonganList,
    });
  } catch (err) {
    console.error('Fetch struktur error:', err);
    res.status(500).json({ error: 'Gagal memuat struktur organisasi.' });
  }
});

router.post('/unit-kerja', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const targetOpdId = user.roleScope === 'kabupaten' ? Number(req.body.opdId) : user.opdId;
    if (!targetOpdId || !req.body.kodeUnit || !req.body.namaUnit) {
      res.status(400).json({ error: 'OPD, kode unit, dan nama unit wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(unitKerja)
      .values({
        opdId: targetOpdId,
        kodeUnit: String(req.body.kodeUnit),
        namaUnit: String(req.body.namaUnit),
        alamat: req.body.alamat || null,
      })
      .returning();
    res.status(201).json({ unitKerja: created });
  } catch (err) {
    console.error('Create unit kerja error:', err);
    res.status(500).json({ error: 'Gagal menambah unit kerja.' });
  }
});

router.post('/bidang', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const targetOpdId = user.roleScope === 'kabupaten' ? Number(req.body.opdId) : user.opdId;
    if (!targetOpdId || !req.body.kodeBidang || !req.body.namaBidang) {
      res.status(400).json({ error: 'OPD, kode bidang, dan nama bidang wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(bidang)
      .values({
        opdId: targetOpdId,
        unitKerjaId: req.body.unitKerjaId ? Number(req.body.unitKerjaId) : null,
        kodeBidang: String(req.body.kodeBidang),
        namaBidang: String(req.body.namaBidang),
        namaSubbidang: req.body.namaSubbidang || null,
      })
      .returning();
    res.status(201).json({ bidang: created });
  } catch (err) {
    console.error('Create bidang error:', err);
    res.status(500).json({ error: 'Gagal menambah bidang.' });
  }
});

router.post('/jabatan', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const { namaJabatan, jenisJabatan, eselon, kelasJabatan, tunjanganJabatan } = req.body;
    if (!namaJabatan) {
      res.status(400).json({ error: 'Nama jabatan wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(jabatan)
      .values({
        namaJabatan: String(namaJabatan),
        jenisJabatan: jenisJabatan || 'Fungsional',
        eselon: eselon || '-',
        kelasJabatan: Number(kelasJabatan) || 7,
        tunjanganJabatan: Number(tunjanganJabatan) || 0,
      })
      .returning();
    res.status(201).json({ jabatan: created });
  } catch (err) {
    console.error('Create jabatan error:', err);
    res.status(500).json({ error: 'Gagal menambah jabatan.' });
  }
});

// --- Pegawai (ASN & Non-ASN) ---
router.get('/pegawai', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(pegawai).orderBy(pegawai.namaLengkap)
        : user.roleScope === 'opd' && user.opdId
          ? await db.select().from(pegawai).where(eq(pegawai.opdId, user.opdId)).orderBy(pegawai.namaLengkap)
          : user.pegawaiId
            ? await db.select().from(pegawai).where(eq(pegawai.id, user.pegawaiId))
            : [];

    const opdFilter = req.query.opdId ? Number(req.query.opdId) : null;
    const statusFilter = req.query.status ? String(req.query.status) : null;
    const search = req.query.q ? String(req.query.q).toLowerCase() : null;

    if (opdFilter && user.roleScope === 'kabupaten') {
      rows = rows.filter((r) => r.opdId === opdFilter);
    }
    if (statusFilter && statusFilter !== 'Semua') {
      rows = rows.filter((r) => r.statusKepegawaian === statusFilter);
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          r.namaLengkap.toLowerCase().includes(search) ||
          r.nip.toLowerCase().includes(search) ||
          r.email.toLowerCase().includes(search),
      );
    }

    const opds = await db.select().from(opd);
    const jabatans = await db.select().from(jabatan);
    const golongans = await db.select().from(golongan);
    const units = await db.select().from(unitKerja);
    const bidangs = await db.select().from(bidang);

    const enriched = rows.map((r) => ({
      ...r,
      opdNama: opds.find((o) => o.id === r.opdId)?.namaOpd ?? '-',
      opdSingkatan: opds.find((o) => o.id === r.opdId)?.singkatan ?? '-',
      jabatanNama: jabatans.find((j) => j.id === r.jabatanId)?.namaJabatan ?? '-',
      golonganKode: golongans.find((g) => g.id === r.golonganId)?.kodeGolongan ?? '-',
      pangkatNama: golongans.find((g) => g.id === r.golonganId)?.pangkat ?? '-',
      unitNama: units.find((u) => u.id === r.unitKerjaId)?.namaUnit ?? '-',
      bidangNama: bidangs.find((b) => b.id === r.bidangId)?.namaBidang ?? '-',
    }));

    res.json({ pegawai: enriched });
  } catch (err) {
    console.error('Fetch pegawai error:', err);
    res.status(500).json({ error: 'Gagal memuat data pegawai.' });
  }
});

router.get('/pegawai/:id/detail', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, id)).limit(1);
    if (!peg) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }
    if (user.roleScope === 'opd' && user.opdId !== peg.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }
    if (user.roleScope === 'self' && user.pegawaiId !== peg.id) {
      res.status(403).json({ error: 'Akses hanya untuk data pribadi.' });
      return;
    }

    const riwayat = await db
      .select()
      .from(dataKepegawaian)
      .where(eq(dataKepegawaian.pegawaiId, id))
      .orderBy(desc(dataKepegawaian.createdAt));
    const dokumen = await db
      .select()
      .from(dokumenPegawai)
      .where(eq(dokumenPegawai.pegawaiId, id))
      .orderBy(desc(dokumenPegawai.createdAt));

    res.json({ pegawai: peg, riwayat, dokumen });
  } catch (err) {
    console.error('Fetch pegawai detail error:', err);
    res.status(500).json({ error: 'Gagal memuat detail pegawai.' });
  }
});

router.post('/pegawai', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const targetOpdId = user.roleScope === 'kabupaten' ? Number(req.body.opdId) : user.opdId;
    const {
      nip,
      nik,
      namaLengkap,
      jenisKelamin,
      email,
      noHp,
      alamat,
      statusKepegawaian,
      jabatanId,
      golonganId,
      unitKerjaId,
      bidangId,
      sisaCutiTahunan,
    } = req.body;

    if (!targetOpdId || !nip || !namaLengkap || !email) {
      res.status(400).json({ error: 'OPD, NIP/NRP, nama lengkap, dan email wajib diisi.' });
      return;
    }

    const fotoDefault =
      jenisKelamin === 'P'
        ? '/src/assets/images/avatar_asn_female_1797327966772.jpg'
        : '/src/assets/images/avatar_asn_male_1797327966813.jpg';

    const [created] = await db
      .insert(pegawai)
      .values({
        opdId: targetOpdId,
        unitKerjaId: unitKerjaId ? Number(unitKerjaId) : null,
        bidangId: bidangId ? Number(bidangId) : null,
        jabatanId: jabatanId ? Number(jabatanId) : null,
        golonganId: golonganId ? Number(golonganId) : null,
        nip: String(nip).trim(),
        nik: nik ? String(nik).trim() : null,
        namaLengkap: String(namaLengkap).trim(),
        jenisKelamin: jenisKelamin || 'L',
        email: String(email).trim().toLowerCase(),
        noHp: noHp || null,
        alamat: alamat || 'Kabupaten Paniai, Papua Tengah',
        statusKepegawaian: statusKepegawaian || 'ASN',
        statusAktif: true,
        fotoUrl: fotoDefault,
        sisaCutiTahunan: Number(sisaCutiTahunan) || 12,
        tanggalMasuk: new Date().toISOString().slice(0, 10),
      })
      .returning();

    await logAudit({
      user,
      aksi: 'TAMBAH_PEGAWAI',
      modul: 'Master Data',
      targetId: created.id,
      detail: `Menambahkan pegawai ${created.namaLengkap} (NIP: ${created.nip})`,
      ipAddress: req.ip,
    });
    res.status(201).json({ pegawai: created });
  } catch (err) {
    console.error('Create pegawai error:', err);
    res.status(500).json({ error: 'Gagal menyimpan pegawai. Pastikan NIP belum terdaftar.' });
  }
});

router.put('/pegawai/:id', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [existing] = await db.select().from(pegawai).where(eq(pegawai.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && user.opdId !== existing.opdId) {
      res.status(403).json({ error: 'Tidak berwenang mengubah pegawai OPD lain.' });
      return;
    }

    const { namaLengkap, email, noHp, alamat, statusKepegawaian, statusAktif, jabatanId, golonganId, sisaCutiTahunan } =
      req.body;

    const [updated] = await db
      .update(pegawai)
      .set({
        namaLengkap: namaLengkap ?? existing.namaLengkap,
        email: email ? String(email).toLowerCase() : existing.email,
        noHp: noHp ?? existing.noHp,
        alamat: alamat ?? existing.alamat,
        statusKepegawaian: statusKepegawaian ?? existing.statusKepegawaian,
        statusAktif: typeof statusAktif === 'boolean' ? statusAktif : existing.statusAktif,
        jabatanId: jabatanId ? Number(jabatanId) : existing.jabatanId,
        golonganId: golonganId ? Number(golonganId) : existing.golonganId,
        sisaCutiTahunan: typeof sisaCutiTahunan === 'number' ? sisaCutiTahunan : existing.sisaCutiTahunan,
      })
      .where(eq(pegawai.id, id))
      .returning();

    await logAudit({
      user,
      aksi: 'UBAH_PEGAWAI',
      modul: 'Master Data',
      targetId: id,
      detail: `Memperbarui profil pegawai ${updated.namaLengkap}`,
      ipAddress: req.ip,
    });
    res.json({ pegawai: updated });
  } catch (err) {
    console.error('Update pegawai error:', err);
    res.status(500).json({ error: 'Gagal memperbarui data pegawai.' });
  }
});

router.delete('/pegawai/:id', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [existing] = await db.select().from(pegawai).where(eq(pegawai.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && user.opdId !== existing.opdId) {
      res.status(403).json({ error: 'Tidak berwenang menonaktifkan pegawai OPD lain.' });
      return;
    }

    await db.update(pegawai).set({ statusAktif: false }).where(eq(pegawai.id, id));
    await logAudit({
      user,
      aksi: 'NONAKTIFKAN_PEGAWAI',
      modul: 'Master Data',
      targetId: id,
      detail: `Menonaktifkan pegawai ${existing.namaLengkap} (${existing.nip})`,
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete pegawai error:', err);
    res.status(500).json({ error: 'Gagal menonaktifkan pegawai.' });
  }
});

// Bulk Excel Import Pegawai
router.post('/pegawai/import', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      res.status(400).json({ error: 'Data impor kosong.' });
      return;
    }

    const opds = await db.select().from(opd);
    let importedCount = 0;

    for (const item of rows.slice(0, 200)) {
      if (!item.nip || !item.namaLengkap || !item.email) continue;
      const targetOpd =
        user.roleScope === 'kabupaten'
          ? opds.find((o) => o.singkatan === item.opdSingkatan || o.kodeOpd === item.opdKode)?.id ?? opds[0]?.id
          : user.opdId;
      if (!targetOpd) continue;

      await db
        .insert(pegawai)
        .values({
          opdId: targetOpd,
          nip: String(item.nip).trim(),
          namaLengkap: String(item.namaLengkap).trim(),
          jenisKelamin: item.jenisKelamin === 'P' ? 'P' : 'L',
          email: String(item.email).trim().toLowerCase(),
          statusKepegawaian: item.statusKepegawaian || 'ASN',
          fotoUrl: '/src/assets/images/avatar_asn_male_1797327966813.jpg',
          sisaCutiTahunan: 12,
        })
        .onConflictDoNothing({ target: pegawai.nip });
      importedCount++;
    }

    await logAudit({
      user,
      aksi: 'IMPOR_EXCEL_PEGAWAI',
      modul: 'Master Data',
      detail: `Mengimpor ${importedCount} baris data pegawai melalui Excel.`,
      ipAddress: req.ip,
    });

    res.json({ importedCount });
  } catch (err) {
    console.error('Import pegawai error:', err);
    res.status(500).json({ error: 'Gagal mengimpor data pegawai.' });
  }
});

// --- Users & Roles ---
router.get('/users', requireAuth, requirePermission('master.read'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const userRows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(users).orderBy(users.id)
        : user.opdId
          ? await db.select().from(users).where(eq(users.opdId, user.opdId)).orderBy(users.id)
          : [];

    const roleRows = await db.select().from(roles).orderBy(roles.level);
    const opdRows = await db.select().from(opd);

    const sanitized = userRows.map((u) => {
      const matchedRole = roleRows.find((r) => r.id === u.roleId);
      return {
        id: u.id,
        email: u.email,
        username: u.username,
        namaTampilan: u.namaTampilan,
        roleId: u.roleId,
        roleSlug: matchedRole?.slug ?? '',
        roleName: matchedRole?.name ?? '-',
        opdId: u.opdId,
        opdNama: opdRows.find((o) => o.id === u.opdId)?.singkatan ?? 'Kabupaten',
        pegawaiId: u.pegawaiId,
        twoFactorEnabled: u.twoFactorEnabled,
        isActive: u.isActive,
        hasLocalPassword: Boolean(u.passwordHash),
        failedLoginAttempts: u.failedLoginAttempts,
        lockedUntil: u.lockedUntil,
        lastLoginAt: u.lastLoginAt,
      };
    });

    res.json({ users: sanitized, roles: roleRows });
  } catch (err) {
    console.error('Fetch users error:', err);
    res.status(500).json({ error: 'Gagal memuat akun pengguna.' });
  }
});

router.post('/users', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { email, username, namaTampilan, roleId, opdId, pegawaiId, password, twoFactorEnabled } = req.body;
    if (!email || !username || !namaTampilan || !roleId) {
      res.status(400).json({ error: 'Email, username, nama tampilan, dan role wajib diisi.' });
      return;
    }
    if (password && String(password).length < 8) {
      res.status(400).json({ error: 'Password minimal 8 karakter.' });
      return;
    }

    const [targetRole] = await db.select().from(roles).where(eq(roles.id, Number(roleId))).limit(1);
    if (!targetRole) {
      res.status(400).json({ error: 'Role tidak valid.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && targetRole.scope === 'kabupaten') {
      res.status(403).json({ error: 'Tidak berwenang membuat akun level Kabupaten.' });
      return;
    }

    const finalOpdId = user.roleScope === 'kabupaten' ? (opdId ? Number(opdId) : null) : user.opdId;
    const passwordHash = password ? await bcrypt.hash(String(password), 10) : null;

    const [created] = await db
      .insert(users)
      .values({
        email: String(email).trim().toLowerCase(),
        username: String(username).trim().toLowerCase(),
        namaTampilan: String(namaTampilan).trim(),
        passwordHash,
        roleId: targetRole.id,
        opdId: finalOpdId,
        pegawaiId: pegawaiId ? Number(pegawaiId) : null,
        twoFactorEnabled: Boolean(twoFactorEnabled),
        isActive: true,
      })
      .returning();

    await logAudit({
      user,
      aksi: 'BUAT_AKUN_PENGGUNA',
      modul: 'Master Data',
      targetId: created.id,
      detail: `Membuat akun ${created.email} dengan role ${targetRole.name}`,
      ipAddress: req.ip,
    });
    res.status(201).json({ id: created.id, email: created.email });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Gagal membuat akun pengguna. Email/username mungkin sudah digunakan.' });
  }
});

router.put('/users/:id', requireAuth, requirePermission('master.write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && existing.opdId !== user.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }

    const { roleId, isActive, twoFactorEnabled, password } = req.body;
    const updatePayload: Partial<typeof users.$inferInsert> = {};
    if (typeof isActive === 'boolean') updatePayload.isActive = isActive;
    if (typeof twoFactorEnabled === 'boolean') updatePayload.twoFactorEnabled = twoFactorEnabled;
    if (roleId && user.roleScope === 'kabupaten') updatePayload.roleId = Number(roleId);
    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 8) {
        res.status(400).json({ error: 'Password minimal 8 karakter.' });
        return;
      }
      updatePayload.passwordHash = await bcrypt.hash(password, 10);
      updatePayload.failedLoginAttempts = 0;
      updatePayload.lockedUntil = null;
    }

    await db.update(users).set(updatePayload).where(and(eq(users.id, id)));
    await logAudit({
      user,
      aksi: 'UBAH_AKUN_PENGGUNA',
      modul: 'Master Data',
      targetId: id,
      detail: `Memperbarui konfigurasi akun ${existing.email}`,
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Gagal memperbarui akun pengguna.' });
  }
});

// Super Administrator Kabupaten: Pengaturan Username & Password Pengguna
router.patch('/users/:id/credentials', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    if (user.roleSlug !== 'super_admin' || user.isPreviewMode) {
      res.status(403).json({
        error: 'Hanya Super Administrator Kabupaten yang berwenang mengatur username dan password pengguna.',
      });
      return;
    }

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID pengguna tidak valid.' });
      return;
    }

    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    const {
      username,
      password,
      namaTampilan,
      email,
      roleId,
      opdId,
      isActive,
      twoFactorEnabled,
      unlockAccount,
    } = req.body as {
      username?: string;
      password?: string;
      namaTampilan?: string;
      email?: string;
      roleId?: number | string;
      opdId?: number | string | null;
      isActive?: boolean;
      twoFactorEnabled?: boolean;
      unlockAccount?: boolean;
    };

    const updatePayload: Partial<typeof users.$inferInsert> = {};
    const changedFields: string[] = [];

    if (typeof username === 'string') {
      const cleanUsername = username.trim().toLowerCase();
      if (cleanUsername.length < 3 || cleanUsername.length > 100 || !/^[a-z0-9._@-]+$/.test(cleanUsername)) {
        res.status(400).json({
          error: 'Username minimal 3 karakter dan hanya boleh huruf, angka, titik (.), garis bawah (_), hubung (-), atau @.',
        });
        return;
      }
      if (cleanUsername !== existing.username.toLowerCase()) {
        const [dupUsername] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(sql`lower(${users.username}) = ${cleanUsername}`, ne(users.id, id)))
          .limit(1);
        if (dupUsername) {
          res.status(409).json({ error: `Username "${cleanUsername}" sudah digunakan oleh akun lain.` });
          return;
        }
        updatePayload.username = cleanUsername;
        changedFields.push('username');
      }
    }

    if (typeof email === 'string') {
      const cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Format email tidak valid.' });
        return;
      }
      if (cleanEmail !== existing.email.toLowerCase()) {
        const [dupEmail] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(sql`lower(${users.email}) = ${cleanEmail}`, ne(users.id, id)))
          .limit(1);
        if (dupEmail) {
          res.status(409).json({ error: `Email "${cleanEmail}" sudah terdaftar pada akun lain.` });
          return;
        }
        updatePayload.email = cleanEmail;
        changedFields.push('email');
      }
    }

    if (typeof namaTampilan === 'string' && namaTampilan.trim()) {
      const cleanNama = namaTampilan.trim();
      if (cleanNama !== existing.namaTampilan) {
        updatePayload.namaTampilan = cleanNama;
        changedFields.push('nama');
      }
    }

    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password baru harus antara 8 hingga 128 karakter.' });
        return;
      }
      updatePayload.passwordHash = await bcrypt.hash(password, 10);
      updatePayload.failedLoginAttempts = 0;
      updatePayload.lockedUntil = null;
      changedFields.push('password');
    }

    if (unlockAccount) {
      updatePayload.failedLoginAttempts = 0;
      updatePayload.lockedUntil = null;
      changedFields.push('buka kunci login');
    }

    if (typeof isActive === 'boolean' && isActive !== existing.isActive) {
      updatePayload.isActive = isActive;
      changedFields.push(isActive ? 'aktifkan akun' : 'nonaktifkan akun');
    }

    if (typeof twoFactorEnabled === 'boolean' && twoFactorEnabled !== existing.twoFactorEnabled) {
      updatePayload.twoFactorEnabled = twoFactorEnabled;
      changedFields.push(twoFactorEnabled ? 'aktifkan 2FA' : 'nonaktifkan 2FA');
    }

    if (roleId !== undefined && roleId !== null && roleId !== '') {
      const parsedRoleId = Number(roleId);
      const [targetRole] = await db.select().from(roles).where(eq(roles.id, parsedRoleId)).limit(1);
      if (!targetRole) {
        res.status(400).json({ error: 'Role pengguna tidak valid.' });
        return;
      }
      if (parsedRoleId !== existing.roleId) {
        updatePayload.roleId = parsedRoleId;
        changedFields.push(`role (${targetRole.name})`);
      }
    }

    if (opdId !== undefined) {
      const parsedOpdId = opdId === null || opdId === '' ? null : Number(opdId);
      if (parsedOpdId !== existing.opdId) {
        updatePayload.opdId = parsedOpdId;
        changedFields.push('OPD');
      }
    }

    if (Object.keys(updatePayload).length === 0) {
      res.json({ ok: true, message: 'Tidak ada perubahan yang diterapkan.' });
      return;
    }

    await db.update(users).set(updatePayload).where(eq(users.id, id));

    await logAudit({
      user,
      aksi: 'ATUR_KREDENSIAL_PENGGUNA',
      modul: 'Pengaturan Pengguna',
      targetId: id,
      detail: `Super Administrator memperbarui kredensial/akses akun ${existing.email} (${changedFields.join(', ')})`,
      ipAddress: req.ip,
    });

    res.json({
      ok: true,
      message: `Kredensial akun ${updatePayload.username ?? existing.username} berhasil diperbarui.`,
    });
  } catch (err) {
    console.error('Update user credentials error:', err);
    res.status(500).json({ error: 'Gagal memperbarui username dan password pengguna.' });
  }
});

export default router;
