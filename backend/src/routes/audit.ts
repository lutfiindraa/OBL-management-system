import { Router, Response } from 'express';
import { AuthenticatedRequest, requireFreshRoles } from '../middleware/auth';
import { callAppsScript } from '../services/appsScript';

const router = Router();

// Audit log hanya untuk Admin dan Owner (cek live tanpa cache)
router.use(requireFreshRoles(['admin', 'owner']));

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const result = await callAppsScript(
      'listAudit',
      req.authUser!.email,
      { limit },
      req.authUser!.role
    );
    res.status(result.ok ? 200 : result.code === 'FORBIDDEN' ? 403 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengambil audit log.' });
  }
});

export default router;
