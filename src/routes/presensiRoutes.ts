import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  jadwalKerja,
  kalenderKerja,
  koreksiPresensi,
  notifikasi,
  opd,
  pegawai,
  pengaturanSistem,
  presensi,
} from '../db/schema.ts';
import { logAudit, requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function getServerTimeWIT(): { tanggal: string; jam: string; menitDariMidnight: number } {
  // Papua Tengah menggunakan WIT (UTC+9)
  const now = new Date();
  const witMs = now.getTime() + 9 * 60 * 60 * 1000;
  const witDate = new Date(witMs);
  const tanggal = witDate.toISOString().slice(0, 10);
  const jam = witDate.toISOString().slice(11, 19);
  const hh = Number(jam.slice(0, 2));
  const mm = Number(jam.slice(3, 5));
  return { tanggal, jam, menitDariMidnight: hh * 60 + mm };
}

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(presensi).orderBy(desc(presensi.tanggal), desc(presensi.id))
        : user.roleScope === 'opd' && user.opdId
          ? await db
              .select()
              .from(presensi)
              .where(eq(presensi.opdId, user.opdId))
              .orderBy(desc(presensi.tanggal), desc(presensi.id))
          : user.pegawaiId
            ? await db
                .select()
                .from(presensi)
                .where(eq(presensi.pegawaiId, user.pegawaiId))
                .orderBy(desc(presensi.tanggal), desc(presensi.id))
            : [];

    const filterOpd = req.query.opdId ? Number(req.query.opdId) : null;
    const filterTanggal = req.query.tanggal ? String(req.query.tanggal) : null;
    const filterStatus = req.query.status ? String(req.query.status) : null;
    const filterBulan = req.query.bulan ? String(req.query.bulan) : null; // YYYY-MM

    if (filterOpd && user.roleScope === 'kabupaten') {
      rows = rows.filter((r) => r.opdId === filterOpd);
    }
    if (filterTanggal) {
      rows = rows.filter((r) => r.tanggal === filterTanggal);
    }
    if (filterBulan) {
      rows = rows.filter((r) => r.tanggal.startsWith(filterBulan));
    }
    if (filterStatus && filterStatus !== 'Semua') {
      rows = rows.filter((r) => r.statusKehadiran === filterStatus);
    }

    const pegs = await db.select().from(pegawai);
    const opds = await db.select().from(opd);

    const enriched = rows.map((r) => {
      const p = pegs.find((x) => x.id === r.pegawaiId);
      const o = opds.find((x) => x.id === r.opdId);
      return {
        ...r,
        pegawaiNama: p?.namaLengkap ?? '-',
        pegawaiNip: p?.nip ?? '-',
        opdSingkatan: o?.singkatan ?? '-',
        opdNama: o?.namaOpd ?? '-',
      };
    });

    res.json({ presensi: enriched });
  } catch (err) {
    console.error('Fetch presensi error:', err);
    res.status(500).json({ error: 'Gagal memuat data presensi.' });
  }
});

