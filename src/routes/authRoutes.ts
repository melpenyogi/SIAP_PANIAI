import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { ensureSeedData } from '../db/seed.ts';
import { notifikasi, opd, pegawai, roles, users } from '../db/schema.ts';
import { logAudit, requireAuth, signLocalToken, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

// Check bootstrap / first-run admin setup status (no sensitive data leaked)
router.get('/bootstrap-status', async (_req, res) => {
  try {
    await ensureSeedData();
    const [adminUser] = await db
      .select({ id: users.id, hasPassword: sql<boolean>`(${users.passwordHash} is not null)` })
      .from(users)
      .where(eq(users.email, 'melpenyogi2019@gmail.com'))
      .limit(1);

    res.json({
      adminClaimed: adminUser?.hasPassword ?? false,
      instansi: 'Pemerintah Kabupaten Paniai',
      provinsi: 'Provinsi Papua Tengah',
    });
  } catch (err) {
    console.error('Bootstrap status failed:', err);
    res.status(500).json({ error: 'Gagal memeriksa status sistem.' });
  }
});

// First-run password claim for initial Super Admin (locks permanently once password is set)
router.post('/claim-password', async (req, res) => {
  try {
    await ensureSeedData();
    const { password } = req.body as { password?: string };
    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      return;
    }

    const [adminUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'melpenyogi2019@gmail.com'))
      .limit(1);

    if (!adminUser) {
      res.status(404).json({ error: 'Akun Super Administrator awal belum tersedia.' });
      return;
    }

    if (adminUser.passwordHash) {
      res.status(409).json({ error: 'Kata sandi awal sudah diklaim. Silakan login seperti biasa.' });
      return;
    }

    const hash = await bcrypt.hash(password, 10);
    await db
      .update(users)
      .set({ passwordHash: hash, lastLoginAt: new Date(), failedLoginAttempts: 0 })
      .where(eq(users.id, adminUser.id));

    const token = signLocalToken(adminUser.id, adminUser.email);
    await logAudit({
      user: undefined,
      aksi: 'KLAIM_PASSWORD_AWAL',
      modul: 'Autentikasi',
      targetId: adminUser.id,
      detail: 'Aktivasi kata sandi awal Super Administrator Kabupaten Paniai.',
      ipAddress: req.ip,
    });

    res.json({ token, message: 'Aktivasi kata sandi Super Administrator berhasil.' });
  } catch (err) {
    console.error('Claim password failed:', err);
    res.status(500).json({ error: 'Gagal mengaktifkan kata sandi.' });
  }
});

// Username / Email / NIP + Password Login
router.post('/login', async (req, res) => {
  try {
    await ensureSeedData();
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    if (!identifier || !password) {
      res.status(400).json({ error: 'Username/Email/NIP dan password wajib diisi.' });
      return;
    }

    const cleanId = identifier.trim().toLowerCase();
    const allMatched = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${cleanId} OR lower(${users.username}) = ${cleanId}`)
      .limit(1);

    const userRow = allMatched[0];
    if (!userRow) {
      res.status(401).json({ error: 'Kredensial tidak ditemukan.' });
      return;
    }

    if (!userRow.isActive) {
      res.status(403).json({ error: 'Akun dinonaktifkan oleh administrator.' });
      return;
    }

    if (userRow.lockedUntil && new Date(userRow.lockedUntil) > new Date()) {
      res.status(429).json({ error: 'Akun dikunci sementara karena percobaan login berulang. Coba beberapa menit lagi.' });
      return;
    }

    if (!userRow.passwordHash) {
      res.status(401).json({
        error: 'Akun ini menggunakan Google Sign-In atau password lokal belum diatur oleh Administrator.',
      });
      return;
    }

    const valid = await bcrypt.compare(password, userRow.passwordHash);
    if (!valid) {
      const attempts = userRow.failedLoginAttempts + 1;
      const lockUntil = attempts >= 5 ? new Date(Date.now() + 10 * 60 * 1000) : null;
      await db
        .update(users)
        .set({ failedLoginAttempts: attempts, lockedUntil: lockUntil })
        .where(eq(users.id, userRow.id));

      if (attempts >= 3) {
        await db.insert(notifikasi).values({
          userId: userRow.id,
          opdId: userRow.opdId,
          kategori: 'Keamanan',
          judul: 'Percobaan Login Gagal Berulang',
          pesan: `Terdeteksi ${attempts} percobaan login gagal pada akun ${userRow.email}.`,
          tautan: 'sistem',
        });
      }

      res.status(401).json({ error: 'Password tidak sesuai.' });
      return;
    }

    await db
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() })
      .where(eq(users.id, userRow.id));

    const token = signLocalToken(userRow.id, userRow.email);
    await logAudit({
      user: undefined,
      aksi: 'LOGIN_BERHASIL',
      modul: 'Autentikasi',
      targetId: userRow.id,
      detail: `Login lokal berhasil oleh ${userRow.email}.`,
      ipAddress: req.ip,
    });

    res.json({ token });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat memproses login.' });
  }
});

// Forgot password request
router.post('/forgot-password', async (req, res) => {
  try {
    await ensureSeedData();
    const { identifier } = req.body as { identifier?: string };
    if (!identifier || !identifier.trim()) {
      res.status(400).json({ error: 'Masukkan email atau NIP Anda.' });
      return;
    }
    await logAudit({
      user: undefined,
      aksi: 'PERMINTAAN_RESET_PASSWORD',
      modul: 'Autentikasi',
      detail: `Permintaan reset password diajukan untuk identitas: ${identifier.trim()}`,
      ipAddress: req.ip,
    });
    res.json({
      message: 'Permintaan reset password telah dicatat dan diteruskan ke Administrator BKPSDM / OPD Anda.',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Gagal mencatat permintaan reset password.' });
  }
});

// Current authenticated user context
router.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    let pegawaiDetail = null;
    if (authUser.pegawaiId) {
      const [p] = await db.select().from(pegawai).where(eq(pegawai.id, authUser.pegawaiId)).limit(1);
      pegawaiDetail = p ?? null;
    }

    const opdList = await db.select().from(opd).orderBy(opd.kodeOpd);
    const roleList = await db.select().from(roles).orderBy(roles.level);

    res.json({
      user: authUser,
      pegawai: pegawaiDetail,
      opds: opdList,
      roles: roleList,
    });
  } catch (err) {
    console.error('Fetch me error:', err);
    res.status(500).json({ error: 'Gagal memuat sesi pengguna.' });
  }
});

export default router;
