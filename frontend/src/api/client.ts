import {
  AdminUsersResponse,
  AuthUser,
  CreateDraftResponse,
  DeleteRowResponse,
  ListRowsResponse,
  ProyekInfo,
  SingleRowResponse,
  TrackingAuditEntry,
  UserAuditEntry,
  UserRole,
  UserStatus
} from '../modules/otomasi/tracking-email-mitra/types';

export class ApiError extends Error {
  status: number;
  code?: string;
  accountStatus?: UserStatus;
  constructor(message: string, status: number, code?: string, accountStatus?: UserStatus) {
    super(message);
    this.status = status;
    this.code = code;
    this.accountStatus = accountStatus;
  }
}

const CSRF_COOKIE_NAME = 'obl_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';

function readCookie(name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

function friendlyMessage(raw: string | undefined, status: number): string {
  const msg = (raw || '').trim();

  if (status === 401) {
    return msg || 'Sesi login Anda sudah berakhir. Silakan login kembali dengan Google.';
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
  const method = (options.method || 'GET').toUpperCase();
  const isMutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  const csrfToken = readCookie(CSRF_COOKIE_NAME);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {})
  };
  if (isMutating && csrfToken && !path.startsWith('/api/auth/google')) {
    headers[CSRF_HEADER_NAME] = csrfToken;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: 'include',
      headers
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
    const code = typeof data.code === 'string' ? data.code : undefined;
    const accountStatus =
      typeof data.accountStatus === 'string' ? (data.accountStatus as UserStatus) : undefined;
    throw new ApiError(friendlyMessage(rawError, response.status), response.status, code, accountStatus);
  }

  return data as T;
}

export const api = {
  getMe: () => request<{ ok: boolean; user: AuthUser }>('/api/auth/me'),

  googleLogin: (credential: string) =>
    request<{ ok: boolean; user: AuthUser }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential })
    }),

  logout: () =>
    request<{ ok: boolean; message: string }>('/api/auth/logout', {
      method: 'POST'
    }),

  updateProfile: (gmailDelegationUrl: string) =>
    request<{ ok: boolean; user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ gmailDelegationUrl })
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
    }),

  // ---------- ADMIN ----------
  adminListUsers: () => request<AdminUsersResponse>('/api/admin/users'),

  adminCreateUser: (payload: {
    email: string;
    name?: string;
    role: Exclude<UserRole, 'owner'>;
    picName?: string;
  }) =>
    request<{ ok: boolean; user: AuthUser; picList: string[] }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  adminUpdateUser: (
    email: string,
    payload: {
      name?: string;
      role?: Exclude<UserRole, 'owner'>;
      status?: UserStatus;
      picName?: string;
    }
  ) =>
    request<{ ok: boolean; user: AuthUser; picList: string[] }>(
      `/api/admin/users/${encodeURIComponent(email)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload)
      }
    ),

  adminTransferOwnership: (payload: { targetEmail: string; confirmEmail: string }) =>
    request<{ ok: boolean; oldOwner: AuthUser; newOwner: AuthUser }>(
      '/api/admin/users/transfer-ownership',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    ),

  adminListUserAudit: (limit = 150) =>
    request<{ ok: boolean; logs: UserAuditEntry[] }>(
      `/api/admin/audit?scope=users&limit=${encodeURIComponent(String(limit))}`
    ),

  adminListTrackingAudit: (limit = 150) =>
    request<{ ok: boolean; logs: TrackingAuditEntry[] }>(
      `/api/admin/audit?scope=tracking&limit=${encodeURIComponent(String(limit))}`
    )
};