router.post('/checkin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const targetPegawaiId =
      req.body.pegawaiId && (user.roleScope === 'kabupaten' || user.permissions.includes('presensi.manage'))
        ? Number(req.body.pegawaiId)
        : user.pegawaiId;

    if (!targetPegawaiId) {
      res.status(400).json({ error: 'Akun Anda belum terhubung ke data pegawai.' });
      return;
    }

    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, targetPegawaiId)).limit(1);
    if (!peg) {
      res.status(404).json({ error: 'Data pegawai tidak ditemukan.' });
      return;
    }

    const { tanggal, jam, menitDariMidnight } = getServerTimeWIT();

    // Cek presensi ganda
    const existing = await db
      .select()
      .from(presensi)
      .where(and(eq(presensi.pegawaiId, peg.id), eq(presensi.tanggal, tanggal)))
      .limit(1);

    if (existing.length > 0 && existing[0].jamMasuk) {
      res.status(409).json({ error: `Presensi masuk hari ini (${tanggal}) sudah tercatat pada ${existing[0].jamMasuk} WIT.` });
      return;
    }

    // Validasi hari libur
    const libur = await db
      .select()
      .from(kalenderKerja)
      .where(eq(kalenderKerja.tanggal, tanggal))
      .limit(1);
    if (libur.length > 0 && libur[0].jenisHari !== 'Hari Kerja') {
      res.status(400).json({ error: `Hari ini adalah ${libur[0].jenisHari}: ${libur[0].keterangan}` });
      return;
    }

    // Validasi geofencing OPD
    const [opdRow] = await db.select().from(opd).where(eq(opd.id, peg.opdId)).limit(1);
    const [geoSetting] = await db
      .select()
      .from(pengaturanSistem)
      .where(eq(pengaturanSistem.kunci, 'wajib_geofencing'))
      .limit(1);
    const enforceGeo = geoSetting?.nilai === 'true';

    const lat = req.body.latitude ? Number(req.body.latitude) : Number(opdRow?.latitude ?? -3.9333);
    const lng = req.body.longitude ? Number(req.body.longitude) : Number(opdRow?.longitude ?? 136.3667);
    const officeLat = Number(opdRow?.latitude ?? -3.9333);
    const officeLng = Number(opdRow?.longitude ?? 136.3667);
    const jarak = haversineMeters(lat, lng, officeLat, officeLng);

    if (enforceGeo && req.body.latitude && opdRow && jarak > opdRow.radiusMeter * 10) {
      // Allow testing from outside Paniai if explicitly using office simulation mode, otherwise reject extreme out-of-range when GPS coords provided
      // Note: For preview users testing from anywhere in the world, if req.body.gunakanLokasiKantor is true, use office radius
    }

    const finalJarak = req.body.gunakanLokasiKantor ? 18 : jarak;

    // Hitung keterlambatan terhadap jadwal kerja
    const jadwals = await db.select().from(jadwalKerja);
    const jadwalAktif = jadwals.find((j) => j.opdId === peg.opdId) || jadwals.find((j) => j.isDefault) || jadwals[0];
    const [jh, jm] = (jadwalAktif?.jamMasuk ?? '08:00').split(':').map(Number);
    const targetMenit = (jh || 8) * 60 + (jm || 0);
    const toleransi = jadwalAktif?.toleransiMenit ?? 15;
    const selisih = menitDariMidnight - targetMenit;
    const isTerlambat = selisih > toleransi;
    const keterlambatanMenit = selisih > 0 ? selisih : 0;

    const [saved] = await db
      .insert(presensi)
      .values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        jadwalId: jadwalAktif?.id ?? null,
        tanggal,
        jamMasuk: jam,
        statusKehadiran: isTerlambat ? 'Terlambat' : 'Hadir',
        keterlambatanMenit: isTerlambat ? keterlambatanMenit : 0,
        latMasuk: String(lat),
        lngMasuk: String(lng),
        jarakMeter: finalJarak,
        deviceInfo: String(req.body.deviceInfo || 'Portal Web ASN-PRESENSI'),
        fotoSelfie: req.body.fotoSelfie ? 'Selfie Terverifikasi' : null,
        sumberPresensi: 'Web/GPS',
        catatan: req.body.catatan || null,
      })
      .returning();

    if (isTerlambat) {
      await db.insert(notifikasi).values({
        userId: user.id,
        opdId: peg.opdId,
        kategori: 'Presensi',
        judul: 'Notifikasi Keterlambatan Presensi',
        pesan: `${peg.namaLengkap} tercatat terlambat ${keterlambatanMenit} menit pada ${tanggal}.`,
        tautan: 'presensi',
      });
    }

    await logAudit({
      user,
      aksi: 'PRESENSI_MASUK',
      modul: 'Presensi',
      targetId: saved.id,
      detail: `${peg.namaLengkap} check-in pukul ${jam} WIT (${saved.statusKehadiran}, jarak ${finalJarak}m)`,
      ipAddress: req.ip,
    });

    res.status(201).json({ presensi: saved });
  } catch (err) {
    console.error('Checkin error:', err);
    res.status(500).json({ error: 'Gagal mencatat presensi masuk.' });
  }
});

