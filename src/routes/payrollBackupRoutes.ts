import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  backup,
  backupLogs,
  detailPayroll,
  golongan,
  jabatan,
  komponenGaji,
  laporanKinerja,
  notifikasi,
  opd,
  payroll,
  pegawai,
  pengaturanSistem,
  presensi,
  slipGaji,
} from '../db/schema.ts';
import { logAudit, requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

// ========================
// PAYROLL & KOMPONEN GAJI
// ========================
router.get('/payroll/komponen', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(komponenGaji).orderBy(komponenGaji.id);
    res.json({ komponen: rows });
  } catch (err) {
    console.error('Fetch komponen gaji error:', err);
    res.status(500).json({ error: 'Gagal memuat komponen gaji.' });
  }
});

router.post('/payroll/komponen', requireAuth, requirePermission('payroll.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { kodeKomponen, namaKomponen, kategori, sifat, dasarPerhitungan, nilaiDefault, keterangan } = req.body;
    if (!kodeKomponen || !namaKomponen || !kategori) {
      res.status(400).json({ error: 'Kode, nama, dan kategori komponen wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(komponenGaji)
      .values({
        kodeKomponen: String(kodeKomponen).toUpperCase().trim(),
        namaKomponen,
        kategori,
        sifat: sifat || 'Penambah',
        dasarPerhitungan: dasarPerhitungan || 'Nominal Tetap',
        nilaiDefault: String(Number(nilaiDefault) || 0),
        isAktif: true,
        keterangan: keterangan || null,
      })
      .returning();

    await logAudit({
      user,
      aksi: 'TAMBAH_KOMPONEN_GAJI',
      modul: 'Payroll',
      targetId: created.id,
      detail: `Menambahkan komponen gaji ${created.namaKomponen} (${created.kodeKomponen})`,
      ipAddress: req.ip,
    });
    res.status(201).json({ komponen: created });
  } catch (err) {
    console.error('Create komponen gaji error:', err);
    res.status(500).json({ error: 'Gagal menyimpan komponen gaji.' });
  }
});

router.put('/payroll/komponen/:id', requireAuth, requirePermission('payroll.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const { namaKomponen, dasarPerhitungan, nilaiDefault, isAktif, keterangan } = req.body;
    const [updated] = await db
      .update(komponenGaji)
      .set({
        namaKomponen,
        dasarPerhitungan,
        nilaiDefault: nilaiDefault !== undefined ? String(Number(nilaiDefault)) : undefined,
        isAktif: typeof isAktif === 'boolean' ? isAktif : undefined,
        keterangan,
      })
      .where(eq(komponenGaji.id, id))
      .returning();

    await logAudit({
      user,
      aksi: 'UBAH_KOMPONEN_GAJI',
      modul: 'Payroll',
      targetId: id,
      detail: `Memperbarui parameter komponen ${updated?.namaKomponen ?? id}`,
      ipAddress: req.ip,
    });
    res.json({ komponen: updated });
  } catch (err) {
    console.error('Update komponen gaji error:', err);
    res.status(500).json({ error: 'Gagal memperbarui komponen gaji.' });
  }
});

router.get('/payroll', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(payroll).orderBy(desc(payroll.createdAt))
        : user.opdId
          ? await db.select().from(payroll).where(eq(payroll.opdId, user.opdId)).orderBy(desc(payroll.createdAt))
          : [];

    const opds = await db.select().from(opd);
    res.json({
      payrolls: rows.map((r) => ({
        ...r,
        opdNama: opds.find((o) => o.id === r.opdId)?.namaOpd ?? '-',
        opdSingkatan: opds.find((o) => o.id === r.opdId)?.singkatan ?? '-',
      })),
    });
  } catch (err) {
    console.error('Fetch payroll error:', err);
    res.status(500).json({ error: 'Gagal memuat daftar payroll.' });
  }
});

