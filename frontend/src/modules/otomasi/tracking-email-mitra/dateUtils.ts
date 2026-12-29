import { AuthUser, EmailMitraRow } from './types';

export interface EarliestSendInfo {
  timestamp: number;
  year: string;
  month: string; // '01'..'12'
}

export const MONTH_NAMES: Record<string, string> = {
  '01': 'Januari',
  '02': 'Februari',
  '03': 'Maret',
  '04': 'April',
  '05': 'Mei',
  '06': 'Juni',
  '07': 'Juli',
  '08': 'Agustus',
  '09': 'September',
  '10': 'Oktober',
  '11': 'November',
  '12': 'Desember'
};

export function formatMonthLabel(month: string): string {
  return MONTH_NAMES[month] || month;
}

/**
 * Mengurai format tanggal Indonesia "dd/MM/yyyy HH:mm:ss" atau ISO string.
 */
export function parseIndoDateTime(raw: string): EarliestSendInfo | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  const idMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (idMatch) {
    const day = Number(idMatch[1]);
    const monthNum = Number(idMatch[2]);
    const yearNum = Number(idMatch[3]);
    const hour = Number(idMatch[4] || 0);
    const min = Number(idMatch[5] || 0);
    const sec = Number(idMatch[6] || 0);
    const dt = new Date(yearNum, monthNum - 1, day, hour, min, sec);
    if (!Number.isNaN(dt.getTime())) {
      return {
        timestamp: dt.getTime(),
        year: String(yearNum),
        month: String(monthNum).padStart(2, '0')
      };
    }
  }

  const fallback = new Date(s);
  if (!Number.isNaN(fallback.getTime())) {
    return {
      timestamp: fallback.getTime(),
      year: String(fallback.getFullYear()),
      month: String(fallback.getMonth() + 1).padStart(2, '0')
    };
  }
  return null;
}

/**
 * Mengambil waktu kirim PALING AWAL pada baris (gabungan riwayat P3 & P7).
 */
export function getEarliestSendInfo(row: EmailMitraRow): EarliestSendInfo | null {
  const allItems = [...(row.riwayat?.P3 || []), ...(row.riwayat?.P7 || [])];
  let earliest: EarliestSendInfo | null = null;
  for (const item of allItems) {
    const parsed = parseIndoDateTime(item.waktuKirim);
    if (!parsed) continue;
    if (!earliest || parsed.timestamp < earliest.timestamp) {
      earliest = parsed;
    }
  }
  return earliest;
}

/**
 * Baris dianggap selesai jika:
 * - Mitra tidak dipilih (proyek lanjut ke mitra lain), ATAU
 * - Sudah mencapai tahap P7 (SKM) dengan status Diterima.
 */
export function isRowCompleted(row: EmailMitraRow): boolean {
  if (row.seleksi === 'Mitra Tidak Dipilih') return true;
  if (row.tahap.includes('P7') && row.status === 'Diterima') return true;
  return false;
}

/**
 * Menandai baris belum selesai dari tahun sebelumnya yang ikut ditampilkan pada tahun berjalan.
 */
export function getCarryoverYear(row: EmailMitraRow, currentYear: string): string | null {
  const earliest = getEarliestSendInfo(row);
  if (!earliest) return null;
  if (Number(earliest.year) < Number(currentYear) && !isRowCompleted(row)) {
    return earliest.year;
  }
  return null;
}

export function normalizeGmailDelegationInput(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const withoutHash = trimmed.split('#')[0].trim();
  const match = withoutHash.match(/^https:\/\/mail\.google\.com\/mail\/u\/(\d+)\/d\/([A-Za-z0-9._=-]+)\/?$/);
  if (!match) return null;
  return `https://mail.google.com/mail/u/${match[1]}/d/${match[2]}/`;
}

export function resolveGmailDraftTarget(user: AuthUser): {
  url: string;
  needsSetup: boolean;
  isOwnerFallback: boolean;
} {
  const saved = String(user.gmailDelegationUrl || '').trim();
  if (saved) {
    const clean = saved.split('#')[0].replace(/\/?$/, '/');
    return {
      url: `${clean}#drafts`,
      needsSetup: false,
      isOwnerFallback: false
    };
  }
  if (user.role === 'owner') {
    return {
      url: 'https://mail.google.com/mail/u/0/#drafts',
      needsSetup: false,
      isOwnerFallback: true
    };
  }
  return {
    url: '',
    needsSetup: true,
    isOwnerFallback: false
  };
}