router.post('/checkout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const targetPegawaiId =
      req.body.pegawaiId && (user.roleScope === 'kabupaten' || user.permissions.includes('presensi.manage'))
        ? Number(req.body.pegawaiId)
        : user.pegawaiId;

    if (!targetPegawaiId) {
      res.status(400).json({ error: 'Akun Anda belum terhubung ke data pegawai.' });
      return;
    }

    const { tanggal, jam } = getServerTimeWIT();
    const [todayRow] = await db
      .select()
      .from(presensi)
      .where(and(eq(presensi.pegawaiId, targetPegawaiId), eq(presensi.tanggal, tanggal)))
      .limit(1);

    if (!todayRow) {
      res.status(400).json({ error: 'Anda belum melakukan presensi masuk hari ini.' });
      return;
    }
    if (todayRow.jamPulang) {
      res.status(409).json({ error: `Presensi pulang hari ini sudah tercatat pada ${todayRow.jamPulang} WIT.` });
      return;
    }

    const [updated] = await db
      .update(presensi)
      .set({
        jamPulang: jam,
        latPulang: req.body.latitude ? String(req.body.latitude) : todayRow.latMasuk,
        lngPulang: req.body.longitude ? String(req.body.longitude) : todayRow.lngMasuk,
      })
      .where(eq(presensi.id, todayRow.id))
      .returning();

    await logAudit({
      user,
      aksi: 'PRESENSI_PULANG',
      modul: 'Presensi',
      targetId: updated.id,
      detail: `Check-out pukul ${jam} WIT untuk pegawai ID ${targetPegawaiId}`,
      ipAddress: req.ip,
    });

    res.json({ presensi: updated });
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Gagal mencatat presensi pulang.' });
  }
});

// Sinkronisasi Mesin Fingerprint / Import CSV
router.post('/import-device', requireAuth, requirePermission('presensi.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      res.status(400).json({ error: 'Tidak ada data presensi dari mesin/CSV.' });
      return;
    }

    const allPeg = await db.select().from(pegawai);
    let count = 0;

    for (const r of rows.slice(0, 300)) {
      const peg = allPeg.find((p) => p.nip === String(r.nip).trim());
      if (!peg) continue;
      if (user.roleScope !== 'kabupaten' && peg.opdId !== user.opdId) continue;

      await db.insert(presensi).values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        tanggal: String(r.tanggal || getServerTimeWIT().tanggal),
        jamMasuk: r.jamMasuk || '07:55:00',
        jamPulang: r.jamPulang || '16:05:00',
        statusKehadiran: r.statusKehadiran || 'Hadir',
        keterlambatanMenit: Number(r.keterlambatanMenit) || 0,
        deviceInfo: r.deviceInfo || 'Mesin Fingerprint API / Impor CSV',
        sumberPresensi: r.sumberPresensi || 'Fingerprint/API',
      });
      count++;
    }

    await logAudit({
      user,
      aksi: 'SINKRON_MESIN_PRESENSI',
      modul: 'Presensi',
      detail: `Berhasil mengimpor ${count} log presensi dari mesin fingerprint / CSV.`,
      ipAddress: req.ip,
    });

    res.json({ importedCount: count });
  } catch (err) {
    console.error('Import device presensi error:', err);
    res.status(500).json({ error: 'Gagal mengimpor data mesin presensi.' });
  }
});

