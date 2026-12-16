import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { auditLogs, opd, pegawai, permissions, rolePermissions, roles, users } from '../db/schema.ts';
import { ensureSeedData } from '../db/seed.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env['SESSION_SECRET'] || EPHEMERAL_SECRET;
}

export interface SessionUser {
  id: number;
  uid: string | null;
  email: string;
  username: string;
  namaTampilan: string;
  roleId: number;
  roleSlug: string;
  roleName: string;
  roleScope: string; // 'kabupaten' | 'opd' | 'self'
  roleLevel: number;
  opdId: number | null;
  opdNama: string | null;
  pegawaiId: number | null;
  twoFactorEnabled: boolean;
  permissions: string[];
  isPreviewMode?: boolean;
  actualRoleSlug?: string;
}

export interface AuthRequest extends Request {
  authUser?: SessionUser;
}

interface LocalTokenPayload {
  userId: number;
  email: string;
  exp: number;
}

export function signLocalToken(userId: number, email: string): string {
  const payload: LocalTokenPayload = {
    userId,
    email,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `paniai.${encoded}.${sig}`;
}

export function verifyLocalToken(token: string): LocalTokenPayload | null {
  if (!token.startsWith('paniai.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as LocalTokenPayload;
    if (!payload.userId || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

async function buildSessionUser(userRow: typeof users.$inferSelect): Promise<SessionUser | null> {
  const [roleRow] = await db.select().from(roles).where(eq(roles.id, userRow.roleId)).limit(1);
  if (!roleRow) return null;

  const permRows = await db
    .select({ code: permissions.code })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, roleRow.id));

  let opdNama: string | null = null;
  if (userRow.opdId) {
    const [opdRow] = await db.select({ namaOpd: opd.namaOpd }).from(opd).where(eq(opd.id, userRow.opdId)).limit(1);
    opdNama = opdRow?.namaOpd ?? null;
  }

  return {
    id: userRow.id,
    uid: userRow.uid,
    email: userRow.email,
    username: userRow.username,
    namaTampilan: userRow.namaTampilan,
    roleId: roleRow.id,
    roleSlug: roleRow.slug,
    roleName: roleRow.name,
    roleScope: roleRow.scope,
    roleLevel: roleRow.level,
    opdId: userRow.opdId,
    opdNama,
    pegawaiId: userRow.pegawaiId,
    twoFactorEnabled: userRow.twoFactorEnabled,
    permissions: permRows.map((p) => p.code),
  };
}

async function upsertFirebaseUser(uid: string, email: string, displayName?: string): Promise<SessionUser | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const [existingByUid] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existingByUid) {
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, existingByUid.id));
    return buildSessionUser(existingByUid);
  }

  const [existingByEmail] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingByEmail) {
    const [updated] = await db
      .update(users)
      .set({ uid, lastLoginAt: new Date() })
      .where(eq(users.id, existingByEmail.id))
      .returning();
    return updated ? buildSessionUser(updated) : null;
  }

  // Determine default role: super_admin for first admin or provisioned owner email, otherwise pegawai_asn
  const [userCountRow] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  const isOwnerEmail = normalizedEmail === 'melpenyogi2019@gmail.com' || (userCountRow?.count ?? 0) === 0;
  const targetSlug = isOwnerEmail ? 'super_admin' : 'pegawai_asn';
  const [roleRow] = await db.select().from(roles).where(eq(roles.slug, targetSlug)).limit(1);
  if (!roleRow) return null;

  // Match pegawai by email if exists
  const [matchedPegawai] = await db.select().from(pegawai).where(eq(pegawai.email, normalizedEmail)).limit(1);
  const [defaultOpd] = await db.select().from(opd).limit(1);

  const usernameBase = normalizedEmail.split('@')[0] || 'asn_paniai';
  const username = `${usernameBase}_${crypto.randomBytes(2).toString('hex')}`;

  const [inserted] = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      username,
      namaTampilan: displayName || matchedPegawai?.namaLengkap || usernameBase,
      roleId: roleRow.id,
      opdId: matchedPegawai?.opdId ?? (isOwnerEmail ? null : (defaultOpd?.id ?? null)),
      pegawaiId: matchedPegawai?.id ?? null,
      isActive: true,
      lastLoginAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.email,
      set: { uid, lastLoginAt: new Date() },
    })
    .returning();

  return inserted ? buildSessionUser(inserted) : null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await ensureSeedData();
  } catch (err) {
    console.error('Seed initialization failed:', err);
    res.status(500).json({ error: 'Database initialization failed. Please try again.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak valid atau token tidak ditemukan.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token otentikasi kosong.' });
    return;
  }

  try {
    let sessionUser: SessionUser | null = null;

    if (token.startsWith('paniai.')) {
      const localPayload = verifyLocalToken(token);
      if (!localPayload) {
        res.status(401).json({ error: 'Token sesi lokal kedaluwarsa atau tidak valid.' });
        return;
      }
      const [userRow] = await db.select().from(users).where(eq(users.id, localPayload.userId)).limit(1);
      if (!userRow || !userRow.isActive) {
        res.status(401).json({ error: 'Akun pengguna tidak aktif.' });
        return;
      }
      sessionUser = await buildSessionUser(userRow);
    } else {
      const decoded = await adminAuth.verifyIdToken(token);
      if (!decoded.email) {
        res.status(401).json({ error: 'Akun Google tidak memiliki alamat email.' });
        return;
      }
      sessionUser = await upsertFirebaseUser(decoded.uid, decoded.email, decoded.name);
    }

    if (!sessionUser) {
      res.status(401).json({ error: 'Profil pengguna gagal dimuat.' });
      return;
    }

    // Super Admin Role Preview Switch (strictly gated by real super_admin DB role)
    const previewSlug = req.headers['x-preview-role'] as string | undefined;
    const previewOpdHeader = req.headers['x-preview-opd'] as string | undefined;
    if (sessionUser.roleSlug === 'super_admin' && previewSlug && previewSlug !== 'super_admin') {
      const [previewRole] = await db.select().from(roles).where(eq(roles.slug, previewSlug)).limit(1);
      if (previewRole) {
        const permRows = await db
          .select({ code: permissions.code })
          .from(rolePermissions)
          .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
          .where(eq(rolePermissions.roleId, previewRole.id));

        let previewOpdId: number | null = sessionUser.opdId;
        if (previewRole.scope !== 'kabupaten') {
          const parsedOpd = previewOpdHeader ? Number(previewOpdHeader) : NaN;
          if (Number.isInteger(parsedOpd) && parsedOpd > 0) {
            previewOpdId = parsedOpd;
          } else {
            const [firstOpd] = await db.select().from(opd).limit(1);
            previewOpdId = firstOpd?.id ?? null;
          }
        } else {
          previewOpdId = null;
        }

        let previewPegawaiId = sessionUser.pegawaiId;
        if (previewRole.scope === 'self' || previewRole.slug === 'atasan_langsung') {
          const [samplePegawai] = await db.select().from(pegawai).limit(1);
          previewPegawaiId = samplePegawai?.id ?? null;
          if (samplePegawai && !previewOpdId) {
            previewOpdId = samplePegawai.opdId;
          }
        }

        let previewOpdNama: string | null = null;
        if (previewOpdId) {
          const [opdRow] = await db.select({ namaOpd: opd.namaOpd }).from(opd).where(eq(opd.id, previewOpdId)).limit(1);
          previewOpdNama = opdRow?.namaOpd ?? null;
        }

        sessionUser = {
          ...sessionUser,
          actualRoleSlug: sessionUser.roleSlug,
          isPreviewMode: true,
          roleId: previewRole.id,
          roleSlug: previewRole.slug,
          roleName: previewRole.name,
          roleScope: previewRole.scope,
          roleLevel: previewRole.level,
          opdId: previewOpdId,
          opdNama: previewOpdNama,
          pegawaiId: previewPegawaiId,
          permissions: permRows.map((p) => p.code),
        };
      }
    }

    req.authUser = sessionUser;
    next();
  } catch (err) {
    console.error('Authentication error:', err);
    res.status(401).json({ error: 'Token otentikasi tidak valid atau telah berakhir.' });
  }
};

export function requirePermission(permCode: string) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (user.roleSlug === 'super_admin' || user.permissions.includes(permCode)) {
      next();
      return;
    }
    res.status(403).json({ error: `Akses ditolak. Diperlukan hak akses: ${permCode}` });
  };
}

export async function logAudit(params: {
  user: SessionUser | undefined;
  aksi: string;
  modul: string;
  targetId?: string | number | null;
  detail: string;
  ipAddress?: string;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      userId: params.user?.id ?? null,
      userEmail: params.user?.email ?? 'system@paniaikab.go.id',
      roleName: params.user?.roleName ?? 'Sistem',
      opdId: params.user?.opdId ?? null,
      aksi: params.aksi,
      modul: params.modul,
      targetId: params.targetId ? String(params.targetId) : null,
      detail: params.detail,
      ipAddress: params.ipAddress || '127.0.0.1',
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}
