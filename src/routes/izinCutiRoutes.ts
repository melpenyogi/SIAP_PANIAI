import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { notifikasi, opd, pegawai, pengajuanCuti, pengajuanIzin, presensi } from '../db/schema.ts';
import { logAudit, requireAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

function calcDays(start: string, end: string): number {
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diff);
}

// --- IZIN & SAKIT ---
router.get('/izin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(pengajuanIzin).orderBy(desc(pengajuanIzin.createdAt))
        : user.roleScope === 'opd' && user.opdId
          ? await db.select().from(pengajuanIzin).where(eq(pengajuanIzin.opdId, user.opdId)).orderBy(desc(pengajuanIzin.createdAt))
          : user.pegawaiId
            ? await db.select().from(pengajuanIzin).where(eq(pengajuanIzin.pegawaiId, user.pegawaiId)).orderBy(desc(pengajuanIzin.createdAt))
            : [];

    const pegs = await db.select().from(pegawai);
    const opds = await db.select().from(opd);

    res.json({
      izin: rows.map((r) => ({
        ...r,
        pegawaiNama: pegs.find((p) => p.id === r.pegawaiId)?.namaLengkap ?? '-',
        pegawaiNip: pegs.find((p) => p.id === r.pegawaiId)?.nip ?? '-',
        opdSingkatan: opds.find((o) => o.id === r.opdId)?.singkatan ?? '-',
      })),
    });
  } catch (err) {
    console.error('Fetch izin error:', err);
    res.status(500).json({ error: 'Gagal memuat pengajuan izin.' });
  }
});

router.post('/izin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const pegId = req.body.pegawaiId && user.roleScope !== 'self' ? Number(req.body.pegawaiId) : user.pegawaiId;
    if (!pegId) {
      res.status(400).json({ error: 'Pegawai belum terhubung pada akun ini.' });
      return;
    }
    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, pegId)).limit(1);
    if (!peg) {
      res.status(404).json({ error: 'Data pegawai tidak ditemukan.' });
      return;
    }
    const { jenisIzin, tanggalMulai, tanggalSelesai, alasan, lampiranNama } = req.body;
    if (!jenisIzin || !tanggalMulai || !tanggalSelesai || !alasan) {
      res.status(400).json({ error: 'Semua kolom pengajuan izin wajib diisi.' });
      return;
    }

    const jumlahHari = calcDays(tanggalMulai, tanggalSelesai);
    const [created] = await db
      .insert(pengajuanIzin)
      .values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        jenisIzin,
        tanggalMulai,
        tanggalSelesai,
        jumlahHari,
        alasan,
        lampiranNama: lampiranNama || null,
        status: 'Menunggu Atasan',
      })
      .returning();

    await db.insert(notifikasi).values({
      opdId: peg.opdId,
      kategori: 'Izin/Cuti',
      judul: `Pengajuan ${jenisIzin} Baru`,
      pesan: `${peg.namaLengkap} mengajukan ${jenisIzin} (${jumlahHari} hari) mulai ${tanggalMulai}.`,
      tautan: 'izin_cuti',
    });

    await logAudit({
      user,
      aksi: 'AJUKAN_IZIN',
      modul: 'Izin & Cuti',
      targetId: created.id,
      detail: `${peg.namaLengkap} mengajukan ${jenisIzin} (${tanggalMulai} s.d. ${tanggalSelesai})`,
      ipAddress: req.ip,
    });
    res.status(201).json({ izin: created });
  } catch (err) {
    console.error('Create izin error:', err);
    res.status(500).json({ error: 'Gagal mengirim pengajuan izin.' });
  }
});