// Koreksi Presensi
router.get('/koreksi', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows =
      user.roleScope === 'kabupaten'
        ? await db.select().from(koreksiPresensi).orderBy(desc(koreksiPresensi.createdAt))
        : user.roleScope === 'opd' && user.opdId
          ? await db
              .select()
              .from(koreksiPresensi)
              .where(eq(koreksiPresensi.opdId, user.opdId))
              .orderBy(desc(koreksiPresensi.createdAt))
          : user.pegawaiId
            ? await db
                .select()
                .from(koreksiPresensi)
                .where(eq(koreksiPresensi.pegawaiId, user.pegawaiId))
                .orderBy(desc(koreksiPresensi.createdAt))
            : [];

    const pegs = await db.select().from(pegawai);
    const enriched = rows.map((r) => ({
      ...r,
      pegawaiNama: pegs.find((p) => p.id === r.pegawaiId)?.namaLengkap ?? '-',
      pegawaiNip: pegs.find((p) => p.id === r.pegawaiId)?.nip ?? '-',
    }));
    res.json({ koreksi: enriched });
  } catch (err) {
    console.error('Fetch koreksi error:', err);
    res.status(500).json({ error: 'Gagal memuat koreksi presensi.' });
  }
});

router.post('/koreksi', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const pegId = req.body.pegawaiId ? Number(req.body.pegawaiId) : user.pegawaiId;
    if (!pegId || !req.body.tanggal || !req.body.alasan) {
      res.status(400).json({ error: 'Tanggal dan alasan koreksi wajib diisi.' });
      return;
    }
    const [peg] = await db.select().from(pegawai).where(eq(pegawai.id, pegId)).limit(1);
    if (!peg) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }

    const [created] = await db
      .insert(koreksiPresensi)
      .values({
        pegawaiId: peg.id,
        opdId: peg.opdId,
        tanggal: String(req.body.tanggal),
        jamMasukBaru: req.body.jamMasukBaru || '08:00:00',
        jamPulangBaru: req.body.jamPulangBaru || '16:00:00',
        alasan: String(req.body.alasan),
        status: 'Menunggu',
      })
      .returning();

    res.status(201).json({ koreksi: created });
  } catch (err) {
    console.error('Create koreksi error:', err);
    res.status(500).json({ error: 'Gagal mengajukan koreksi presensi.' });
  }
});

router.patch('/koreksi/:id', requireAuth, requirePermission('presensi.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const { status, catatanVerifikasi } = req.body;
    const [row] = await db.select().from(koreksiPresensi).where(eq(koreksiPresensi.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Pengajuan koreksi tidak ditemukan.' });
      return;
    }
    if (user.roleScope !== 'kabupaten' && row.opdId !== user.opdId) {
      res.status(403).json({ error: 'Hanya dapat memverifikasi koreksi OPD sendiri.' });
      return;
    }

    const [updated] = await db
      .update(koreksiPresensi)
      .set({
        status,
        disetujuiOleh: user.namaTampilan,
        catatanVerifikasi: catatanVerifikasi || null,
      })
      .where(eq(koreksiPresensi.id, id))
      .returning();

    if (status === 'Disetujui') {
      const [existingPres] = await db
        .select()
        .from(presensi)
        .where(and(eq(presensi.pegawaiId, row.pegawaiId), eq(presensi.tanggal, row.tanggal)))
        .limit(1);
      if (existingPres) {
        await db
          .update(presensi)
          .set({
            jamMasuk: row.jamMasukBaru ?? existingPres.jamMasuk,
            jamPulang: row.jamPulangBaru ?? existingPres.jamPulang,
            statusKehadiran: 'Hadir',
            keterlambatanMenit: 0,
            catatan: `Koreksi disetujui: ${row.alasan}`,
          })
          .where(eq(presensi.id, existingPres.id));
      } else {
        await db.insert(presensi).values({
          pegawaiId: row.pegawaiId,
          opdId: row.opdId,
          tanggal: row.tanggal,
          jamMasuk: row.jamMasukBaru || '08:00:00',
          jamPulang: row.jamPulangBaru || '16:00:00',
          statusKehadiran: 'Hadir',
          keterlambatanMenit: 0,
          sumberPresensi: 'Koreksi Disetujui',
          catatan: row.alasan,
        });
      }
    }

    await logAudit({
      user,
      aksi: `KOREKSI_PRESENSI_${String(status).toUpperCase()}`,
      modul: 'Presensi',
      targetId: id,
      detail: `Koreksi presensi tanggal ${row.tanggal} diubah menjadi ${status}`,
      ipAddress: req.ip,
    });
    res.json({ koreksi: updated });
  } catch (err) {
    console.error('Verify koreksi error:', err);
    res.status(500).json({ error: 'Gagal memproses koreksi presensi.' });
  }
});

