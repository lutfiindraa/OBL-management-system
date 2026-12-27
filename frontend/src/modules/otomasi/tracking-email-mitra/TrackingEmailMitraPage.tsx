import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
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
import { DataTable, rowKey } from './DataTable';
import { FiltersBar, FilterState } from './FiltersBar';
import { RowDetailDrawer } from './RowDetailDrawer';
import { SummaryCards } from './SummaryCards';
import { DraftInfo, EmailMitraRow, GmailLinkResult } from './types';

const INITIAL_FILTERS: FilterState = {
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
  tahap: 'P3' | 'P7';
  gmailLink: GmailLinkResult;
  draftInfo?: DraftInfo;
}

interface Notice {
  type: 'success' | 'error' | 'info';
  message: string;
}

export function TrackingEmailMitraPage({
  onSessionExpired
}: {
  onSessionExpired: (msg?: string) => void;
}) {
  const [rows, setRows] = useState<EmailMitraRow[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [options, setOptions] = useState({
    status: ['Belum Ada Draft', 'Draft Siap', 'Menunggu Balasan', 'Dibalas Tanpa Lampiran', 'Diterima', 'Batal'],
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
  const [addOpen, setAddOpen] = useState(false);
  const [detailRow, setDetailRow] = useState<EmailMitraRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EmailMitraRow | null>(null);
  const [countdown, setCountdown] = useState(AUTO_REFRESH_SECONDS);

  const isBusy = busyGlobal || busyRowKey !== null;
  const pausedForModal = addOpen || cancelTarget !== null || isBusy;

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const applyListData = useCallback((res: {
    rows: EmailMitraRow[];
    summary: Record<string, number>;
    options: typeof options;
    picList: string[];
    updatedAt: string;
  }) => {
    setRows(res.rows || []);
    setSummary(res.summary || {});
    if (res.options) setOptions(res.options);
    if (res.picList) setPicList(res.picList);
    setUpdatedAt(res.updatedAt || '');
    setCountdown(AUTO_REFRESH_SECONDS);

    // Sinkronkan detail drawer jika sedang terbuka
    setDetailRow((prev) => {
      if (!prev) return null;
      const updated = (res.rows || []).find((x) =>
        prev.idKirim ? x.idKirim === prev.idKirim : x.row === prev.row
      );
      return updated || null;
    });
  }, []);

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
    [applyListData, onSessionExpired]
  );

  // Muat awal
  useEffect(() => {
    void fetchRows(false);
  }, [fetchRows]);

  // Auto-refresh tiap 60 detik (dijeda saat modal/aksi sedang berlangsung)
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

  const filteredRows = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filters.status) {
        const st = r.status || 'Belum Ada Draft';
        if (st !== filters.status) return false;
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
  }, [rows, filters]);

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

      if (res.gmailLink && res.row) {
        setLastDraft({
          idKirim: res.row.idKirim,
          mitra: res.row.mitra,
          tahap,
          gmailLink: res.gmailLink,
          draftInfo: res.draftInfo
        });
      }

      setNotice({
        type: 'success',
        message: `Draft ${tahap} untuk ${row.mitra} berhasil dibuat. Klik tombol "Buka Draft di Gmail" di bawah untuk melampirkan dokumen lalu mengirim.`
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
      await api.cancelRow({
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
        message: `Siklus aktif untuk ${target.idKirim || target.mitra} berhasil dibatalkan.`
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

  return (
    <>
      <header className="topbar">
        <div className="topbar-title">
          <h1>Tracking Email Mitra</h1>
          <p>Otomasi permintaan dokumen SPH (P3) &amp; SKM (P7) berbasis Google Sheet</p>
        </div>

        <div className="topbar-right">
          <div className="refresh-meta" title="Data dimuat ulang otomatis tiap 60 detik">
            <Clock size={13} />
            <span>
              {updatedAt ? `Update: ${updatedAt.slice(11, 19)}` : 'Memuat...'} · auto {countdown}d
            </span>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={isBusy}
            onClick={handleRefreshAll}
          >
            {busyGlobal ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <RefreshCw size={14} />
            )}
            Refresh Semua
          </button>

          <button
            type="button"
            className="btn btn-primary"
            disabled={isBusy}
            onClick={() => setAddOpen(true)}
          >
            <Plus size={15} />
            Tambah Baris
          </button>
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
                  Draft {lastDraft.tahap} siap: <b>{lastDraft.mitra}</b> ({lastDraft.idKirim})
                </span>
              </div>

              <div className="draft-banner-actions">
                <a
                  href={lastDraft.gmailLink.draftUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  <ExternalLink size={14} />
                  Buka Draft di Gmail
                </a>
                {lastDraft.gmailLink.draftUrl !== lastDraft.gmailLink.fallbackDraftUrl && (
                  <a
                    href={lastDraft.gmailLink.fallbackDraftUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    Folder Draft
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setLastDraft(null)}
                  title="Tutup banner"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {lastDraft.draftInfo?.draftUrlCandidates &&
              lastDraft.draftInfo.draftUrlCandidates.length > 0 && (
                <div className="draft-tester">
                  <div className="draft-tester-label">
                    Uji link langsung (sementara — akun utama /u/0/): jika link gagal, gunakan
                    tombol Folder Draft.
                  </div>
                  <div className="draft-tester-links">
                    {lastDraft.draftInfo.draftUrlCandidates.map((cand) => (
                      <a
                        key={cand.label}
                        href={cand.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        <ExternalLink size={12} />
                        {cand.label}
                      </a>
                    ))}
                    <a
                      href={lastDraft.gmailLink.fallbackDraftUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline-red btn-sm"
                    >
                      <ExternalLink size={12} />
                      Cadangan Folder Draft
                    </a>
                  </div>
                </div>
              )}
          </div>
        )}

        <SummaryCards
          summary={summary}
          selectedStatus={filters.status}
          onSelectStatus={(status) => setFilters((prev) => ({ ...prev, status }))}
        />

        <FiltersBar
          filters={filters}
          options={options}
          onChange={setFilters}
          onReset={() => setFilters(INITIAL_FILTERS)}
        />

        <DataTable
          rows={filteredRows}
          totalRows={rows.length}
          loading={loading}
          busyGlobal={busyGlobal}
          busyRowKey={busyRowKey}
          onDraft={handleDraft}
          onRefreshRow={handleRefreshRow}
          onRequestCancel={setCancelTarget}
          onOpenDetail={setDetailRow}
        />
      </div>

      <AddRowModal
        open={addOpen}
        picList={picList}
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

      <ConfirmModal
        open={cancelTarget !== null}
        title="Konfirmasi Pembatalan"
        message={
          cancelTarget
            ? `Apakah Anda yakin ingin membatalkan siklus aktif untuk ${cancelTarget.mitra} (${
                cancelTarget.idKirim || `Baris ${cancelTarget.row}`
              })? Jika statusnya "Draft Siap", draft di Gmail juga akan dihapus.`
            : ''
        }
        loading={cancelTarget !== null && busyRowKey === rowKey(cancelTarget)}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      <RowDetailDrawer row={detailRow} onClose={() => setDetailRow(null)} />
    </>
  );
}
