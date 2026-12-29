import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  X
} from 'lucide-react';
import { api, ApiError } from '../../../api/client';
import { AddRowModal } from './AddRowModal';
import { ConfirmModal } from './ConfirmModal';
import { DataTable, rowKey, SortKey } from './DataTable';
import {
  formatMonthLabel,
  getCarryoverYear,
  getEarliestSendInfo,
  resolveGmailDraftTarget
} from './dateUtils';
import { EditRowModal } from './EditRowModal';
import { FiltersBar, FilterState } from './FiltersBar';
import { RowDetailDrawer } from './RowDetailDrawer';
import { SummaryCards } from './SummaryCards';
import { AuthUser, EmailMitraRow } from './types';

const CURRENT_YEAR = String(new Date().getFullYear());

const INITIAL_FILTERS: FilterState = {
  tahun: CURRENT_YEAR,
  bulan: '',
  search: '',
  status: '',
  pic: '',
  witel: '',
  tahap: '',
  seleksi: ''
};

const AUTO_REFRESH_SECONDS = 60;

interface LastDraftBanner {
  idKirim: string;
  mitra: string;
  customer: string;
  tahap: 'P3' | 'P7';
}

interface Notice {
  type: 'success' | 'error' | 'info';
  message: string;
}

function parseNumericNo(no: string): number {
  const cleaned = String(no || '').trim().replace(/,/g, '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

export function TrackingEmailMitraPage({
  user,
  onSessionExpired,
  onAccountBlocked,
  onOpenProfile
}: {
  user: AuthUser;
  onSessionExpired: (msg?: string) => void;
  onAccountBlocked?: () => Promise<void>;
  onOpenProfile: () => void;
}) {
  const isViewer = user.role === 'viewer';
  const defaultPicForAdd = user.role === 'drafter' ? user.picName : '';
  const gmailTarget = resolveGmailDraftTarget(user);
  const [rows, setRows] = useState<EmailMitraRow[]>([]);
  const [options, setOptions] = useState({
    status: ['Belum Ada Draft', 'Draft Siap', 'Menunggu Balasan', 'Dibalas Tanpa Lampiran', 'Diterima'],
    pic: [] as string[],
    witel: [] as string[],
    tahap: [] as string[],
    seleksi: [] as string[]
  });
  const [picList, setPicList] = useState<string[]>([]);
  const [updatedAt, setUpdatedAt] = useState('');

  const [loading, setLoading] = useState(true);
  const [busyGlobal, setBusyGlobal] = useState(false);
  const [busyRowKey, setBusyRowKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [lastDraft, setLastDraft] = useState<LastDraftBanner | null>(null);

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [sort, setSort] = useState<SortKey>('row_desc');
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EmailMitraRow | null>(null);
  const [detailRow, setDetailRow] = useState<EmailMitraRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EmailMitraRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmailMitraRow | null>(null);
  const [countdown, setCountdown] = useState(AUTO_REFRESH_SECONDS);
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  const isBusy = busyGlobal || busyRowKey !== null;
  const pausedForModal =
    addOpen ||
    editTarget !== null ||
    cancelTarget !== null ||
    deleteTarget !== null ||
    isBusy ||
    isTabHidden;

  useEffect(() => {
    const handleVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const applyListData = useCallback(
    (res: {
      rows: EmailMitraRow[];
      summary: Record<string, number>;
      options: typeof options;
      picList: string[];
      updatedAt: string;
    }) => {
      setRows(res.rows || []);
      if (res.options) setOptions(res.options);
      if (res.picList) setPicList(res.picList);
      setUpdatedAt(res.updatedAt || '');
      setCountdown(AUTO_REFRESH_SECONDS);

      setDetailRow((prev) => {
        if (!prev) return null;
        const updated = (res.rows || []).find((x) =>
          prev.idKirim ? x.idKirim === prev.idKirim : x.row === prev.row
        );
        return updated || null;
      });
    },
    []
  );

  const fetchRows = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.listRows();
        if (isMountedRef.current) {
          applyListData(res);
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        if (err instanceof ApiError && err.status === 401) {
          onSessionExpired(err.message);
          return;
        }
        if (err instanceof ApiError && err.status === 403 && err.accountStatus && onAccountBlocked) {
          await onAccountBlocked();
          return;
        }
        if (!silent) {
          setNotice({
            type: 'error',
            message: err instanceof Error ? err.message : 'Gagal memuat data Tracking Email Mitra.'
          });
        }
      } finally {
        if (isMountedRef.current && !silent) setLoading(false);
      }
    },
    [applyListData, onSessionExpired, onAccountBlocked]
  );

  useEffect(() => {
    void fetchRows(false);
  }, [fetchRows]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (pausedForModal) return;
      setCountdown((prev) => {
        if (prev <= 1) {
          void fetchRows(true);
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pausedForModal, fetchRows]);

  // Pilihan Tahun dan Bulan mengikuti data (selalu sertakan tahun berjalan)
  const periodOptions = useMemo(() => {
    const yearSet = new Set<string>([CURRENT_YEAR]);
    rows.forEach((r) => {
      const earliest = getEarliestSendInfo(r);
      if (earliest) yearSet.add(earliest.year);
    });
    const tahun = Array.from(yearSet).sort((a, b) => Number(b) - Number(a));

    const monthSet = new Set<string>();
    rows.forEach((r) => {
      const earliest = getEarliestSendInfo(r);
      if (!earliest) return;
      if (filters.tahun === 'all' || earliest.year === filters.tahun) {
        monthSet.add(earliest.month);
      }
    });
    const bulan = Array.from(monthSet).sort((a, b) => Number(a) - Number(b));

    return { tahun, bulan };
  }, [rows, filters.tahun]);

  // Filter dasar (Tahun, Bulan, Pencarian, PIC, Witel, Tahap, Seleksi) — dipakai untuk summary & tabel
  const baseFilteredRows = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return rows.filter((r) => {
      const earliest = getEarliestSendInfo(r);

      if (filters.tahun !== 'all') {
        const isCurrentYear = filters.tahun === CURRENT_YEAR;
        if (!earliest) {
          // Baris belum terkirim tetap tampil pada tahun berjalan (saat bulan = Semua)
          if (!isCurrentYear || filters.bulan) return false;
        } else if (earliest.year === filters.tahun) {
          if (filters.bulan && earliest.month !== filters.bulan) return false;
        } else {
          // Baris belum selesai dari tahun sebelumnya tetap tampil di tahun berjalan (saat bulan = Semua)
          const carryover = isCurrentYear ? getCarryoverYear(r, CURRENT_YEAR) : null;
          if (!carryover || filters.bulan) return false;
        }
      } else if (filters.bulan) {
        if (!earliest || earliest.month !== filters.bulan) return false;
      }

      if (filters.pic && r.pic !== filters.pic) return false;
      if (filters.witel && r.witel !== filters.witel) return false;
      if (filters.tahap && r.tahap !== filters.tahap) return false;
      if (filters.seleksi && r.seleksi !== filters.seleksi) return false;

      if (q) {
        const hay = [
          r.idKirim,
          r.no,
          r.customer,
          r.perihal,
          r.mitra,
          r.email,
          r.cc,
          r.witel,
          r.pic,
          r.catatan
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, filters.tahun, filters.bulan, filters.search, filters.pic, filters.witel, filters.tahap, filters.seleksi]);

  // Kartu ringkasan mengikuti filter Tahun, Bulan, pencarian, dan filter non-status lainnya
  const filteredSummary = useMemo(() => {
    const counts: Record<string, number> = {
      total: baseFilteredRows.length,
      'Belum Ada Draft': 0,
      'Draft Siap': 0,
      'Menunggu Balasan': 0,
      'Dibalas Tanpa Lampiran': 0,
      Diterima: 0
    };
    baseFilteredRows.forEach((r) => {
      const st = r.status || 'Belum Ada Draft';
      counts[st] = (counts[st] ?? 0) + 1;
    });
    return counts;
  }, [baseFilteredRows]);

  const filteredAndSortedRows = useMemo(() => {
    const filtered = baseFilteredRows.filter((r) => {
      if (filters.status) {
        const st = r.status || 'Belum Ada Draft';
        if (st !== filters.status) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sort === 'row_asc') return a.row - b.row;
      if (sort === 'row_desc') return b.row - a.row;

      const na = parseNumericNo(a.no);
      const nb = parseNumericNo(b.no);
      const aValid = !Number.isNaN(na);
      const bValid = !Number.isNaN(nb);

      if (!aValid && !bValid) return b.row - a.row;
      if (!aValid) return 1;
      if (!bValid) return -1;

      if (na !== nb) {
        return sort === 'no_asc' ? na - nb : nb - na;
      }
      return b.row - a.row;
    });

    return sorted;
  }, [baseFilteredRows, filters.status, sort]);

  const handleRefreshAll = async () => {
    setNotice(null);
    setBusyGlobal(true);
    try {
      const res = await api.refreshAll();
      applyListData(res);
      setNotice({
        type: 'success',
        message: 'Semua baris aktif berhasil disinkronkan dengan Gmail.'
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menjalankan Refresh Semua.'
      });
    } finally {
      setBusyGlobal(false);
    }
  };

  const handleDraft = async (row: EmailMitraRow, tahap: 'P3' | 'P7') => {
    const key = rowKey(row);
    setNotice(null);
    setBusyRowKey(key);
    try {
      const res = await api.createDraft({
        idKirim: row.idKirim || undefined,
        row: row.idKirim ? undefined : row.row,
        no: row.idKirim ? undefined : row.no,
        mitra: row.idKirim ? undefined : row.mitra,
        tahap
      });

      if (res.row) {
        setLastDraft({
          idKirim: res.row.idKirim,
          mitra: res.row.mitra,
          customer: res.row.customer,
          tahap
        });
      }

      setNotice({
        type: 'success',
        message: `Draft ${tahap} untuk ${row.mitra} berhasil dibuat.`
      });

      await fetchRows(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : `Gagal membuat draft ${tahap}.`
      });
      await fetchRows(true);
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleRefreshRow = async (row: EmailMitraRow) => {
    const key = rowKey(row);
    setNotice(null);
    setBusyRowKey(key);
    try {
      const res = await api.refreshRow({
        idKirim: row.idKirim || undefined,
        row: row.idKirim ? undefined : row.row,
        no: row.idKirim ? undefined : row.no,
        mitra: row.idKirim ? undefined : row.mitra
      });
      setNotice({
        type: 'success',
        message: `Baris ${row.idKirim || row.mitra} sudah di-refresh (Status: ${
          res.row?.status || 'Belum Ada Draft'
        }).`
      });
      await fetchRows(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal me-refresh baris ini.'
      });
      await fetchRows(true);
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    const key = rowKey(target);
    setNotice(null);
    setBusyRowKey(key);
    try {
      const cancelRes = await api.cancelRow({
        idKirim: target.idKirim || undefined,
        row: target.idKirim ? undefined : target.row,
        no: target.idKirim ? undefined : target.no,
        mitra: target.idKirim ? undefined : target.mitra
      });
      setCancelTarget(null);
      if (lastDraft && lastDraft.idKirim === target.idKirim) {
        setLastDraft(null);
      }
      setNotice({
        type: 'success',
        message:
          cancelRes.detail ||
          `Draft untuk ${target.idKirim || target.mitra} berhasil dibatalkan dan dikembalikan ke tahap sebelumnya.`
      });
      await fetchRows(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setCancelTarget(null);
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal membatalkan baris.'
      });
      await fetchRows(true);
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const key = rowKey(target);
    setNotice(null);
    setBusyRowKey(key);
    try {
      await api.deleteRow({
        idKirim: target.idKirim || undefined,
        row: target.idKirim ? undefined : target.row,
        no: target.idKirim ? undefined : target.no,
        mitra: target.idKirim ? undefined : target.mitra
      });
      setDeleteTarget(null);
      if (lastDraft && lastDraft.idKirim === target.idKirim) {
        setLastDraft(null);
      }
      if (detailRow && rowKey(detailRow) === key) {
        setDetailRow(null);
      }
      setNotice({
        type: 'success',
        message: `Baris No. ${target.no} (${target.mitra}) berhasil diarsipkan ke Arsip_Tracking lalu dihapus.`
      });
      await fetchRows(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setDeleteTarget(null);
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghapus baris.'
      });
      await fetchRows(true);
    } finally {
      setBusyRowKey(null);
    }
  };

  return (
    <>
      <header className="topbar">
        <div className="topbar-title">
          <h1>Tracking Email Mitra</h1>
          <p>Otomasi permintaan dokumen SPH (P3) &amp; SKM (P7) berbasis Google Sheet</p>
        </div>

        <div className="topbar-right">
          <div className="period-pill" role="group" aria-label="Filter periode utama">
            <Calendar size={14} className="period-pill-icon" aria-hidden="true" />
            <select
              id="filter-tahun"
              className="period-pill-select"
              aria-label="Filter Tahun"
              value={filters.tahun}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, tahun: e.target.value, bulan: '' }))
              }
            >
              <option value="all">Semua Tahun</option>
              {periodOptions.tahun.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            <span className="period-pill-divider" aria-hidden="true" />
            <select
              id="filter-bulan"
              className="period-pill-select"
              aria-label="Filter Bulan"
              value={filters.bulan}
              onChange={(e) => setFilters((prev) => ({ ...prev, bulan: e.target.value }))}
            >
              <option value="">Semua Bulan</option>
              {periodOptions.bulan.map((v) => (
                <option key={v} value={v}>
                  {formatMonthLabel(v)}
                </option>
              ))}
            </select>
          </div>

          <div className="refresh-meta" title="Data dimuat ulang otomatis tiap 60 detik saat tab aktif">
            <Clock size={13} />
            <span>
              {updatedAt ? `Update: ${updatedAt.slice(11, 19)}` : 'Memuat...'} ·{' '}
              {isTabHidden ? 'Dijeda (tab tidak aktif)' : `Muat ulang dalam ${countdown} dtk`}
            </span>
          </div>

          {!isViewer && (
            <>
              <button
                type="button"
                className="btn btn-secondary topbar-btn"
                disabled={isBusy}
                onClick={handleRefreshAll}
              >
                {busyGlobal ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                Refresh Semua
              </button>

              <button
                type="button"
                className="btn btn-primary topbar-btn"
                disabled={isBusy}
                onClick={() => setAddOpen(true)}
              >
                <Plus size={15} />
                Tambah Baris
              </button>
            </>
          )}
        </div>
      </header>

      <div className="page-body">
        {notice && (
          <div className={`alert alert-${notice.type}`} role="status">
            <div className="alert-body">
              {notice.type === 'error' ? (
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              ) : (
                <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              )}
              <span>{notice.message}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setNotice(null)}
              aria-label="Tutup pesan"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {lastDraft && (
          <div className="draft-banner">
            <div className="draft-banner-top">
              <div className="draft-banner-title">
                <CheckCircle2 size={18} color="#16a34a" />
                <span>
                  Draft {lastDraft.tahap} siap: <b>{lastDraft.mitra || '-'}</b> —{' '}
                  {lastDraft.customer || '-'}
                </span>
              </div>

              <div className="draft-banner-actions">
                {gmailTarget.needsSetup ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={onOpenProfile}
                  >
                    Isi Link Gmail Delegasi
                  </button>
                ) : (
                  <a
                    href={gmailTarget.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    <ExternalLink size={14} />
                    Buka Draft di Gmail
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setLastDraft(null)}
                  title="Tutup banner"
                  aria-label="Tutup banner"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            {gmailTarget.needsSetup && (
              <div className="draft-banner-hint">
                Link Gmail Delegasi Anda belum diisi. Klik <b>Isi Link Gmail Delegasi</b> (atau
                menu Profil di kiri bawah) agar tombol langsung membuka folder Draft delegasi.
              </div>
            )}
          </div>
        )}

        <SummaryCards
          summary={filteredSummary}
          selectedStatus={filters.status}
          onSelectStatus={(status) => setFilters((prev) => ({ ...prev, status }))}
        />

        <FiltersBar
          filters={filters}
          defaultYear={CURRENT_YEAR}
          options={options}
          onChange={setFilters}
          onReset={() => setFilters(INITIAL_FILTERS)}
        />

        <DataTable
          rows={filteredAndSortedRows}
          totalRows={rows.length}
          currentYear={CURRENT_YEAR}
          activeYearFilter={filters.tahun}
          loading={loading}
          busyGlobal={busyGlobal}
          busyRowKey={busyRowKey}
          userRole={user.role}
          sort={sort}
          onSortChange={setSort}
          onDraft={handleDraft}
          onRefreshRow={handleRefreshRow}
          onEditRow={setEditTarget}
          onRequestCancel={setCancelTarget}
          onRequestDelete={setDeleteTarget}
          onOpenDetail={setDetailRow}
        />
      </div>

      <AddRowModal
        open={addOpen}
        picList={picList}
        defaultPic={defaultPicForAdd}
        lockPic={user.role === 'drafter' && Boolean(user.picName)}
        onClose={() => setAddOpen(false)}
        onCreated={async (created) => {
          setNotice({
            type: 'success',
            message: `Baris baru untuk ${created.mitra} (No. ${created.no}) berhasil ditambahkan.`
          });
          await fetchRows(true);
        }}
        onSessionExpired={onSessionExpired}
      />

      <EditRowModal
        row={editTarget}
        picList={picList}
        onClose={() => setEditTarget(null)}
        onSaved={async (updated, draftReset) => {
          if (draftReset) {
            setLastDraft(null);
            setNotice({
              type: 'info',
              message: `Perubahan untuk ${updated.mitra} (No. ${updated.no}) tersimpan. Draft lama telah dihapus dan ID_Kirim direset — silakan buat draft ulang.`
            });
          } else {
            setNotice({
              type: 'success',
              message: `Perubahan untuk ${updated.mitra} (No. ${updated.no}) berhasil disimpan.`
            });
          }
          await fetchRows(true);
        }}
        onSessionExpired={onSessionExpired}
      />

      <ConfirmModal
        open={cancelTarget !== null}
        title="Konfirmasi Batalkan Draft"
        message={
          cancelTarget
            ? `Batalkan draft untuk ${cancelTarget.mitra} (${
                cancelTarget.idKirim || `Baris ${cancelTarget.row}`
              })? Draft di Gmail akan dihapus dan baris akan mundur satu langkah ke tahap/siklus sebelumnya. Jika ternyata email sudah terkirim di Gmail, pembatalan akan ditolak otomatis.`
            : ''
        }
        confirmLabel="Ya, Batalkan Draft"
        loadingLabel="Membatalkan..."
        loading={cancelTarget !== null && busyRowKey === rowKey(cancelTarget)}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="Konfirmasi Hapus Baris"
        confirmLabel="Ya, Arsipkan & Hapus"
        loadingLabel="Menghapus..."
        loading={deleteTarget !== null && busyRowKey === rowKey(deleteTarget)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      >
        {deleteTarget && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, color: 'var(--text-main)', lineHeight: 1.55 }}>
              Baris berikut akan disalin ke tab <b>Arsip_Tracking</b> sebelum dihapus dari
              Tracking_Email_Mitra. Draft Gmail (jika ada) juga akan dihapus.
            </p>
            <div className="confirm-target-box">
              <div>
                <span>No. Proyek</span>
                <strong>{deleteTarget.no || '-'}</strong>
              </div>
              <div>
                <span>Customer</span>
                <strong>{deleteTarget.customer || '-'}</strong>
              </div>
              <div>
                <span>Nama Mitra</span>
                <strong>{deleteTarget.mitra || '-'}</strong>
              </div>
            </div>
          </div>
        )}
      </ConfirmModal>

      <RowDetailDrawer
        row={detailRow}
        user={user}
        onOpenProfile={onOpenProfile}
        onClose={() => setDetailRow(null)}
      />
    </>
  );
}
