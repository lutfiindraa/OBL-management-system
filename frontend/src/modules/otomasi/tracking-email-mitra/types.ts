export type UserRole = 'owner' | 'admin' | 'drafter' | 'viewer';
export type UserStatus = 'pending' | 'active' | 'disabled' | 'rejected';

export interface AuthUser {
  row?: number;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  picName: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  lastLoginAt?: string;
  gmailDelegationUrl?: string;
}

export interface UserAuditEntry {
  waktu: string;
  aktor: string;
  aksi: string;
  targetEmail: string;
  detail: string;
}

export interface TrackingAuditEntry {
  waktu: string;
  user: string;
  aksi: string;
  target: string;
  hasil: string;
}

export interface AdminUsersResponse {
  ok: boolean;
  users: AuthUser[];
  picList: string[];
  pendingCount: number;
  error?: string;
}

export interface RiwayatItem {
  siklus: string;
  rev: number;
  waktuKirim: string;
  waktuTerima: string;
  hk: number | string;
  lampiran: string;
}

export interface DraftUrlCandidate {
  label: string;
  url: string;
}

export interface DraftInfo {
  draftId?: string;
  messageId?: string;
  threadId?: string;
  draftUrlCandidates?: DraftUrlCandidate[];
  fallbackDraftUrl?: string;
}

export interface GmailLinkResult {
  draftUrl: string;
  fallbackDraftUrl: string;
  mode: string;
}

export interface EmailMitraRow {
  row: number;
  idKirim: string;
  no: string;
  customer: string;
  perihal: string;
  witel: string;
  segmen: string;
  link: string;
  mitra: string;
  email: string;
  cc: string;
  pic: string;
  tahap: string;
  revisi: string;
  status: string;
  seleksi: string;
  catatan: string;
  hkP3: number | string;
  hkP7: number | string;
  hkTotal: number | string;
  waktuDraft: string;
  draftId: string;
  threadId: string;
  draftUrlCandidates: DraftUrlCandidate[];
  fallbackDraftUrl: string;
  pernahTerkirim: boolean;
  riwayat: {
    P3: RiwayatItem[];
    P7: RiwayatItem[];
  };
}

export interface ListRowsResponse {
  ok: boolean;
  updatedAt: string;
  rows: EmailMitraRow[];
  summary: Record<string, number>;
  options: {
    pic: string[];
    witel: string[];
    status: string[];
    tahap: string[];
    seleksi: string[];
  };
  picList: string[];
  fallbackDraftUrl: string;
  error?: string;
}

export interface ProyekInfo {
  no: string;
  customer: string;
  perihal: string;
  witel: string;
  segmen: string;
  link: string;
}

export interface CreateDraftResponse {
  ok: boolean;
  row?: EmailMitraRow;
  draftInfo?: DraftInfo;
  gmailLink?: GmailLinkResult;
  error?: string;
}

export interface SingleRowResponse {
  ok: boolean;
  row?: EmailMitraRow;
  draftReset?: boolean;
  detail?: string;
  error?: string;
}

export interface DeleteRowResponse {
  ok: boolean;
  deleted?: {
    idKirim: string;
    no: string;
    customer: string;
    mitra: string;
    status: string;
  };
  archivedTo?: string;
  error?: string;
}
