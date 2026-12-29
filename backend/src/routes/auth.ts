import { Router, Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config';
import {
  AuthenticatedRequest,
  clearSessionCookies,
  ensureCsrfCookie,
  requireFreshRoles,
  requireSessionOnly,
  setSessionCookies
} from '../middleware/auth';
import { callAppsScript } from '../services/appsScript';
import { invalidateUserCache, setUserCache } from '../services/userDirectory';
import { AuthUser } from '../types/user';

const router = Router();
const googleClient = new OAuth2Client();

router.post('/google', async (req: Request, res: Response) => {
  const credential = String(req.body?.credential || req.body?.idToken || '').trim();
  if (!credential) {
    res.status(400).json({ ok: false, error: 'Token login Google tidak ditemukan.' });
    return;
  }

  if (!config.googleClientId || config.googleClientId.includes('GANTI_')) {
    res.status(500).json({
      ok: false,
      error: 'GOOGLE_CLIENT_ID belum dikonfigurasi di backend/.env.'
    });
    return;
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: config.googleClientId
    });
    const payload = ticket.getPayload();

    if (!payload) {
      res.status(401).json({ ok: false, error: 'Token Google tidak valid.' });
      return;
    }

    const issuer = String(payload.iss || '');
    if (issuer !== 'https://accounts.google.com' && issuer !== 'accounts.google.com') {
      res.status(401).json({ ok: false, error: 'Issuer token Google tidak valid.' });
      return;
    }

    const email = String(payload.email || '').trim().toLowerCase();
    if (!email || payload.email_verified !== true) {
      res.status(401).json({
        ok: false,
        error: 'Email Google belum terverifikasi atau tidak tersedia.'
      });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) {
      res.status(401).json({ ok: false, error: 'Token Google sudah kedaluwarsa. Silakan login ulang.' });
      return;
    }

    const name = String(payload.name || '').trim() || email.split('@')[0];

    const gasRes = await callAppsScript(
      'authGoogleLogin',
      email,
      {
        email,
        name,
        ownerEmail: config.ownerEmail
      },
      'viewer'
    );

    if (!gasRes.ok || !gasRes.user) {
      res.status(502).json({
        ok: false,
        error: gasRes.error || 'Gagal mencatat login di database user.'
      });
      return;
    }

    const user = gasRes.user as AuthUser;
    invalidateUserCache(email);
    setUserCache(user);

    const csrfToken = setSessionCookies(res, user.email);
    res.json({ ok: true, user, csrfToken });
  } catch (err) {
    console.error('[AUTH GOOGLE ERROR]', err instanceof Error ? err.message : err);
    res.status(401).json({
      ok: false,
      error: 'Verifikasi token Google gagal. Pastikan akun Google dan Client ID sudah benar.'
    });
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  clearSessionCookies(res);
  res.json({ ok: true, message: 'Berhasil logout.' });
});

router.get('/me', requireSessionOnly, (req: AuthenticatedRequest, res: Response) => {
  const csrfToken = ensureCsrfCookie(req, res);
  res.json({ ok: true, user: req.authUser, csrfToken });
});

function normalizeGmailDelegationUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { ok: true, value: '' };
  }
  const withoutHash = trimmed.split('#')[0].trim();
  const match = withoutHash.match(/^https:\/\/mail\.google\.com\/mail\/u\/(\d+)\/d\/([A-Za-z0-9._=-]+)\/?$/);
  if (!match) {
    return {
      ok: false,
      error: 'Format Link Gmail Delegasi tidak valid. Gunakan format: https://mail.google.com/mail/u/<angka>/d/<kode>/'
    };
  }
  return {
    ok: true,
    value: `https://mail.google.com/mail/u/${match[1]}/d/${match[2]}/`
  };
}

/**
 * Update profil milik sendiri saja (Link Gmail Delegasi).
 * Selalu cek akun live tanpa cache dan hanya mengubah akun dari sesi login aktif.
 */
router.patch(
  '/profile',
  requireFreshRoles(['viewer', 'drafter', 'admin', 'owner']),
  async (req: AuthenticatedRequest, res: Response) => {
    const normalized = normalizeGmailDelegationUrl(req.body?.gmailDelegationUrl);
    if (!normalized.ok) {
      res.status(400).json({ ok: false, error: normalized.error });
      return;
    }

    try {
      const myEmail = req.authUser!.email;
      const result = await callAppsScript(
        'updateOwnGmailLink',
        myEmail,
        {
          actorEmail: myEmail,
          gmailDelegationUrl: normalized.value
        },
        req.authUser!.role
      );

      if (!result.ok || !result.user) {
        res.status(result.code === 'FORBIDDEN' ? 403 : 400).json(result);
        return;
      }

      const updatedUser = result.user as AuthUser;
      invalidateUserCache(myEmail);
      setUserCache(updatedUser);
      res.json({ ok: true, user: updatedUser });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menyimpan Link Gmail Delegasi.'
      });
    }
  }
);

export default router;
