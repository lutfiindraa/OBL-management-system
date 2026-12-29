import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export type GmailDraftLinkMode = 'messageId' | 'draftId' | 'threadId' | 'fallback';

const rawMode = (process.env.GMAIL_DRAFT_LINK_MODE || 'fallback').trim();
const validModes: GmailDraftLinkMode[] = ['messageId', 'draftId', 'threadId', 'fallback'];
const gmailDraftLinkMode: GmailDraftLinkMode = validModes.includes(rawMode as GmailDraftLinkMode)
  ? (rawMode as GmailDraftLinkMode)
  : 'fallback';

const isProduction = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
const explicitCookieSecure = process.env.COOKIE_SECURE;
const cookieSecure =
  explicitCookieSecure !== undefined
    ? String(explicitCookieSecure).toLowerCase() === 'true'
    : isProduction;

export const config = {
  port: Number(process.env.PORT || 3001),
  isProduction,
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtSecret: (process.env.JWT_SECRET || '').trim(),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  ownerEmail: (process.env.OWNER_EMAIL || '').trim().toLowerCase(),
  cookieSecure,
  cookieName: 'obl_session',
  csrfCookieName: 'obl_csrf',
  csrfHeaderName: 'x-csrf-token',
  sessionMaxAgeMs: 24 * 60 * 60 * 1000, // 24 jam
  readAuthCacheTtlMs: 10 * 1000, // Maksimal 10 detik untuk operasi baca
  gasWebAppUrl: (process.env.GAS_WEB_APP_URL || '').trim(),
  gasApiToken: (process.env.GAS_API_TOKEN || '').trim(),
  gmailDraftLinkMode,
  gmailDraftFallbackUrl: 'https://mail.google.com/mail/u/0/#drafts',
  frontendDistDir: path.resolve(__dirname, '../../frontend/dist')
};

export function validateConfig(): void {
  const missing: string[] = [];
  if (!config.jwtSecret || config.jwtSecret.startsWith('GANTI_')) {
    missing.push('JWT_SECRET');
  }
  if (!config.googleClientId || config.googleClientId.includes('GANTI_')) {
    missing.push('GOOGLE_CLIENT_ID');
  }
  if (!config.ownerEmail || config.ownerEmail.includes('GANTI_')) {
    missing.push('OWNER_EMAIL');
  }
  if (!config.gasWebAppUrl || config.gasWebAppUrl.includes('GANTI_')) {
    missing.push('GAS_WEB_APP_URL');
  }
  if (!config.gasApiToken || config.gasApiToken.startsWith('GANTI_')) {
    missing.push('GAS_API_TOKEN');
  }
  if (missing.length > 0) {
    console.warn(
      `[PERINGATAN] Variabel di backend/.env belum diisi dengan benar: ${missing.join(', ')}. ` +
      'Salin backend/.env.example menjadi backend/.env lalu lengkapi nilainya.'
    );
  }
}