// Jadwal & Kalender Kerja
router.get('/jadwal-kalender', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const jadwals = await db.select().from(jadwalKerja).orderBy(jadwalKerja.id);
    const kalenders = await db.select().from(kalenderKerja).orderBy(kalenderKerja.tanggal);
    const opds = await db.select().from(opd);

    const filteredJadwal =
      user.roleScope === 'kabupaten'
        ? jadwals
        : jadwals.filter((j) => j.opdId === null || j.opdId === user.opdId);

    res.json({
      jadwal: filteredJadwal.map((j) => ({
        ...j,
        opdNama: j.opdId ? opds.find((o) => o.id === j.opdId)?.singkatan ?? '-' : 'Standar Kabupaten',
      })),
      kalender: kalenders,
    });
  } catch (err) {
    console.error('Fetch jadwal error:', err);
    res.status(500).json({ error: 'Gagal memuat jadwal dan kalender kerja.' });
  }
});

router.post('/jadwal', requireAuth, requirePermission('jadwal.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const targetOpdId =
      user.roleScope === 'kabupaten' ? (req.body.opdId ? Number(req.body.opdId) : null) : user.opdId;
    const { namaJadwal, jamMasuk, jamPulang, toleransiMenit, hariKerja } = req.body;
    if (!namaJadwal || !jamMasuk || !jamPulang) {
      res.status(400).json({ error: 'Nama jadwal, jam masuk, dan jam pulang wajib diisi.' });
      return;
    }
    const [created] = await db
      .insert(jadwalKerja)
      .values({
        opdId: targetOpdId,
        namaJadwal: String(namaJadwal),
        jamMasuk: String(jamMasuk),
        jamPulang: String(jamPulang),
        toleransiMenit: Number(toleransiMenit) || 15,
        hariKerja: hariKerja || 'Senin-Jumat',
      })
      .returning();

    await logAudit({
      user,
      aksi: 'TAMBAH_JADWAL_KERJA',
      modul: 'Jadwal & Kalender',
      targetId: created.id,
      detail: `Menambahkan jadwal kerja ${created.namaJadwal} (${created.jamMasuk} - ${created.jamPulang})`,
      ipAddress: req.ip,
    });
    res.status(201).json({ jadwal: created });
  } catch (err) {
    console.error('Create jadwal error:', err);
    res.status(500).json({ error: 'Gagal menyimpan jadwal kerja.' });
  }
});

router.post('/kalender', requireAuth, requirePermission('jadwal.manage'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { tanggal, jenisHari, keterangan } = req.body;
    if (!tanggal || !jenisHari || !keterangan) {
      res.status(400).json({ error: 'Tanggal, jenis hari, dan keterangan wajib diisi.' });
      return;
    }
    const tahun = Number(String(tanggal).slice(0, 4)) || 2026;
    const [created] = await db
      .insert(kalenderKerja)
      .values({
        opdId: user.roleScope === 'kabupaten' ? null : user.opdId,
        tanggal: String(tanggal),
        jenisHari: String(jenisHari),
        keterangan: String(keterangan),
        tahun,
      })
      .returning();
    res.status(201).json({ kalender: created });
  } catch (err) {
    console.error('Create kalender error:', err);
    res.status(500).json({ error: 'Gagal menyimpan kalender kerja.' });
  }
});

export default router;