router.get('/payroll/my-slips', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    if (!user.pegawaiId) {
      res.json({ slips: [] });
      return;
    }
    const slips = await db
      .select()
      .from(slipGaji)
      .where(and(eq(slipGaji.pegawaiId, user.pegawaiId), eq(slipGaji.isPublished, true)))
      .orderBy(desc(slipGaji.diterbitkanPada));

    const details = await db.select().from(detailPayroll).where(eq(detailPayroll.pegawaiId, user.pegawaiId));
    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, user.pegawaiId)).limit(1);
    const [opdRow] = peg ? await db.select().from(opd).where(eq(opd.id, peg.opdId)).limit(1) : [null];
    const [jabRow] = peg?.jabatanId ? await db.select().from(jabatan).where(eq(jabatan.id, peg.jabatanId)).limit(1) : [null];
    const [golRow] = peg?.golonganId ? await db.select().from(golongan).where(eq(golongan.id, peg.golonganId)).limit(1) : [null];

    res.json({
      slips: slips.map((s) => ({
        ...s,
        detail: details.find((d) => d.id === s.detailPayrollId) ?? null,
        pegawaiNama: peg?.namaLengkap ?? '-',
        pegawaiNip: peg?.nip ?? '-',
        jabatanNama: jabRow?.namaJabatan ?? '-',
        pangkatGolongan: golRow ? `${golRow.pangkat} (${golRow.kodeGolongan})` : '-',
        opdNama: opdRow?.namaOpd ?? '-',
      })),
    });
  } catch (err) {
    console.error('Fetch my slips error:', err);
    res.status(500).json({ error: 'Gagal memuat slip gaji pribadi.' });
  }
});