router.patch('/izin/:id/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const canVerifyAtasan = user.roleSlug === 'super_admin' || user.permissions.includes('izin_cuti.verify_atasan');
    const canApproveOpd = user.roleSlug === 'super_admin' || user.permissions.includes('izin_cuti.approve_opd');
    if (!canVerifyAtasan && !canApproveOpd) {
      res.status(403).json({ error: 'Tidak memiliki kewenangan persetujuan.' });
      return;
    }

    const [row] = await db.select().from(pengajuanIzin).where(eq(pengajuanIzin.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Pengajuan izin tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && row.opdId !== user.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }

    const { aksi, catatan } = req.body as { aksi: 'verifikasi_atasan' | 'setujui' | 'tolak'; catatan?: string };
    let nextStatus = row.status;
    const updates: Partial<typeof pengajuanIzin.$inferInsert> = {
      catatanPersetujuan: catatan ?? row.catatanPersetujuan,
    };

    if (aksi === 'tolak') {
      nextStatus = 'Ditolak';
    } else if (aksi === 'verifikasi_atasan') {
      nextStatus = 'Menunggu OPD';
      updates.verifikasiAtasanOleh = user.namaTampilan;
    } else if (aksi === 'setujui') {
      if (!canApproveOpd) {
        res.status(403).json({ error: 'Diperlukan kewenangan Administrator / Pejabat OPD untuk persetujuan final.' });
        return;
      }
      nextStatus = 'Disetujui';
      if (!row.verifikasiAtasanOleh) updates.verifikasiAtasanOleh = user.namaTampilan;
      updates.persetujuanOpdOleh = user.namaTampilan;

      // Sync to presensi
      await db.insert(presensi).values({
        pegawaiId: row.pegawaiId,
        opdId: row.opdId,
        tanggal: row.tanggalMulai,
        statusKehadiran: row.jenisIzin === 'Sakit' ? 'Sakit' : 'Izin',
        sumberPresensi: 'Persetujuan Izin',
        catatan: `${row.jenisIzin}: ${row.alasan}`,
      });
    }

    updates.status = nextStatus;
    const [updated] = await db.update(pengajuanIzin).set(updates).where(eq(pengajuanIzin.id, id)).returning();

    await logAudit({
      user,
      aksi: `IZIN_${nextStatus.toUpperCase()}`,
      modul: 'Izin & Cuti',
      targetId: id,
      detail: `Status pengajuan izin #${id} diubah menjadi ${nextStatus}`,
      ipAddress: req.ip,
    });
    res.json({ izin: updated });
  } catch (err) {
    console.error('Update izin status error:', err);
    res.status(500).json({ error: 'Gagal memproses persetujuan izin.' });
  }
});

// --- CUTI ---
router.get('/cuti', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(pengajuanCuti).orderBy(desc(pengajuanCuti.createdAt))
        : user.roleScope === 'opd' && user.opdId
          ? await db.select().from(pengajuanCuti).where(eq(pengajuanCuti.opdId, user.opdId)).orderBy(desc(pengajuanCuti.createdAt))
          : user.pegawaiId
            ? await db.select().from(pengajuanCuti).where(eq(pengajuanCuti.pegawaiId, user.pegawaiId)).orderBy(desc(pengajuanCuti.createdAt))
            : [];

    const pegs = await db.select().from(pegawai);
    const opds = await db.select().from(opd);

    res.json({
      cuti: rows.map((r) => ({
        ...r,
        pegawaiNama: pegs.find((p) => p.id === r.pegawaiId)?.namaLengkap ?? '-',
        pegawaiNip: pegs.find((p) => p.id === r.pegawaiId)?.nip ?? '-',
        sisaCuti: pegs.find((p) => p.id === r.pegawaiId)?.sisaCutiTahunan ?? 12,
        opdSingkatan: opds.find((o) => o.id === r.opdId)?.singkatan ?? '-',
      })),
    });
  } catch (err) {
    console.error('Fetch cuti error:', err);
    res.status(500).json({ error: 'Gagal memuat pengajuan cuti.' });
  }
});

