import fs from 'fs';
import path from 'path';
import { config } from '../config';

export type UserRole = 'admin' | 'drafter';

export interface StoredUser {
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
}

export interface PublicUser {
  username: string;
  displayName: string;
  role: UserRole;
}

export const DEFAULT_ACCOUNTS: Array<{ username: string; displayName: string; role: UserRole }> = [
  { username: 'admin', displayName: 'admin', role: 'admin' },
  { username: 'maria', displayName: 'Maria', role: 'drafter' },
  { username: 'gina', displayName: 'Gina', role: 'drafter' },
  { username: 'dewi', displayName: 'Dewi', role: 'drafter' },
  { username: 'puput', displayName: 'Puput', role: 'drafter' },
  { username: 'lutfi', displayName: 'Lutfi', role: 'drafter' },
  { username: 'rio', displayName: 'Rio', role: 'drafter' }
];

export function loadUsers(): StoredUser[] {
  if (!fs.existsSync(config.usersFile)) {
    return [];
  }
  const raw = fs.readFileSync(config.usersFile, 'utf-8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Format file users.json tidak valid (harus berupa array).');
  }
  return parsed as StoredUser[];
}

export function saveUsers(users: StoredUser[]): void {
  const dir = path.dirname(config.usersFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(config.usersFile, JSON.stringify(users, null, 2), 'utf-8');
}

export function findUserByUsername(username: string): StoredUser | undefined {
  const target = username.trim().toLowerCase();
  if (!target) return undefined;
  return loadUsers().find((u) => u.username.toLowerCase() === target);
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    username: user.username,
    displayName: user.displayName,
    role: user.role
  };
}