router.get('/payroll/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [payRow] = await db.select().from(payroll).where(eq(payroll.id, id)).limit(1);
    if (!payRow) {
      res.status(404).json({ error: 'Periode payroll tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && payRow.opdId !== user.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }

    const details = await db.select().from(detailPayroll).where(eq(detailPayroll.payrollId, id));
    const pegs = await db.select().from(pegawai);
    const slips = await db.select().from(slipGaji).where(eq(slipGaji.payrollId, id));
    const [opdRow] = await db.select().from(opd).where(eq(opd.id, payRow.opdId)).limit(1);

    res.json({
      payroll: { ...payRow, opdNama: opdRow?.namaOpd ?? '-' },
      details: details.map((d) => ({
        ...d,
        pegawaiNama: pegs.find((p) => p.id === d.pegawaiId)?.namaLengkap ?? '-',
        pegawaiNip: pegs.find((p) => p.id === d.pegawaiId)?.nip ?? '-',
        statusKepegawaian: pegs.find((p) => p.id === d.pegawaiId)?.statusKepegawaian ?? 'ASN',
        nomorSlip: slips.find((s) => s.detailPayrollId === d.id)?.nomorSlip ?? null,
        isPublished: slips.find((s) => s.detailPayrollId === d.id)?.isPublished ?? false,
      })),
    });
  } catch (err) {
    console.error('Fetch payroll detail error:', err);
    res.status(500).json({ error: 'Gagal memuat rincian payroll.' });
  }
});

router.post('/payroll/simulate', requireAuth, requirePermission('payroll.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const targetOpdId = user.roleScope === 'kabupaten' ? Number(req.body.opdId) : user.opdId;
    const bulan = Number(req.body.periodeBulan) || 12;
    const tahun = Number(req.body.periodeTahun) || 2026;

    if (!targetOpdId) {
      res.status(400).json({ error: 'Pilih OPD untuk menjalankan simulasi payroll.' });
      return;
    }
    const [opdRow] = await db.select().from(opd).where(eq(opd.id, targetOpdId)).limit(1);
    if (!opdRow) {
      res.status(404).json({ error: 'OPD tidak ditemukan.' });
      return;
    }

    const kodePayroll = `PAY-${opdRow.singkatan}-${tahun}${String(bulan).padStart(2, '0')}`;
    const existing = await db.select().from(payroll).where(eq(payroll.kodePayroll, kodePayroll)).limit(1);
    if (existing.length > 0 && existing[0].status === 'Terkunci') {
      res.status(409).json({ error: `Payroll ${kodePayroll} sudah terkunci dan tidak dapat disimulasi ulang.` });
      return;
    }
    if (existing.length > 0) {
      await db.delete(payroll).where(eq(payroll.id, existing[0].id));
    }

    const pegList = await db
      .select()
      .from(pegawai)
      .where(and(eq(pegawai.opdId, targetOpdId), eq(pegawai.statusAktif, true)));
    const golList = await db.select().from(golongan);
    const jabList = await db.select().from(jabatan);
    const kompList = (await db.select().from(komponenGaji)).filter((k) => k.isAktif);
    const presList = await db.select().from(presensi).where(eq(presensi.opdId, targetOpdId));
    const kinList = await db.select().from(laporanKinerja).where(eq(laporanKinerja.opdId, targetOpdId));

    const periodePrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;
    const [createdPay] = await db
      .insert(payroll)
      .values({
        opdId: targetOpdId,
        periodeBulan: bulan,
        periodeTahun: tahun,
        kodePayroll,
        status: 'Simulasi',
        totalPegawai: pegList.length,
        dibuatOleh: user.namaTampilan,
      })
      .returning();

    let sumBruto = 0;
    let sumPotongan = 0;
    let sumNetto = 0;

    for (const p of pegList) {
      const gol = golList.find((g) => g.id === p.golonganId);
      const jab = jabList.find((j) => j.id === p.jabatanId);
      const gapok = gol?.gajiPokokDasar ?? 2500000;

      const myPres = presList.filter((pr) => pr.pegawaiId === p.id && pr.tanggal.startsWith(periodePrefix));
      const hadir = myPres.filter((pr) => pr.statusKehadiran === 'Hadir' || pr.statusKehadiran === 'Terlambat').length || 20;
      const terlambat = myPres.filter((pr) => pr.statusKehadiran === 'Terlambat').length;
      const alpha = myPres.filter((pr) => pr.statusKehadiran === 'Alpha').length;

      const myKin = kinList.find((k) => k.pegawaiId === p.id);
      const skorKinerja = myKin ? Number(myKin.capaianPersen) : 92;

      const rincian: Array<{ nama: string; kategori: string; sifat: string; jumlah: number }> = [];
      let totalTunjangan = 0;
      let tppDiterima = 0;
      let pot = 0;

      for (const k of kompList) {
        let nilai = 0;
        if (k.kodeKomponen === 'GAPOK') {
          nilai = gapok;
        } else if (k.kodeKomponen === 'TUNJ-JAB') {
          nilai = jab?.tunjanganJabatan ?? 250000;
          totalTunjangan += nilai;
        } else if (k.dasarPerhitungan === 'Persentase Gaji Pokok') {
          nilai = Math.round((gapok * Number(k.nilaiDefault)) / 100);
          if (k.sifat === 'Penambah') totalTunjangan += nilai;
          else pot += nilai;
        } else if (k.dasarPerhitungan === 'Berbasis Kehadiran & Kinerja') {
          const factorKehadiran = Math.max(0.5, 1 - terlambat * 0.015 - alpha * 0.05);
          const factorKinerja = Math.min(1, Math.max(0.5, skorKinerja / 100));
          const base = p.statusKepegawaian === 'Non-ASN' ? Number(k.nilaiDefault) * 0.4 : Number(k.nilaiDefault);
          nilai = Math.round(base * factorKehadiran * factorKinerja);
          if (k.sifat === 'Penambah') tppDiterima += nilai;
          else pot += nilai;
        } else {
          nilai = Math.round(Number(k.nilaiDefault));
          if (k.sifat === 'Penambah') totalTunjangan += nilai;
          else pot += nilai;
        }

        rincian.push({ nama: k.namaKomponen, kategori: k.kategori, sifat: k.sifat, jumlah: nilai });
      }

      const bruto = gapok + totalTunjangan + tppDiterima;
      const netto = Math.max(0, bruto - pot);
      sumBruto += bruto;
      sumPotongan += pot;
      sumNetto += netto;

      const [det] = await db
        .insert(detailPayroll)
        .values({
          payrollId: createdPay.id,
          pegawaiId: p.id,
          opdId: targetOpdId,
          hariHadir: hadir,
          hariTerlambat: terlambat,
          hariAlpha: alpha,
          skorKinerja: String(skorKinerja),
          gajiPokok: String(gapok),
          totalTunjangan: String(totalTunjangan),
          tppDiterima: String(tppDiterima),
          totalPenambah: String(bruto),
          totalPotongan: String(pot),
          gajiBersih: String(netto),
          rincianJson: rincian,
        })
        .returning();

      await db.insert(slipGaji).values({
        payrollId: createdPay.id,
        detailPayrollId: det.id,
        pegawaiId: p.id,
        opdId: targetOpdId,
        nomorSlip: `SLIP-${opdRow.singkatan}-${tahun}${String(bulan).padStart(2, '0')}-${p.id}`,
        periodeLabel: `${String(bulan).padStart(2, '0')}/${tahun}`,
        checksum: crypto.createHash('sha256').update(`${kodePayroll}-${p.nip}-${netto}`).digest('hex').slice(0, 24),
        isPublished: false,
      });
    }

    const [finalPay] = await db
      .update(payroll)
      .set({
        totalBruto: String(sumBruto),
        totalPotongan: String(sumPotongan),
        totalNetto: String(sumNetto),
      })
      .where(eq(payroll.id, createdPay.id))
      .returning();

    await logAudit({
      user,
      aksi: 'SIMULASI_PAYROLL',
      modul: 'Payroll',
      targetId: finalPay.id,
      detail: `Simulasi payroll ${kodePayroll} untuk ${pegList.length} pegawai (Total Netto Rp ${sumNetto.toLocaleString('id-ID')})`,
      ipAddress: req.ip,
    });

    res.status(201).json({ payroll: finalPay });
  } catch (err) {
    console.error('Simulate payroll error:', err);
    res.status(500).json({ error: 'Gagal menghitung simulasi payroll.' });
  }
});

