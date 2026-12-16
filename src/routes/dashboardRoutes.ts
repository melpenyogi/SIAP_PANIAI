import { Router } from 'express';
import { and, desc, eq, isNull, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aktivitasKinerja,
  auditLogs,
  laporanKinerja,
  notifikasi,
  opd,
  payroll,
  pegawai,
  pengajuanCuti,
  pengajuanIzin,
  presensi,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

router.get('/summary', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const today = new Date().toISOString().slice(0, 10);
    const filterOpdId =
      user.roleScope === 'kabupaten'
        ? req.query.opdId
          ? Number(req.query.opdId)
          : null
        : user.opdId;

    const allOpds = await db.select().from(opd).orderBy(opd.kodeOpd);
    const allPegawai = filterOpdId
      ? await db.select().from(pegawai).where(eq(pegawai.opdId, filterOpdId))
      : await db.select().from(pegawai);

    const allPresensi = filterOpdId
      ? await db.select().from(presensi).where(eq(presensi.opdId, filterOpdId))
      : await db.select().from(presensi);

    const todayPresensi = allPresensi.filter((p) => p.tanggal === today);
    const activePegawai = allPegawai.filter((p) => p.statusAktif);

    const totalAsn = activePegawai.filter((p) => p.statusKepegawaian === 'ASN' || p.statusKepegawaian === 'PPPK').length;
    const totalNonAsn = activePegawai.filter((p) => p.statusKepegawaian === 'Non-ASN').length;

    const hadirCount = todayPresensi.filter((p) => p.statusKehadiran === 'Hadir').length;
    const terlambatCount = todayPresensi.filter((p) => p.statusKehadiran === 'Terlambat').length;
    const izinCount = todayPresensi.filter((p) => p.statusKehadiran === 'Izin').length;
    const sakitCount = todayPresensi.filter((p) => p.statusKehadiran === 'Sakit').length;
    const cutiCount = todayPresensi.filter((p) => p.statusKehadiran === 'Cuti').length;
    const recordedIds = new Set(todayPresensi.map((p) => p.pegawaiId));
    const tidakHadirCount = Math.max(0, activePegawai.length - recordedIds.size);

    const effectivePresent = hadirCount + terlambatCount;
    const persentaseKehadiran =
      activePegawai.length > 0 ? Math.round((effectivePresent / activePegawai.length) * 1000) / 10 : 0;

    const izinPending = filterOpdId
      ? await db.select().from(pengajuanIzin).where(eq(pengajuanIzin.opdId, filterOpdId))
      : await db.select().from(pengajuanIzin);
    const cutiPending = filterOpdId
      ? await db.select().from(pengajuanCuti).where(eq(pengajuanCuti.opdId, filterOpdId))
      : await db.select().from(pengajuanCuti);

    const pendingApprovals =
      izinPending.filter((i) => i.status.startsWith('Menunggu')).length +
      cutiPending.filter((c) => c.status.startsWith('Menunggu')).length;

    // 7-day trend
    const dailyTrend: Array<{ tanggal: string; hadir: number; terlambat: number; lainnya: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const tgl = d.toISOString().slice(0, 10);
      const rows = allPresensi.filter((p) => p.tanggal === tgl);
      dailyTrend.push({
        tanggal: tgl.slice(5),
        hadir: rows.filter((r) => r.statusKehadiran === 'Hadir').length,
        terlambat: rows.filter((r) => r.statusKehadiran === 'Terlambat').length,
        lainnya: rows.filter((r) => ['Izin', 'Sakit', 'Cuti'].includes(r.statusKehadiran)).length,
      });
    }

    // Per OPD attendance & employee distribution
    const opdBreakdown = allOpds.map((o) => {
      const pegOpd = allPegawai.filter((p) => p.opdId === o.id && p.statusAktif);
      const presToday = todayPresensi.filter((pr) => pr.opdId === o.id);
      const present = presToday.filter((pr) => pr.statusKehadiran === 'Hadir' || pr.statusKehadiran === 'Terlambat').length;
      return {
        id: o.id,
        singkatan: o.singkatan,
        namaOpd: o.namaOpd,
        totalPegawai: pegOpd.length,
        hadir: present,
        terlambat: presToday.filter((pr) => pr.statusKehadiran === 'Terlambat').length,
        persentase: pegOpd.length > 0 ? Math.round((present / pegOpd.length) * 100) : 0,
      };
    });

    // Kinerja & Payroll stats
    const kinerjaRows = filterOpdId
      ? await db.select().from(laporanKinerja).where(eq(laporanKinerja.opdId, filterOpdId))
      : await db.select().from(laporanKinerja);
    const aktivitasRows = filterOpdId
      ? await db.select().from(aktivitasKinerja).where(eq(aktivitasKinerja.opdId, filterOpdId))
      : await db.select().from(aktivitasKinerja);
    const payrollRows = filterOpdId
      ? await db.select().from(payroll).where(eq(payroll.opdId, filterOpdId))
      : await db.select().from(payroll);

    const recentAudit = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(8);

    // Self-service employee summary if pegawaiId linked
    let selfSummary = null;
    if (user.pegawaiId) {
      const myPeg = allPegawai.find((p) => p.id === user.pegawaiId) ||
        (await db.select().from(pegawai).where(eq(pegawai.id, user.pegawaiId)).limit(1))[0];
      const myPres = await db.select().from(presensi).where(eq(presensi.pegawaiId, user.pegawaiId));
      const myToday = myPres.find((p) => p.tanggal === today) ?? null;
      const monthPrefix = today.slice(0, 7);
      const monthPres = myPres.filter((p) => p.tanggal.startsWith(monthPrefix));
      const myAktivitas = await db.select().from(aktivitasKinerja).where(eq(aktivitasKinerja.pegawaiId, user.pegawaiId));

      selfSummary = {
        pegawai: myPeg ?? null,
        presensiHariIni: myToday,
        totalHadirBulanIni: monthPres.filter((p) => p.statusKehadiran === 'Hadir' || p.statusKehadiran === 'Terlambat').length,
        jumlahTerlambat: monthPres.filter((p) => p.statusKehadiran === 'Terlambat').length,
        sisaCuti: myPeg?.sisaCutiTahunan ?? 12,
        totalAktivitasKinerja: myAktivitas.length,
        aktivitasDisetujui: myAktivitas.filter((a) => a.statusVerifikasi === 'Disetujui').length,
      };
    }

    res.json({
      kpis: {
        totalOpd: filterOpdId ? 1 : allOpds.length,
        totalAsn,
        totalNonAsn,
        totalPegawaiAktif: activePegawai.length,
        hadirHariIni: hadirCount + terlambatCount,
        terlambatHariIni: terlambatCount,
        izinHariIni: izinCount,
        sakitHariIni: sakitCount,
        cutiHariIni: cutiCount,
        tidakHadirHariIni: tidakHadirCount,
        persentaseKehadiran,
        pendingApprovals,
      },
      charts: {
        dailyTrend,
        opdBreakdown,
        kinerjaTotalLaporan: kinerjaRows.length,
        aktivitasTotal: aktivitasRows.length,
        payrollSummary: payrollRows.map((pr) => ({
          kode: pr.kodePayroll,
          periode: `${pr.periodeBulan}/${pr.periodeTahun}`,
          bruto: Number(pr.totalBruto),
          netto: Number(pr.totalNetto),
          status: pr.status,
        })),
      },
      recentAudit,
      selfSummary,
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    res.status(500).json({ error: 'Gagal memuat ringkasan dashboard.' });
  }
});

router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(notifikasi).orderBy(desc(notifikasi.createdAt)).limit(30)
        : await db
            .select()
            .from(notifikasi)
            .where(or(eq(notifikasi.userId, user.id), and(user.opdId ? eq(notifikasi.opdId, user.opdId) : isNull(notifikasi.opdId))))
            .orderBy(desc(notifikasi.createdAt))
            .limit(30);

    res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ error: 'Gagal memuat notifikasi.' });
  }
});

router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'ID notifikasi tidak valid.' });
      return;
    }
    await db.update(notifikasi).set({ isRead: true }).where(eq(notifikasi.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark notification read error:', err);
    res.status(500).json({ error: 'Gagal memperbarui notifikasi.' });
  }
});

router.post('/notifications/mark-all-read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    if (user.roleScope === 'kabupaten') {
      await db.update(notifikasi).set({ isRead: true });
    } else {
      await db.update(notifikasi).set({ isRead: true }).where(eq(notifikasi.userId, user.id));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark all notifications read error:', err);
    res.status(500).json({ error: 'Gagal menandai semua notifikasi.' });
  }
});

export default router;
