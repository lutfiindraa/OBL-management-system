import { Router, Response } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { callAppsScript, DraftInfo, resolveDraftUrl } from '../services/appsScript';

const router = Router();

// Semua endpoint di bawah wajib login
router.use(requireAuth);

function sessionUser(req: AuthenticatedRequest): string {
  // Nama user untuk Audit_Log SELALU berasal dari sesi login, bukan dari body request
  return req.authUser!.displayName;
}

router.get('/rows', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await callAppsScript('listRows', sessionUser(req));
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengambil data.' });
  }
});

router.get('/proyek/:no', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const no = String(req.params.no || '').trim();
    if (!no) {
      res.status(400).json({ ok: false, error: 'Parameter No. proyek wajib diisi.' });
      return;
    }
    const result = await callAppsScript('lookupProject', sessionUser(req), { no });
    res.status(result.ok ? 200 : 404).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mencari data proyek.' });
  }
});

router.post('/rows', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const payload = {
      no: String(req.body?.no || '').trim(),
      mitra: String(req.body?.mitra || '').trim(),
      email: String(req.body?.email || '').trim(),
      cc: String(req.body?.cc || '').trim(),
      pic: String(req.body?.pic || '').trim()
    };

    if (!payload.no || !payload.mitra || !payload.email || !payload.pic) {
      res.status(400).json({
        ok: false,
        error: 'Lengkapi No., Nama Mitra, Email PIC Mitra, dan PIC Drafter.'
      });
      return;
    }

    const result = await callAppsScript('createRow', sessionUser(req), payload);
    res.status(result.ok ? 201 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menambah baris.' });
  }
});

router.post('/draft', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tahap = String(req.body?.tahap || '').trim().toUpperCase();
    if (tahap !== 'P3' && tahap !== 'P7') {
      res.status(400).json({ ok: false, error: 'Tahap harus P3 atau P7.' });
      return;
    }

    const payload = {
      idKirim: String(req.body?.idKirim || '').trim(),
      row: req.body?.row ? Number(req.body.row) : undefined,
      no: String(req.body?.no || '').trim(),
      mitra: String(req.body?.mitra || '').trim(),
      tahap
    };

    const result = await callAppsScript('createDraft', sessionUser(req), payload);
    if (result.ok) {
      const draftInfo = result.draftInfo as DraftInfo | undefined;
      result.gmailLink = resolveDraftUrl(draftInfo);
    }
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal membuat draft.' });
  }
});

router.post('/refresh', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const payload = {
      idKirim: String(req.body?.idKirim || '').trim(),
      row: req.body?.row ? Number(req.body.row) : undefined,
      no: String(req.body?.no || '').trim(),
      mitra: String(req.body?.mitra || '').trim()
    };

    const result = await callAppsScript('refreshRow', sessionUser(req), payload);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal refresh baris.' });
  }
});

router.post('/refresh-all', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await callAppsScript('refreshAll', sessionUser(req), {});
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal refresh semua baris.' });
  }
});

router.post('/cancel', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const payload = {
      idKirim: String(req.body?.idKirim || '').trim(),
      row: req.body?.row ? Number(req.body.row) : undefined,
      no: String(req.body?.no || '').trim(),
      mitra: String(req.body?.mitra || '').trim()
    };

    const result = await callAppsScript('cancelRow', sessionUser(req), payload);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal membatalkan baris.' });
  }
});

export default router;