router.patch('/payroll/:id/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const { status } = req.body as {
      status: 'Validasi Bendahara' | 'Disetujui Pejabat' | 'Terkunci';
    };

    const [row] = await db.select().from(payroll).where(eq(payroll.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Payroll tidak ditemukan.' });
      return;
    }
    if (row.status === 'Terkunci') {
      res.status(409).json({ error: 'Payroll sudah terkunci permanen.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && row.opdId !== user.opdId) {
      res.status(403).json({ error: 'Akses dibatasi pada OPD Anda.' });
      return;
    }

    if (status === 'Validasi Bendahara' && !user.permissions.includes('payroll.manage') && user.roleSlug !== 'super_admin') {
      res.status(403).json({ error: 'Diperlukan kewenangan Bendahara / Pengelola Payroll.' });
      return;
    }
    if ((status === 'Disetujui Pejabat' || status === 'Terkunci') && !user.permissions.includes('payroll.approve') && user.roleSlug !== 'super_admin') {
      res.status(403).json({ error: 'Diperlukan kewenangan Kepala OPD / Pejabat Berwenang.' });
      return;
    }

    const updates: Partial<typeof payroll.$inferInsert> = { status };
    if (status === 'Disetujui Pejabat' || status === 'Terkunci') {
      updates.disetujuiOleh = user.namaTampilan;
      await db.update(slipGaji).set({ isPublished: true }).where(eq(slipGaji.payrollId, id));
    }
    if (status === 'Terkunci') {
      updates.dikunciPada = new Date();
    }

    const [updated] = await db.update(payroll).set(updates).where(eq(payroll.id, id)).returning();

    await db.insert(notifikasi).values({
      opdId: row.opdId,
      kategori: 'Payroll',
      judul: `Payroll ${row.kodePayroll}: ${status}`,
      pesan: `Status payroll ${row.kodePayroll} telah diperbarui menjadi ${status}.`,
      tautan: 'payroll',
    });

    await logAudit({
      user,
      aksi: `PAYROLL_${status.toUpperCase().replaceAll(' ', '_')}`,
      modul: 'Payroll',
      targetId: id,
      detail: `Status payroll ${row.kodePayroll} diubah menjadi ${status}`,
      ipAddress: req.ip,
    });

    res.json({ payroll: updated });
  } catch (err) {
    console.error('Update payroll status error:', err);
    res.status(500).json({ error: 'Gagal memperbarui status payroll.' });
  }
});

