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
