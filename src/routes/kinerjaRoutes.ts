import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aktivitasKinerja,
  laporanKinerja,
  notifikasi,
  opd,
  pegawai,
  targetKinerja,
  verifikasiKinerja,
} from '../db/schema.ts';
import { logAudit, requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const filterOpd = req.query.opdId ? Number(req.query.opdId) : null;

    let targets =
      user.roleScope === 'kabupaten'
        ? await db.select().from(targetKinerja).orderBy(desc(targetKinerja.id))
        : user.roleScope === 'opd' && user.opdId
          ? await db.select().from(targetKinerja).where(eq(targetKinerja.opdId, user.opdId)).orderBy(desc(targetKinerja.id))
          : user.pegawaiId
            ? await db.select().from(targetKinerja).where(eq(targetKinerja.pegawaiId, user.pegawaiId))
            : [];

    let aktivitas =
      user.roleScope === 'kabupaten'
        ? await db.select().from(aktivitasKinerja).orderBy(desc(aktivitasKinerja.tanggal), desc(aktivitasKinerja.id))
        : user.roleScope === 'opd' && user.opdId
          ? await db
              .select()
              .from(aktivitasKinerja)
              .where(eq(aktivitasKinerja.opdId, user.opdId))
              .orderBy(desc(aktivitasKinerja.tanggal), desc(aktivitasKinerja.id))
          : user.pegawaiId
            ? await db
                .select()
                .from(aktivitasKinerja)
                .where(eq(aktivitasKinerja.pegawaiId, user.pegawaiId))
                .orderBy(desc(aktivitasKinerja.tanggal), desc(aktivitasKinerja.id))
            : [];

    let laporan =
      user.roleScope === 'kabupaten'
        ? await db.select().from(laporanKinerja).orderBy(desc(laporanKinerja.createdAt))
        : user.roleScope === 'opd' && user.opdId
          ? await db
              .select()
              .from(laporanKinerja)
              .where(eq(laporanKinerja.opdId, user.opdId))
              .orderBy(desc(laporanKinerja.createdAt))
          : user.pegawaiId
            ? await db
                .select()
                .from(laporanKinerja)
                .where(eq(laporanKinerja.pegawaiId, user.pegawaiId))
                .orderBy(desc(laporanKinerja.createdAt))
            : [];

    if (filterOpd && user.roleScope === 'kabupaten') {
      targets = targets.filter((t) => t.opdId === filterOpd);
      aktivitas = aktivitas.filter((a) => a.opdId === filterOpd);
      laporan = laporan.filter((l) => l.opdId === filterOpd);
    }

    const pegs = await db.select().from(pegawai);
    const opds = await db.select().from(opd);
    const verifs = await db.select().from(verifikasiKinerja);

    const mapName = (pegId: number, opdId: number) => ({
      pegawaiNama: pegs.find((p) => p.id === pegId)?.namaLengkap ?? '-',
      pegawaiNip: pegs.find((p) => p.id === pegId)?.nip ?? '-',
      opdSingkatan: opds.find((o) => o.id === opdId)?.singkatan ?? '-',
    });

    res.json({
      targets: targets.map((t) => ({ ...t, ...mapName(t.pegawaiId, t.opdId) })),
      aktivitas: aktivitas.map((a) => ({ ...a, ...mapName(a.pegawaiId, a.opdId) })),
      laporan: laporan.map((l) => ({
        ...l,
        ...mapName(l.pegawaiId, l.opdId),
        verifikasi: verifs.find((v) => v.laporanKinerjaId === l.id) ?? null,
      })),
    });
  } catch (err) {
    console.error('Fetch kinerja error:', err);
    res.status(500).json({ error: 'Gagal memuat data kinerja.' });
  }
});

router.post('/target', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const pegId = req.body.pegawaiId && user.roleScope !== 'self' ? Number(req.body.pegawaiId) : user.pegawaiId;
    if (!pegId) {
      res.status(400).json({ error: 'Pegawai belum terhubung.' });
      return;
    }
    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, pegId)).limit(1);
    if (!peg) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }
    const { tahun, periode, judulSkp, indikatorKinerja, targetKuantitas, satuan, bobotPersen } = req.body;
    if (!judulSkp || !indikatorKinerja) {
      res.status(400).json({ error: 'Judul SKP dan indikator kinerja wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(targetKinerja)
      .values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        tahun: Number(tahun) || 2026,
        periode: periode || 'Tahunan',
        judulSkp,
        indikatorKinerja,
        targetKuantitas: Number(targetKuantitas) || 12,
        satuan: satuan || 'Laporan',
        bobotPersen: Number(bobotPersen) || 100,
      })
      .returning();

    res.status(201).json({ target: created });
  } catch (err) {
    console.error('Create target SKP error:', err);
    res.status(500).json({ error: 'Gagal menyimpan target SKP.' });
  }
});