router.post('/cuti', requireAuth, async (req: AuthRequest, res) => {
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
    const { jenisCuti, tanggalMulai, tanggalSelesai, alasan, alamatSelamaCuti, lampiranNama } = req.body;
    if (!jenisCuti || !tanggalMulai || !tanggalSelesai || !alasan) {
      res.status(400).json({ error: 'Jenis cuti, tanggal, dan alasan wajib diisi.' });
      return;
    }
    const jumlahHari = calcDays(tanggalMulai, tanggalSelesai);
    if (jenisCuti === 'Cuti Tahunan' && jumlahHari > peg.sisaCutiTahunan) {
      res.status(400).json({ error: `Sisa cuti tahunan tidak mencukupi (tersisa ${peg.sisaCutiTahunan} hari).` });
      return;
    }

    const [created] = await db
      .insert(pengajuanCuti)
      .values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        jenisCuti,
        tanggalMulai,
        tanggalSelesai,
        jumlahHari,
        alasan,
        alamatSelamaCuti: alamatSelamaCuti || null,
        lampiranNama: lampiranNama || null,
        status: 'Menunggu Atasan',
      })
      .returning();

    await db.insert(notifikasi).values({
      opdId: peg.opdId,
      kategori: 'Izin/Cuti',
      judul: `Pengajuan ${jenisCuti} Baru`,
      pesan: `${peg.namaLengkap} mengajukan ${jenisCuti} (${jumlahHari} hari) menunggu verifikasi atasan.`,
      tautan: 'izin_cuti',
    });

    await logAudit({
      user,
      aksi: 'AJUKAN_CUTI',
      modul: 'Izin & Cuti',
      targetId: created.id,
      detail: `${peg.namaLengkap} mengajukan ${jenisCuti} (${jumlahHari} hari)`,
      ipAddress: req.ip,
    });
    res.status(201).json({ cuti: created });
  } catch (err) {
    console.error('Create cuti error:', err);
    res.status(500).json({ error: 'Gagal mengirim pengajuan cuti.' });
  }
});

router.patch('/cuti/:id/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const canVerify = user.roleSlug === 'super_admin' || user.permissions.includes('izin_cuti.verify_atasan');
    const canApprove = user.roleSlug === 'super_admin' || user.permissions.includes('izin_cuti.approve_opd');
    if (!canVerify && !canApprove) {
      res.status(403).json({ error: 'Tidak memiliki kewenangan persetujuan cuti.' });
      return;
    }

    const [row] = await db.select().from(pengajuanCuti).where(eq(pengajuanCuti.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Pengajuan cuti tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && row.opdId !== user.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }

    const { aksi, catatan } = req.body as {
      aksi: 'verifikasi_atasan' | 'verifikasi_opd' | 'setujui' | 'tolak';
      catatan?: string;
    };
    const updates: Partial<typeof pengajuanCuti.$inferInsert> = {
      catatanPersetujuan: catatan ?? row.catatanPersetujuan,
    };
    let nextStatus = row.status;

    if (aksi === 'tolak') {
      nextStatus = 'Ditolak';
    } else if (aksi === 'verifikasi_atasan') {
      nextStatus = 'Menunggu OPD';
      updates.verifikasiAtasanOleh = user.namaTampilan;
    } else if (aksi === 'verifikasi_opd') {
      nextStatus = 'Menunggu Pejabat';
      updates.verifikasiOpdOleh = user.namaTampilan;
    } else if (aksi === 'setujui') {
      if (!canApprove) {
        res.status(403).json({ error: 'Diperlukan kewenangan Pejabat Berwenang / Kepala OPD.' });
        return;
      }
      nextStatus = 'Disetujui';
      if (!row.verifikasiAtasanOleh) updates.verifikasiAtasanOleh = user.namaTampilan;
      if (!row.verifikasiOpdOleh) updates.verifikasiOpdOleh = user.namaTampilan;
      updates.persetujuanPejabatOleh = user.namaTampilan;

      if (row.jenisCuti === 'Cuti Tahunan') {
        const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, row.pegawaiId)).limit(1);
        if (peg) {
          await db
            .update(pegawai)
            .set({ sisaCutiTahunan: Math.max(0, peg.sisaCutiTahunan - row.jumlahHari) })
            .where(eq(pegawai.id, peg.id));
        }
      }

      await db.insert(presensi).values({
        pegawaiId: row.pegawaiId,
        opdId: row.opdId,
        tanggal: row.tanggalMulai,
        statusKehadiran: 'Cuti',
        sumberPresensi: 'Persetujuan Cuti',
        catatan: `${row.jenisCuti}: ${row.alasan}`,
      });
    }

    updates.status = nextStatus;
    const [updated] = await db.update(pengajuanCuti).set(updates).where(eq(pengajuanCuti.id, id)).returning();

    await logAudit({
      user,
      aksi: `CUTI_${nextStatus.toUpperCase()}`,
      modul: 'Izin & Cuti',
      targetId: id,
      detail: `Status pengajuan cuti #${id} diubah menjadi ${nextStatus}`,
      ipAddress: req.ip,
    });
    res.json({ cuti: updated });
  } catch (err) {
    console.error('Update cuti status error:', err);
    res.status(500).json({ error: 'Gagal memproses persetujuan cuti.' });
  }
});

export default router;
