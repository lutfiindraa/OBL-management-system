import { config } from '../config';

export interface GasResponse {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
}

export interface DraftInfo {
  draftId?: string;
  messageId?: string;
  threadId?: string;
  draftUrlCandidates?: Array<{ label: string; url: string }>;
  fallbackDraftUrl?: string;
}

/**
 * Memilih URL "Buka Draft di Gmail" berdasarkan GMAIL_DRAFT_LINK_MODE di .env.
 * Selalu menyediakan fallback ke folder Draft akun utama (/u/0/#drafts).
 */
export function resolveDraftUrl(draftInfo?: DraftInfo): { draftUrl: string; fallbackDraftUrl: string; mode: string } {
  const fallback = draftInfo?.fallbackDraftUrl || config.gmailDraftFallbackUrl;
  const mode = config.gmailDraftLinkMode;

  if (!draftInfo) {
    return { draftUrl: fallback, fallbackDraftUrl: fallback, mode: 'fallback' };
  }

  if (mode === 'messageId' && draftInfo.messageId) {
    return {
      draftUrl: `https://mail.google.com/mail/u/0/#drafts?compose=${encodeURIComponent(draftInfo.messageId)}`,
      fallbackDraftUrl: fallback,
      mode
    };
  }
  if (mode === 'draftId' && draftInfo.draftId) {
    return {
      draftUrl: `https://mail.google.com/mail/u/0/#drafts?compose=${encodeURIComponent(draftInfo.draftId)}`,
      fallbackDraftUrl: fallback,
      mode
    };
  }
  if (mode === 'threadId' && draftInfo.threadId) {
    return {
      draftUrl: `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(draftInfo.threadId)}`,
      fallbackDraftUrl: fallback,
      mode
    };
  }

  return { draftUrl: fallback, fallbackDraftUrl: fallback, mode: 'fallback' };
}

/**
 * Memanggil Google Apps Script Web App (doPost) dengan token rahasia dari .env.
 * Parameter `user` WAJIB berasal dari sesi login backend (req.authUser.displayName),
 * bukan dari body request browser.
 */
export async function callAppsScript(
  action: string,
  user: string,
  payload: Record<string, unknown> = {},
  role?: string
): Promise<GasResponse> {
  if (!config.gasWebAppUrl || !config.gasApiToken) {
    throw new Error('GAS_WEB_APP_URL atau GAS_API_TOKEN belum diisi di backend/.env.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(config.gasWebAppUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      },
      body: JSON.stringify({
        token: config.gasApiToken,
        action,
        user,
        role: role || 'drafter',
        payload
      }),
      redirect: 'follow',
      signal: controller.signal
    });

    const text = await response.text();
    let data: GasResponse;
    try {
      data = JSON.parse(text) as GasResponse;
    } catch {
      throw new Error(
        `Respons Apps Script bukan JSON valid (HTTP ${response.status}). ` +
        'Pastikan deployment Web App diset ke "Anyone" dan URL berakhir dengan /exec.'
      );
    }

    return data;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Koneksi ke Apps Script timeout (lebih dari 60 detik). Silakan coba lagi.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
