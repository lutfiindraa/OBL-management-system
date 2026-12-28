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
    const createEmailErr = validateEmailFormat(payload.email, 'Email PIC Mitra', true);
    if (createEmailErr) {
      res.status(400).json({ ok: false, error: createEmailErr });
      return;
    }
    const createCcErr = validateEmailFormat(payload.cc, 'Email CC Tim', false);
    if (createCcErr) {
      res.status(400).json({ ok: false, error: createCcErr });
      return;
    }

    const result = await callAppsScript('createRow', sessionUser(req), payload, req.authUser!.role);
    res.status(result.ok ? 201 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menambah baris.' });
  }
});

function validateEmailFormat(value: string, label: string, required: boolean): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? `${label} wajib diisi.` : null;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const parts = trimmed
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return required ? `${label} wajib diisi.` : null;
  }
  if (required && label === 'Email PIC Mitra' && parts.length > 1) {
    return 'Email PIC Mitra cukup 1 alamat email. Gunakan kolom CC untuk email tambahan.';
  }
  const invalid = parts.filter((p) => !emailRegex.test(p));
  if (invalid.length > 0) {
    return `Format ${label} tidak valid: ${invalid.join(', ')}`;
  }
  return null;
}

router.put('/rows', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const email = String(req.body?.email ?? '').trim();
    const cc = String(req.body?.cc ?? '').trim();
    const pic = String(req.body?.pic ?? '').trim();

    const emailErr = validateEmailFormat(email, 'Email PIC Mitra', true);
    if (emailErr) {
      res.status(400).json({ ok: false, error: emailErr });
      return;
    }
    const ccErr = validateEmailFormat(cc, 'Email CC Tim', false);
    if (ccErr) {
      res.status(400).json({ ok: false, error: ccErr });
      return;
    }
    if (!pic) {
      res.status(400).json({ ok: false, error: 'PIC Drafter wajib dipilih.' });
      return;
    }

    const payload: Record<string, unknown> = {
      idKirim: String(req.body?.idKirim || '').trim(),
      row: req.body?.row ? Number(req.body.row) : undefined,
      // Verifikasi baris awal (untuk baris belum ber-ID)
      matchNo: String(req.body?.matchNo ?? req.body?.no ?? '').trim(),
      matchMitra: String(req.body?.matchMitra ?? req.body?.mitra ?? '').trim(),
      email,
      cc,
      pic
    };

    if (req.body?.no !== undefined) payload.no = String(req.body.no).trim();
    if (req.body?.mitra !== undefined) payload.mitra = String(req.body.mitra).trim();
    if (req.body?.catatan !== undefined) payload.catatan = String(req.body.catatan).trim();

    const result = await callAppsScript('editRow', sessionUser(req), payload, req.authUser!.role);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengubah baris.' });
  }
});

router.delete('/rows', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const payload = {
      idKirim: String(req.body?.idKirim || '').trim(),
      row: req.body?.row ? Number(req.body.row) : undefined,
      no: String(req.body?.no || '').trim(),
      mitra: String(req.body?.mitra || '').trim()
    };

    // Role selalu diambil dari sesi login JWT, bukan dari body request
    const result = await callAppsScript('deleteRow', sessionUser(req), payload, req.authUser!.role);
    if (!result.ok) {
      const status = result.code === 'FORBIDDEN' ? 403 : 400;
      res.status(status).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menghapus baris.' });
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
