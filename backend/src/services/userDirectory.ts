import { config } from '../config';
import { AuthUser } from '../types/user';
import { callAppsScript } from './appsScript';

interface CacheEntry {
  user: AuthUser | null;
  expiresAt: number;
}

const readCache = new Map<string, CacheEntry>();

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function invalidateUserCache(email?: string): void {
  if (!email) {
    readCache.clear();
    return;
  }
  readCache.delete(normalizeEmail(email));
}

export function setUserCache(user: AuthUser): void {
  const key = normalizeEmail(user.email);
  if (!key) return;
  readCache.set(key, {
    user,
    expiresAt: Date.now() + config.readAuthCacheTtlMs
  });
}

/**
 * Mengambil data user terbaru langsung dari Spreadsheet User via Apps Script (TANPA cache).
 * Wajib digunakan untuk semua aksi tulis, aksi admin, dan /api/auth/me.
 */
export async function getUserFresh(email: string): Promise<AuthUser | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const result = await callAppsScript('getUserByEmail', 'system', { email: normalized }, 'viewer');
  if (!result.ok) {
    throw new Error(result.error || 'Gagal memeriksa status akun di server.');
  }

  const user = (result.user as AuthUser | null) || null;
  if (user) {
    setUserCache(user);
  } else {
    readCache.delete(normalized);
  }
  return user;
}

/**
 * Mengambil data user untuk operasi BACA data saja.
 * Menggunakan cache memori maksimal 10 detik untuk mengurangi latensi Apps Script.
 */
export async function getUserForRead(email: string): Promise<AuthUser | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const cached = readCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  return getUserFresh(normalized);
}
