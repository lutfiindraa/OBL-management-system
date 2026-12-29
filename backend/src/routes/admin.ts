import { Router, Response } from 'express';
import { AuthenticatedRequest, requireFreshRoles } from '../middleware/auth';
import { callAppsScript } from '../services/appsScript';
import { invalidateUserCache } from '../services/userDirectory';
import { AuthUser } from '../types/user';

const router = Router();

// Semua endpoint admin wajib cek role & status LIVE tanpa cache
router.use(requireFreshRoles(['admin', 'owner']));

function actorEmail(req: AuthenticatedRequest): string {
  return req.authUser!.email;
}

function actorRole(req: AuthenticatedRequest): string {
  return req.authUser!.role;
}

router.get('/users', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await callAppsScript('listUsers', actorEmail(req), {}, actorRole(req));
    if (!result.ok) {
      res.status(result.code === 'FORBIDDEN' ? 403 : 400).json(result);
      return;
    }
    const users = (result.users as AuthUser[]) || [];
    const pendingCount = users.filter((u) => u.status === 'pending').length;
    res.json({ ...result, pendingCount });
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengambil daftar user.' });
  }
});

router.post('/users', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const role = String(req.body?.role || 'viewer').trim().toLowerCase();
    const picName = String(req.body?.picName || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ ok: false, error: 'Format email tidak valid.' });
      return;
    }
    if (role === 'owner') {
      res.status(403).json({
        ok: false,
        code: 'FORBIDDEN',
        error: 'Role Owner tidak bisa diberikan melalui pendaftaran user. Gunakan Pindahkan Ownership.'
      });
      return;
    }
    if (!['admin', 'drafter', 'viewer'].includes(role)) {
      res.status(400).json({ ok: false, error: 'Role tidak valid (admin, drafter, atau viewer).' });
      return;
    }
    if (role === 'drafter' && !picName) {
      res.status(400).json({ ok: false, error: 'Pilih nama PIC Drafter untuk akun dengan role Drafter.' });
      return;
    }

    const result = await callAppsScript(
      'createUser',
      actorEmail(req),
      {
        actorEmail: actorEmail(req),
        email,
        name,
        role,
        picName
      },
      actorRole(req)
    );

    if (!result.ok) {
      res.status(result.code === 'FORBIDDEN' ? 403 : 400).json(result);
      return;
    }

    invalidateUserCache(email);
    res.status(201).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mendaftarkan user.' });
  }
});

router.patch('/users/:email', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const email = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    if (!email) {
      res.status(400).json({ ok: false, error: 'Email user tujuan wajib diisi.' });
      return;
    }

    const payload: Record<string, unknown> = {
      actorEmail: actorEmail(req),
      email
    };

    if (req.body?.name !== undefined) payload.name = String(req.body.name || '').trim();
    if (req.body?.role !== undefined) {
      const role = String(req.body.role || '').trim().toLowerCase();
      if (role === 'owner') {
        res.status(403).json({
          ok: false,
          code: 'FORBIDDEN',
          error: 'Role Owner hanya dapat dipindahkan melalui fitur Pindahkan Ownership.'
        });
        return;
      }
      payload.role = role;
    }
    if (req.body?.status !== undefined) payload.status = String(req.body.status || '').trim().toLowerCase();
    if (req.body?.picName !== undefined) payload.picName = String(req.body.picName || '').trim();

    const result = await callAppsScript('updateUser', actorEmail(req), payload, actorRole(req));
    if (!result.ok) {
      res.status(result.code === 'FORBIDDEN' ? 403 : 400).json(result);
      return;
    }

    invalidateUserCache(email);
    res.json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal memperbarui user.' });
  }
});

router.post('/users/transfer-ownership', requireFreshRoles(['owner']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetEmail = String(req.body?.targetEmail || '').trim().toLowerCase();
    const confirmEmail = String(req.body?.confirmEmail || '').trim().toLowerCase();

    if (!targetEmail) {
      res.status(400).json({ ok: false, error: 'Pilih akun tujuan ownership.' });
      return;
    }
    if (confirmEmail !== targetEmail) {
      res.status(400).json({
        ok: false,
        error: 'Konfirmasi email tidak cocok. Ketik ulang email tujuan dengan tepat.'
      });
      return;
    }

    const result = await callAppsScript(
      'transferOwnership',
      actorEmail(req),
      {
        actorEmail: actorEmail(req),
        targetEmail
      },
      actorRole(req)
    );

    if (!result.ok) {
      res.status(result.code === 'FORBIDDEN' ? 403 : 400).json(result);
      return;
    }

    invalidateUserCache();
    res.json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal memindahkan ownership.' });
  }
});

router.get('/audit', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 150, 1), 500);
    const scope = String(req.query.scope || 'users').trim().toLowerCase();
    const action = scope === 'tracking' ? 'listAudit' : 'listUserAudit';
    const result = await callAppsScript(action, actorEmail(req), { limit }, actorRole(req));
    if (!result.ok) {
      res.status(result.code === 'FORBIDDEN' ? 403 : 400).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengambil audit log.' });
  }
});

export default router;
