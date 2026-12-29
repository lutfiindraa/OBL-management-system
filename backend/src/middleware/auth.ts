import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { AuthUser, UserRole } from '../types/user';
import { getUserForRead, getUserFresh } from '../services/userDirectory';

export interface AuthenticatedRequest extends Request {
  authEmail?: string;
  authUser?: AuthUser;
}

interface SessionJwtPayload {
  email: string;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function signSessionToken(email: string): string {
  if (!config.jwtSecret) {
    throw new Error('JWT_SECRET belum dikonfigurasi di backend/.env.');
  }
  return jwt.sign({ email: email.trim().toLowerCase() }, config.jwtSecret, {
    expiresIn: '24h'
  });
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function setSessionCookies(res: Response, email: string): string {
  const token = signSessionToken(email);
  const csrfToken = generateCsrfToken();

  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.sessionMaxAgeMs,
    path: '/'
  });

  res.cookie(config.csrfCookieName, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.sessionMaxAgeMs,
    path: '/'
  });

  return csrfToken;
}

export function ensureCsrfCookie(req: Request, res: Response): string {
  const existing = String(req.cookies?.[config.csrfCookieName] || '').trim();
  if (existing) return existing;
  const csrfToken = generateCsrfToken();
  res.cookie(config.csrfCookieName, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.sessionMaxAgeMs,
    path: '/'
  });
  return csrfToken;
}

export function clearSessionCookies(res: Response): void {
  const opts = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.cookieSecure,
    path: '/'
  };
  res.clearCookie(config.cookieName, opts);
  res.clearCookie(config.csrfCookieName, { ...opts, httpOnly: false });
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validasi Origin pada request yang mengubah state untuk mencegah CSRF lintas situs.
 */
export function verifyOrigin(req: Request, res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const origin = String(req.get('origin') || '').trim();
  if (!origin) {
    // Non-browser client (curl / Postman / PowerShell) tidak mengirim Origin
    next();
    return;
  }

  const sameHostOrigin = `${req.protocol}://${req.get('host')}`;
  if (origin === sameHostOrigin || config.corsOrigin.includes(origin)) {
    next();
    return;
  }

  res.status(403).json({ ok: false, code: 'CSRF_ORIGIN', error: 'Permintaan ditolak (Origin tidak diizinkan).' });
}

/**
 * Perlindungan CSRF double-submit token:
 * Header X-CSRF-Token wajib cocok dengan cookie obl_csrf pada semua request mutasi.
 * Dikecualikan hanya untuk endpoint login awal (POST /api/auth/google).
 */
export function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  if (req.path === '/auth/google') {
    next();
    return;
  }

  const cookieToken = String(req.cookies?.[config.csrfCookieName] || '').trim();
  const headerToken = String(req.get(config.csrfHeaderName) || '').trim();

  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    res.status(403).json({
      ok: false,
      code: 'CSRF_INVALID',
      error: 'Validasi keamanan (CSRF) gagal. Muat ulang halaman lalu coba lagi.'
    });
    return;
  }

  next();
}

function readSessionEmail(req: AuthenticatedRequest, res: Response): string | null {
  const token = req.cookies?.[config.cookieName];
  if (!token) {
    res.status(401).json({ ok: false, error: 'Silakan login dengan Google terlebih dahulu.' });
    return null;
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret) as SessionJwtPayload;
    const email = String(payload?.email || '').trim().toLowerCase();
    if (!email) {
      clearSessionCookies(res);
      res.status(401).json({ ok: false, error: 'Sesi login tidak valid.' });
      return null;
    }
    return email;
  } catch {
    clearSessionCookies(res);
    res.status(401).json({ ok: false, error: 'Sesi login berakhir (maksimal 24 jam). Silakan login kembali.' });
    return null;
  }
}

function statusBlockedMessage(status: AuthUser['status']): string {
  if (status === 'pending') {
    return 'Akun Anda masih menunggu persetujuan Admin. Anda belum dapat mengakses data apa pun.';
  }
  if (status === 'rejected') {
    return 'Akses akun Anda telah ditolak oleh Admin.';
  }
  if (status === 'disabled') {
    return 'Akun Anda sedang dinonaktifkan oleh Admin.';
  }
  return 'Status akun tidak aktif.';
}

async function resolveUserAndCheck(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
  options: { useCache: boolean; requireActive: boolean; allowedRoles?: UserRole[] }
): Promise<void> {
  const email = readSessionEmail(req, res);
  if (!email) return;

  try {
    const user = options.useCache ? await getUserForRead(email) : await getUserFresh(email);
    if (!user) {
      clearSessionCookies(res);
      res.status(401).json({ ok: false, error: 'Akun tidak ditemukan. Silakan login kembali.' });
      return;
    }

    req.authEmail = user.email;
    req.authUser = user;

    if (options.requireActive && user.status !== 'active') {
      res.status(403).json({
        ok: false,
        code: `ACCOUNT_${user.status.toUpperCase()}`,
        accountStatus: user.status,
        error: statusBlockedMessage(user.status)
      });
      return;
    }

    if (options.allowedRoles && !options.allowedRoles.includes(user.role)) {
      res.status(403).json({
        ok: false,
        code: 'FORBIDDEN',
        error: 'Anda tidak memiliki izin untuk mengakses atau melakukan tindakan ini.'
      });
      return;
    }

    next();
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal memverifikasi status akun di server.'
    });
  }
}

/**
 * Hanya memverifikasi sesi & mengambil status/role LIVE tanpa cache.
 * Dipakai oleh GET /api/auth/me agar akun pending/rejected/disabled tetap melihat status terbarunya
 * (tanpa menerima data aplikasi apa pun).
 */
export function requireSessionOnly(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  void resolveUserAndCheck(req, res, next, { useCache: false, requireActive: false });
}

/**
 * Untuk operasi BACA data: cache status/role maksimal 10 detik.
 * Akun pending, rejected, atau disabled selalu ditolak (403).
 */
export function requireReadRoles(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    void resolveUserAndCheck(req, res, next, { useCache: true, requireActive: true, allowedRoles });
  };
}

/**
 * Untuk SEMUA operasi TULIS dan ADMIN: selalu cek langsung TANPA cache.
 */
export function requireFreshRoles(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    void resolveUserAndCheck(req, res, next, { useCache: false, requireActive: true, allowedRoles });
  };
}