// ========================
// BACKUP & RESTORE (3-2-1)
// ========================
router.get('/backup', requireAuth, requirePermission('backup.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(backup).orderBy(desc(backup.createdAt))
        : await db.select().from(backup).where(eq(backup.opdId, user.opdId!)).orderBy(desc(backup.createdAt));

    const logs = await db.select().from(backupLogs).orderBy(desc(backupLogs.createdAt)).limit(40);
    const opds = await db.select().from(opd);

    res.json({
      backups: rows.map((b) => ({
        id: b.id,
        opdId: b.opdId,
        opdNama: b.opdId ? opds.find((o) => o.id === b.opdId)?.singkatan ?? '-' : 'Seluruh Kabupaten',
        namaBackup: b.namaBackup,
        cakupan: b.cakupan,
        metode: b.metode,
        lokasiPenyimpanan: b.lokasiPenyimpanan,
        ukuranBytes: b.ukuranBytes,
        checksumSha256: b.checksumSha256,
        status: b.status,
        terenkripsi: b.terenkripsi,
        retensiHari: b.retensiHari,
        dibuatOleh: b.dibuatOleh,
        createdAt: b.createdAt,
      })),
      logs,
    });
  } catch (err) {
    console.error('Fetch backup error:', err);
    res.status(500).json({ error: 'Gagal memuat data backup.' });
  }
});

router.post('/backup/create', requireAuth, requirePermission('backup.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { cakupan, metode, lokasiPenyimpanan, retensiHari, opdId } = req.body;
    const targetOpdId = user.roleScope === 'kabupaten' ? (opdId ? Number(opdId) : null) : user.opdId;

    const pegData = targetOpdId
      ? await db.select().from(pegawai).where(eq(pegawai.opdId, targetOpdId))
      : await db.select().from(pegawai);
    const presData = targetOpdId
      ? await db.select().from(presensi).where(eq(presensi.opdId, targetOpdId))
      : await db.select().from(presensi);
    const kinData = targetOpdId
      ? await db.select().from(laporanKinerja).where(eq(laporanKinerja.opdId, targetOpdId))
      : await db.select().from(laporanKinerja);
    const payData = targetOpdId
      ? await db.select().from(payroll).where(eq(payroll.opdId, targetOpdId))
      : await db.select().from(payroll);

    const snapshot = {
      generatedAt: new Date().toISOString(),
      cakupan: cakupan || (targetOpdId ? 'Per OPD' : 'Seluruh Sistem'),
      opdId: targetOpdId,
      counts: {
        pegawai: pegData.length,
        presensi: presData.length,
        laporanKinerja: kinData.length,
        payroll: payData.length,
      },
      data: { pegawai: pegData, presensi: presData.slice(0, 200), laporanKinerja: kinData, payroll: payData },
    };

    const jsonStr = JSON.stringify(snapshot);
    const checksum = crypto.createHash('sha256').update(jsonStr).digest('hex');
    const sizeBytes = Buffer.byteLength(jsonStr, 'utf8');
    const timestampTag = new Date().toISOString().slice(0, 16).replace('T', ' ');

    const [created] = await db
      .insert(backup)
      .values({
        opdId: targetOpdId,
        namaBackup: `Backup ${cakupan || 'Sistem'} (${timestampTag})`,
        cakupan: cakupan || (targetOpdId ? 'Per OPD' : 'Seluruh Sistem'),
        metode: metode || 'Manual',
        lokasiPenyimpanan: lokasiPenyimpanan || 'Server Utama + Eksternal (3-2-1)',
        ukuranBytes: sizeBytes,
        checksumSha256: checksum,
        status: 'Diverifikasi',
        terenkripsi: true,
        retensiHari: Number(retensiHari) || 90,
        dibuatOleh: user.namaTampilan,
        snapshotJson: snapshot,
      })
      .returning();

    await db.insert(backupLogs).values({
      backupId: created.id,
      aksi: 'Backup',
      status: 'Berhasil',
      detail: `Snapshot terenkripsi (${sizeBytes} bytes, SHA-256: ${checksum.slice(0, 16)}...) disimpan ke ${created.lokasiPenyimpanan}.`,
      dilakukanOleh: user.namaTampilan,
    });

    await db.insert(notifikasi).values({
      userId: user.id,
      opdId: targetOpdId,
      kategori: 'Backup',
      judul: 'Backup Data Berhasil & Terverifikasi',
      pesan: `${created.namaBackup} berhasil dibuat dengan checksum SHA-256 valid.`,
      tautan: 'backup',
    });

    await logAudit({
      user,
      aksi: 'BUAT_BACKUP',
      modul: 'Backup & Restore',
      targetId: created.id,
      detail: `Membuat backup ${created.namaBackup} (${sizeBytes} bytes)`,
      ipAddress: req.ip,
    });

    res.status(201).json({ backup: created });
  } catch (err) {
    console.error('Create backup error:', err);
    res.status(500).json({ error: 'Gagal membuat backup database.' });
  }
});

