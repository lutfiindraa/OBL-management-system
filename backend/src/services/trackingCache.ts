import { callAppsScript, GasResponse } from './appsScript';

const TRACKING_CACHE_TTL_MS = 30 * 1000; // 30 detik

interface TrackingCacheEntry {
  data: GasResponse;
  expiresAt: number;
}

let cachedRows: TrackingCacheEntry | null = null;
let inFlightFetch: Promise<GasResponse> | null = null;

/**
 * Mengosongkan cache data tracking bersama.
 * Wajib dipanggil segera setelah setiap aksi tulis berhasil.
 */
export function invalidateTrackingCache(): void {
  cachedRows = null;
}

export function setTrackingCache(data: GasResponse): void {
  if (!data || !data.ok) return;
  cachedRows = {
    data,
    expiresAt: Date.now() + TRACKING_CACHE_TTL_MS
  };
}

/**
 * Mengambil data tracking dari cache bersama (TTL 30 detik) atau Apps Script.
 * Pengecekan izin/role tetap wajib dilakukan pada SETIAP request sebelum memanggil fungsi ini.
 */
export async function getTrackingRowsCached(userLabel: string, role: string): Promise<GasResponse> {
  if (cachedRows && cachedRows.expiresAt > Date.now()) {
    return cachedRows.data;
  }

  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = callAppsScript('listRows', userLabel, {}, role)
    .then((res) => {
      if (res.ok) {
        setTrackingCache(res);
      }
      return res;
    })
    .finally(() => {
      inFlightFetch = null;
    });

  return inFlightFetch;
}
