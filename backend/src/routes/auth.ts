import { Router, Request, Response } from 'express';
import { config } from '../config';
import { verifyPassword } from '../utils/password';
import { findUserByUsername, toPublicUser } from '../services/userStore';
import { AuthenticatedRequest, requireAuth, signSessionToken } from '../middleware/auth';

const router = Router();

router.post('/login', (req: Request, res: Response) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    res.status(400).json({ ok: false, error: 'Username dan password wajib diisi.' });
    return;
  }

  const user = findUserByUsername(username);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ ok: false, error: 'Username atau password salah.' });
    return;
  }

  const publicUser = toPublicUser(user);
  const token = signSessionToken(publicUser);

  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 12 * 60 * 60 * 1000
  });

  res.json({ ok: true, user: publicUser });
});

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure
  });
  res.json({ ok: true, message: 'Berhasil logout.' });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ ok: true, user: req.authUser });
});

export default router;