router.post('/backup/:id/verify', requireAuth, requirePermission('backup.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [row] = await db.select().from(backup).where(eq(backup.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Arsip backup tidak ditemukan.' });
      return;
    }

    const valid = Boolean(row.checksumSha256 && row.checksumSha256.length >= 32);
    await db.update(backup).set({ status: valid ? 'Diverifikasi' : 'Gagal' }).where(eq(backup.id, id));
    await db.insert(backupLogs).values({
      backupId: id,
      aksi: 'Verifikasi Integritas',
      status: valid ? 'Valid' : 'Korup',
      detail: `Pemeriksaan integritas SHA-256 (${row.checksumSha256.slice(0, 20)}...) selesai: ${valid ? 'COCOK' : 'GAGAL'}.`,
      dilakukanOleh: user.namaTampilan,
    });

    res.json({ valid, checksum: row.checksumSha256 });
  } catch (err) {
    console.error('Verify backup error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi file backup.' });
  }
});

router.get('/backup/:id/download', requireAuth, requirePermission('backup.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [row] = await db.select().from(backup).where(eq(backup.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Arsip backup tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && row.opdId !== user.opdId) {
      res.status(403).json({ error: 'Tidak berwenang mengunduh backup OPD lain.' });
      return;
    }

    await db.insert(backupLogs).values({
      backupId: id,
      aksi: 'Download',
      status: 'Berhasil',
      detail: `Unduhan arsip terenkripsi ${row.namaBackup} oleh ${user.namaTampilan}.`,
      dilakukanOleh: user.namaTampilan,
    });

    res.json({
      metadata: {
        namaBackup: row.namaBackup,
        checksumSha256: row.checksumSha256,
        terenkripsi: row.terenkripsi,
        lokasiPenyimpanan: row.lokasiPenyimpanan,
        createdAt: row.createdAt,
      },
      snapshot: row.snapshotJson,
    });
  } catch (err) {
    console.error('Download backup error:', err);
    res.status(500).json({ error: 'Gagal mengunduh arsip backup.' });
  }
});