router.post('/aktivitas', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const pegId = req.body.pegawaiId && user.roleScope !== 'self' ? Number(req.body.pegawaiId) : user.pegawaiId;
    if (!pegId) {
      res.status(400).json({ error: 'Pegawai belum terhubung pada akun ini.' });
      return;
    }
    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, pegId)).limit(1);
    if (!peg) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }
    const { targetKinerjaId, tanggal, judulAktivitas, deskripsi, targetHarian, realisasiHarian, durasiMenit, buktiNama } =
      req.body;
    if (!judulAktivitas || !deskripsi) {
      res.status(400).json({ error: 'Judul aktivitas dan deskripsi pekerjaan wajib diisi.' });
      return;
    }

    const [created] = await db
      .insert(aktivitasKinerja)
      .values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        targetKinerjaId: targetKinerjaId ? Number(targetKinerjaId) : null,
        tanggal: tanggal || new Date().toISOString().slice(0, 10),
        judulAktivitas,
        deskripsi,
        targetHarian: targetHarian || '1 Output',
        realisasiHarian: realisasiHarian || '100% Selesai',
        durasiMenit: Number(durasiMenit) || 120,
        buktiNama: buktiNama || null,
        statusVerifikasi: 'Menunggu',
      })
      .returning();

    await db.insert(notifikasi).values({
      opdId: peg.opdId,
      kategori: 'Kinerja',
      judul: 'Aktivitas Kinerja Menunggu Verifikasi',
      pesan: `${peg.namaLengkap} menginput aktivitas harian "${judulAktivitas}".`,
      tautan: 'kinerja',
    });

    await logAudit({
      user,
      aksi: 'INPUT_AKTIVITAS_KINERJA',
      modul: 'Kinerja',
      targetId: created.id,
      detail: `${peg.namaLengkap} mencatat aktivitas "${judulAktivitas}" (${created.durasiMenit} menit)`,
      ipAddress: req.ip,
    });
    res.status(201).json({ aktivitas: created });
  } catch (err) {
    console.error('Create aktivitas error:', err);
    res.status(500).json({ error: 'Gagal menyimpan aktivitas kinerja.' });
  }
});

router.patch('/aktivitas/:id/verify', requireAuth, requirePermission('kinerja.verify'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [row] = await db.select().from(aktivitasKinerja).where(eq(aktivitasKinerja.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Aktivitas kinerja tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && row.opdId !== user.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }
    const { statusVerifikasi, catatanAtasan } = req.body;
    const [updated] = await db
      .update(aktivitasKinerja)
      .set({
        statusVerifikasi: statusVerifikasi || 'Disetujui',
        catatanAtasan: catatanAtasan || null,
        diverifikasiOleh: user.namaTampilan,
      })
      .where(eq(aktivitasKinerja.id, id))
      .returning();

    await logAudit({
      user,
      aksi: 'VERIFIKASI_AKTIVITAS_KINERJA',
      modul: 'Kinerja',
      targetId: id,
      detail: `Aktivitas kinerja #${id} diberi status ${updated.statusVerifikasi}`,
      ipAddress: req.ip,
    });
    res.json({ aktivitas: updated });
  } catch (err) {
    console.error('Verify aktivitas error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi aktivitas.' });
  }
});

router.post('/laporan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const pegId = req.body.pegawaiId && user.roleScope !== 'self' ? Number(req.body.pegawaiId) : user.pegawaiId;
    if (!pegId) {
      res.status(400).json({ error: 'Pegawai belum terhubung.' });
      return;
    }
    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, pegId)).limit(1);
    if (!peg) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }

    const { jenisLaporan, periode, ringkasan, capaianPersen } = req.body;
    const myActs = await db.select().from(aktivitasKinerja).where(eq(aktivitasKinerja.pegawaiId, peg.id));
    const totalDurasi = myActs.reduce((acc, a) => acc + a.durasiMenit, 0);

    const [created] = await db
      .insert(laporanKinerja)
      .values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        jenisLaporan: jenisLaporan || 'Bulanan',
        periode: periode || new Date().toISOString().slice(0, 7),
        totalAktivitas: myActs.length,
        totalDurasiMenit: totalDurasi,
        capaianPersen: String(Number(capaianPersen) || 95),
        ringkasan: ringkasan || 'Laporan capaian realisasi kinerja periodik.',
        status: 'Dikirim',
      })
      .returning();

    res.status(201).json({ laporan: created });
  } catch (err) {
    console.error('Create laporan kinerja error:', err);
    res.status(500).json({ error: 'Gagal mengirim laporan kinerja.' });
  }
});

router.patch('/laporan/:id/verify', requireAuth, requirePermission('kinerja.verify'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [row] = await db.select().from(laporanKinerja).where(eq(laporanKinerja.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Laporan kinerja tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && row.opdId !== user.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }

    const { statusKeputusan, nilaiKinerja, catatanEvaluasi } = req.body;
    await db
      .update(laporanKinerja)
      .set({ status: statusKeputusan === 'Disetujui' ? 'Disetujui' : 'Diverifikasi' })
      .where(eq(laporanKinerja.id, id));

    const [verif] = await db
      .insert(verifikasiKinerja)
      .values({
        laporanKinerjaId: id,
        verifikatorNama: user.namaTampilan,
        statusKeputusan: statusKeputusan || 'Disetujui',
        nilaiKinerja: Number(nilaiKinerja) || 90,
        catatanEvaluasi: catatanEvaluasi || null,
      })
      .returning();

    await logAudit({
      user,
      aksi: 'EVALUASI_LAPORAN_KINERJA',
      modul: 'Kinerja',
      targetId: id,
      detail: `Evaluasi laporan kinerja #${id}: ${verif.statusKeputusan} (Nilai: ${verif.nilaiKinerja})`,
      ipAddress: req.ip,
    });
    res.json({ verifikasi: verif });
  } catch (err) {
    console.error('Verify laporan kinerja error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi laporan kinerja.' });
  }
});

export default router;
