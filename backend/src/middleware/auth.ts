import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { PublicUser } from '../services/userStore';

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
}

export function signSessionToken(user: PublicUser): string {
  if (!config.jwtSecret) {
    throw new Error('JWT_SECRET belum dikonfigurasi di backend/.env.');
  }
  return jwt.sign(
    {
      username: user.username,
      displayName: user.displayName,
      role: user.role
    },
    config.jwtSecret,
    { expiresIn: '12h' }
  );
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = req.cookies?.[config.cookieName];
  if (!token) {
    res.status(401).json({ ok: false, error: 'Silakan login terlebih dahulu.' });
    return;
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret) as PublicUser;
    if (!payload || !payload.username || !payload.displayName) {
      res.status(401).json({ ok: false, error: 'Sesi login tidak valid.' });
      return;
    }
    req.authUser = {
      username: payload.username,
      displayName: payload.displayName,
      role: payload.role
    };
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Sesi login berakhir. Silakan login kembali.' });
  }
}
