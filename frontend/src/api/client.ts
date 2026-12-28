import {
  AuthUser,
  CreateDraftResponse,
  DeleteRowResponse,
  ListRowsResponse,
  ProyekInfo,
  SingleRowResponse
} from '../modules/otomasi/tracking-email-mitra/types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function friendlyMessage(raw: string | undefined, status: number): string {
  const msg = (raw || '').trim();

  if (status === 401) {
    return msg || 'Sesi login Anda sudah berakhir. Silakan login kembali.';
  }
  if (status === 403) {
    return msg || 'Anda tidak memiliki izin untuk melakukan tindakan ini.';
  }
  if (status === 502 || status === 504) {
    if (msg.toLowerCase().includes('timeout')) {
      return 'Server membutuhkan waktu terlalu lama untuk merespons. Silakan tunggu sebentar lalu klik Refresh.';
    }
    return msg || 'Tidak dapat terhubung ke layanan Google Sheets/Apps Script saat ini. Coba beberapa saat lagi.';
  }
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
    return 'Koneksi ke server lokal terputus. Pastikan backend (npm run dev di folder backend) sedang berjalan.';
  }
  if (msg.includes('Akses ditolak: token')) {
    return 'Konfigurasi koneksi backend ke Apps Script tidak cocok (token API). Hubungi admin.';
  }
  return msg || 'Terjadi kendala saat memproses permintaan. Silakan coba lagi.';
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : undefined;
    throw new ApiError(friendlyMessage(raw, 0), 0);
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new ApiError(
      'Respons server tidak dapat dibaca. Pastikan server backend berjalan normal.',
      response.status
    );
  }

  if (!response.ok || data.ok === false) {
    const rawError = typeof data.error === 'string' ? data.error : undefined;
    throw new ApiError(friendlyMessage(rawError, response.status), response.status);
  }

  return data as T;
}

export const api = {
  getMe: () => request<{ ok: boolean; user: AuthUser }>('/api/auth/me'),

  login: (username: string, password: string) =>
    request<{ ok: boolean; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }),

  logout: () =>
    request<{ ok: boolean; message: string }>('/api/auth/logout', {
      method: 'POST'
    }),

  listRows: () => request<ListRowsResponse>('/api/email-mitra/rows'),

  lookupProject: (no: string) =>
    request<{ ok: boolean; proyek: ProyekInfo }>(`/api/email-mitra/proyek/${encodeURIComponent(no)}`),

  createRow: (payload: { no: string; mitra: string; email: string; cc: string; pic: string }) =>
    request<SingleRowResponse>('/api/email-mitra/rows', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  editRow: (payload: {
    idKirim?: string;
    row?: number;
    matchNo?: string;
    matchMitra?: string;
    no?: string;
    mitra?: string;
    email: string;
    cc: string;
    pic: string;
    catatan?: string;
  }) =>
    request<SingleRowResponse>('/api/email-mitra/rows', {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  deleteRow: (payload: { idKirim?: string; row?: number; no?: string; mitra?: string }) =>
    request<DeleteRowResponse>('/api/email-mitra/rows', {
      method: 'DELETE',
      body: JSON.stringify(payload)
    }),

  createDraft: (payload: {
    idKirim?: string;
    row?: number;
    no?: string;
    mitra?: string;
    tahap: 'P3' | 'P7';
  }) =>
    request<CreateDraftResponse>('/api/email-mitra/draft', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  refreshRow: (payload: { idKirim?: string; row?: number; no?: string; mitra?: string }) =>
    request<SingleRowResponse>('/api/email-mitra/refresh', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  refreshAll: () =>
    request<ListRowsResponse>('/api/email-mitra/refresh-all', {
      method: 'POST',
      body: JSON.stringify({})
    }),

  cancelRow: (payload: { idKirim?: string; row?: number; no?: string; mitra?: string }) =>
    request<SingleRowResponse>('/api/email-mitra/cancel', {
      method: 'POST',
      body: JSON.stringify(payload)
    })
};
