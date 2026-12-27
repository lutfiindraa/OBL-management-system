import { Router, Response } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { callAppsScript } from '../services/appsScript';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const result = await callAppsScript('listAudit', req.authUser!.displayName, { limit });
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengambil audit log.' });
  }
});

export default router;