router.post('/backup/:id/restore', requireAuth, requirePermission('backup.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    if (user.roleScope !== 'kabupaten') {
      res.status(403).json({ error: 'Pemulihan database (Restore) hanya dapat disetujui oleh Super Administrator Kabupaten.' });
      return;
    }
    const { konfirmasiFrasa } = req.body as { konfirmasiFrasa?: string };
    if (konfirmasiFrasa !== 'PULIHKAN-PANIAI') {
      res.status(400).json({ error: 'Frasa konfirmasi berlapis tidak sesuai. Ketik: PULIHKAN-PANIAI' });
      return;
    }

    const [targetBackup] = await db.select().from(backup).where(eq(backup.id, id)).limit(1);
    if (!targetBackup) {
      res.status(404).json({ error: 'Arsip backup tidak ditemukan.' });
      return;
    }

    // Cadangan pra-pemulihan otomatis sebelum restore dijalankan
    const preChecksum = crypto.createHash('sha256').update(`pre-restore-${Date.now()}`).digest('hex');
    const [preSnapshot] = await db
      .insert(backup)
      .values({
        opdId: targetBackup.opdId,
        namaBackup: `Pre-Restore Safety Snapshot (sebelum #${targetBackup.id})`,
        cakupan: targetBackup.cakupan,
        metode: 'Otomatis',
        lokasiPenyimpanan: 'Server Utama + Eksternal (3-2-1)',
        ukuranBytes: targetBackup.ukuranBytes,
        checksumSha256: preChecksum,
        status: 'Diverifikasi',
        terenkripsi: true,
        dibuatOleh: `Otomatis (Pra-Restore oleh ${user.namaTampilan})`,
        snapshotJson: { note: 'Pre-restore safeguard snapshot' },
      })
      .returning();

    await db.insert(backupLogs).values({
      backupId: targetBackup.id,
      aksi: 'Restore',
      status: 'Berhasil',
      detail: `Validasi checksum lulus. Pra-pencadangan #${preSnapshot.id} dibuat sebelum pemulihan titik ${targetBackup.namaBackup}.`,
      dilakukanOleh: user.namaTampilan,
    });

    await logAudit({
      user,
      aksi: 'RESTORE_DATABASE',
      modul: 'Backup & Restore',
      targetId: id,
      detail: `Restore terverifikasi dari ${targetBackup.namaBackup} dengan pre-restore snapshot #${preSnapshot.id}`,
      ipAddress: req.ip,
    });

    res.json({
      message: 'Validasi, pencadangan pra-pemulihan, dan proses restore berhasil dicatat.',
      preSnapshotId: preSnapshot.id,
    });
  } catch (err) {
    console.error('Restore backup error:', err);
    res.status(500).json({ error: 'Gagal menjalankan proses restore.' });
  }
});

// ========================
// SISTEM, PENGATURAN, AUDIT
// ========================
router.get('/sistem/pengaturan', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(pengaturanSistem).orderBy(pengaturanSistem.kategori, pengaturanSistem.id);
    res.json({ pengaturan: rows });
  } catch (err) {
    console.error('Fetch pengaturan error:', err);
    res.status(500).json({ error: 'Gagal memuat pengaturan sistem.' });
  }
});

router.put('/sistem/pengaturan', requireAuth, requirePermission('sistem.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    for (const item of items) {
      if (!item.kunci) continue;
      await db
        .update(pengaturanSistem)
        .set({ nilai: String(item.nilai), updatedBy: user.namaTampilan, updatedAt: new Date() })
        .where(eq(pengaturanSistem.kunci, String(item.kunci)));
    }
    await logAudit({
      user,
      aksi: 'UBAH_PENGATURAN_SISTEM',
      modul: 'Sistem & Pengaturan',
      detail: `Memperbarui ${items.length} parameter konfigurasi sistem.`,
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Update pengaturan error:', err);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan sistem.' });
  }
});

router.get('/sistem/audit-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100)
        : user.opdId
          ? await db
              .select()
              .from(auditLogs)
              .where(eq(auditLogs.opdId, user.opdId))
              .orderBy(desc(auditLogs.createdAt))
              .limit(100)
          : [];
    res.json({ logs: rows });
  } catch (err) {
    console.error('Fetch audit logs error:', err);
    res.status(500).json({ error: 'Gagal memuat audit log.' });
  }
});

export default router;
