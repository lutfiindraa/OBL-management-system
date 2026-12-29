import { Router, Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config';
import {
  AuthenticatedRequest,
  clearSessionCookies,
  ensureCsrfCookie,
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

export default router;
