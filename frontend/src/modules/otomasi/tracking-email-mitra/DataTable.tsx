import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Inbox,
  Loader2,
  Mail,
  MoreVertical,
  Pencil,
  RefreshCw,
  Trash2,
  XCircle
} from 'lucide-react';
import { SeleksiBadge, StatusBadge, TahapBadge } from '../../../components/StatusBadge';
import { getCarryoverYear, getEarliestSendInfo } from './dateUtils';
import { EmailMitraRow, UserRole } from './types';

export type SortKey = 'no_desc' | 'no_asc' | 'row_desc' | 'row_asc';

interface DataTableProps {
  rows: EmailMitraRow[];
  totalRows: number;
  currentYear: string;
  activeYearFilter: string;
  loading: boolean;
  busyGlobal: boolean;
  busyRowKey: string | null;
  userRole: UserRole;
  sort: SortKey;
  onSortChange: (next: SortKey) => void;
  onDraft: (row: EmailMitraRow, tahap: 'P3' | 'P7') => void;
  onRefreshRow: (row: EmailMitraRow) => void;
  onEditRow: (row: EmailMitraRow) => void;
  onRequestCancel: (row: EmailMitraRow) => void;
  onRequestDelete: (row: EmailMitraRow) => void;
  onOpenDetail: (row: EmailMitraRow) => void;
}

export function rowKey(row: EmailMitraRow): string {
  return row.idKirim || `row-${row.row}`;
}

function splitCcEmails(cc: string): string[] {
  return String(cc || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

interface MenuPosition {
  key: string;
  row: EmailMitraRow;
  top: number;
  left: number;
  openUp: boolean;
}

export function DataTable({
  rows,
  totalRows,
  currentYear,
  activeYearFilter,
  loading,
  busyGlobal,
  busyRowKey,
  userRole,
  sort,
  onSortChange,
  onDraft,
  onRefreshRow,
  onEditRow,
  onRequestCancel,
  onRequestDelete,
  onOpenDetail
}: DataTableProps) {
  const anyBusy = busyGlobal || busyRowKey !== null;
  const isViewer = userRole === 'viewer';
  const canDeleteSent = userRole === 'admin' || userRole === 'owner';
  const [openMenu, setOpenMenu] = useState<MenuPosition | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isNoActive = sort === 'no_desc' || sort === 'no_asc';
  const isRowActive = sort === 'row_desc' || sort === 'row_asc';

  const handleToggleNo = () => {
    if (sort === 'no_desc') onSortChange('no_asc');
    else onSortChange('no_desc');
  };

  const handleToggleRow = () => {
    if (sort === 'row_desc') onSortChange('row_asc');
    else onSortChange('row_desc');
  };

  useEffect(() => {
    if (!openMenu) return;

    const close = () => setOpenMenu(null);
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current && menuRef.current.contains(target)) return;
      if ((e.target as HTMLElement)?.closest?.('[data-row-menu-trigger="true"]')) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [openMenu]);

  const handleOpenMenu = (row: EmailMitraRow, button: HTMLButtonElement) => {
    const key = rowKey(row);
    if (openMenu && openMenu.key === key) {
      setOpenMenu(null);
      return;
    }
    const rect = button.getBoundingClientRect();
    const menuWidth = 190;
    const estimatedHeight = row.status === 'Draft Siap' ? 96 : 56;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight + 16 && rect.top > estimatedHeight + 16;

    const left = Math.min(
      Math.max(12, rect.right - menuWidth),
      window.innerWidth - menuWidth - 12
    );
    const top = openUp ? rect.top - 6 : rect.bottom + 6;

    setOpenMenu({ key, row, top, left, openUp });
  };

  const renderSortIcon = (active: boolean, desc: boolean) => {
    if (!active) return <ArrowUpDown size={13} />;
    return desc ? <ArrowDown size={13} /> : <ArrowUp size={13} />;
  };

  return (
    <section className="card">
      <div className="table-header-row">
        <strong>Daftar Tracking Email Mitra</strong>

        <div className="table-header-right">
          <div className="sort-group" role="group" aria-label="Urutkan tabel">
            <button
              type="button"
              className={`sort-btn ${isNoActive ? 'active' : ''}`}
              onClick={handleToggleNo}
              title={
                sort === 'no_desc'
                  ? 'No. terbesar ke terkecil (klik untuk balik arah)'
                  : 'Urutkan berdasarkan No. proyek (klik untuk balik arah)'
              }
            >
              {renderSortIcon(isNoActive, sort === 'no_desc')}
              <span>No.</span>
            </button>

            <button
              type="button"
              className={`sort-btn ${isRowActive ? 'active' : ''}`}
              onClick={handleToggleRow}
              title={
                sort === 'row_desc'
                  ? 'Baris terbaru (paling bawah di sheet) di atas — klik untuk balik arah'
                  : 'Urutkan berdasarkan posisi baris sheet (klik untuk balik arah)'
              }
            >
              {renderSortIcon(isRowActive, sort === 'row_desc')}
              <span>Baris</span>
            </button>
          </div>

          <span className="table-count">
            Menampilkan <b>{rows.length}</b> dari <b>{totalRows}</b> baris
          </span>
        </div>
      </div>

      <div className="table-wrap">
        {loading && totalRows === 0 ? (
          <div className="empty-state">
            <Loader2 size={26} className="spin" color="var(--telkom-red)" />
            <h3>Memuat data dari Google Sheets...</h3>
            <p>Mohon tunggu sebentar.</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <Inbox size={30} color="var(--text-light)" />
            <h3>Tidak ada data yang cocok</h3>
            <p>
              {totalRows === 0
                ? 'Belum ada baris di Tracking_Email_Mitra. Klik "Tambah Baris" untuk mulai.'
                : 'Coba ubah kata kunci pencarian atau reset filter.'}
            </p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-id-no">No. / ID</th>
                <th className="col-proyek">Proyek</th>
                <th className="col-mitra">Mitra &amp; Kontak</th>
                <th className="col-witel">Witel &amp; PIC</th>
                <th className="col-tahap">Tahap</th>
                <th className="col-status">Status &amp; Catatan</th>
                <th className="col-seleksi">Seleksi</th>
                <th className="col-hk">HK</th>
                {!isViewer && <th className="col-aksi-oto">Aksi Otomasi</th>}
                <th className="col-aksi-lanjut">{isViewer ? 'Detail' : 'Aksi Lanjutan'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const key = rowKey(r);
                const isThisBusy = busyRowKey === key;
                const isWaiting =
                  r.status === 'Menunggu Balasan' || r.status === 'Dibalas Tanpa Lampiran';
                const ccList = splitCcEmails(r.cc);
                const earliest = getEarliestSendInfo(r);
                const carryoverYear =
                  activeYearFilter === currentYear ? getCarryoverYear(r, currentYear) : null;
                const showUnsentTag = activeYearFilter === currentYear && !earliest;
                const catatanWarn =
                  r.catatan.toLowerCase().includes('peringatan') ||
                  r.catatan.toLowerCase().includes('gagal') ||
                  r.catatan.toLowerCase().includes('tanpa lampiran');

                return (
                  <tr key={key}>
                    <td className="col-id-no">
                      <span className="no-badge" title={`Baris sheet: ${r.row}`}>
                        {r.no || '-'}
                      </span>
                      <div
                        className="id-truncated"
                        title={r.idKirim || `Baris ${r.row} (belum ada ID_Kirim)`}
                      >
                        {r.idKirim || 'Belum ada ID'}
                      </div>
                      {carryoverYear && (
                        <div
                          className="period-flag period-flag-carryover"
                          title={`Baris belum selesai dari tahun ${carryoverYear} (waktu kirim paling awal)`}
                        >
                          Dari {carryoverYear}
                        </div>
                      )}
                      {showUnsentTag && (
                        <div
                          className="period-flag period-flag-unsent"
                          title="Belum pernah terkirim — tetap ditampilkan pada tahun berjalan"
                        >
                          Belum kirim
                        </div>
                      )}
                    </td>

                    <td className="col-proyek">
                      <div className="cell-project-title">{r.customer || '-'}</div>
                      <div className="cell-sub" title={r.perihal}>
                        {r.perihal || '-'}
                      </div>
                    </td>

                    <td className="col-mitra">
                      <div className="cell-mitra-name" title={r.mitra}>
                        {r.mitra || '-'}
                      </div>
                      <div className="cell-email-single" title={r.email}>
                        {r.email || '-'}
                      </div>
                      {ccList.length > 0 && (
                        <div className="cell-cc-list">
                          {ccList.map((ccEmail, idx) => (
                            <div
                              key={`${key}-cc-${idx}`}
                              className="cell-cc-item"
                              title={`CC: ${ccEmail}`}
                            >
                              <span className="cell-cc-tag">CC:</span> {ccEmail}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="col-witel">
                      <div className="cell-witel" title={r.witel}>
                        {r.witel || '-'}
                      </div>
                      <div className="cell-pic" title={r.pic}>
                        {r.pic || '-'}
                      </div>
                    </td>

                    <td className="col-tahap">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <TahapBadge value={r.tahap} />
                        {r.revisi && (
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {r.revisi}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="col-status">
                      <StatusBadge value={r.status} />
                      {r.catatan && (
                        <div className={`cell-catatan ${catatanWarn ? 'warn' : ''}`} title={r.catatan}>
                          {r.catatan}
                        </div>
                      )}
                    </td>

                    <td className="col-seleksi">
                      <SeleksiBadge value={r.seleksi} />
                    </td>

                    <td className="col-hk">
                      <div className="hk-stack">
                        <strong>{r.hkTotal === '' ? '-' : `${r.hkTotal} HK`}</strong>
                        <span>P3: {r.hkP3 === '' ? '-' : r.hkP3}</span>
                        <span>P7: {r.hkP7 === '' ? '-' : r.hkP7}</span>
                      </div>
                    </td>

                    {!isViewer && (
                      <td className="col-aksi-oto">
                        <div className="oto-actions">
                          <button
                            type="button"
                            className="btn btn-p3 btn-sm btn-action-oto"
                            disabled={anyBusy || isWaiting}
                            onClick={() => onDraft(r, 'P3')}
                            title={
                              isWaiting
                                ? 'Siklus aktif belum dibalas. Tunggu balasan dulu.'
                                : 'Buat Draft email P3 (SPH)'
                            }
                          >
                            {isThisBusy ? <Loader2 size={12} className="spin" /> : <Mail size={12} />}
                            DRAFT P3
                          </button>

                          <button
                            type="button"
                            className="btn btn-p7 btn-sm btn-action-oto"
                            disabled={anyBusy || isWaiting}
                            onClick={() => onDraft(r, 'P7')}
                            title={
                              isWaiting
                                ? 'Siklus aktif belum dibalas. Tunggu balasan dulu.'
                                : 'Buat Draft email P7 (SKM)'
                            }
                          >
                            <Mail size={12} />
                            DRAFT P7
                          </button>
                        </div>
                      </td>
                    )}

                    <td className="col-aksi-lanjut">
                      <div className="icon-actions">
                        {!isViewer && (
                          <button
                            type="button"
                            className="icon-btn"
                            disabled={anyBusy}
                            onClick={() => onRefreshRow(r)}
                            title="Refresh status balasan email baris ini"
                            aria-label="Refresh baris"
                          >
                            <RefreshCw size={15} className={isThisBusy ? 'spin' : ''} />
                          </button>
                        )}

                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onOpenDetail(r)}
                          title="Detail & riwayat Baru s.d. Revisi 5"
                          aria-label="Detail baris"
                        >
                          <Eye size={15} />
                        </button>

                        {!isViewer && (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              disabled={anyBusy}
                              onClick={() => onEditRow(r)}
                              title="Edit baris ini"
                              aria-label="Edit baris"
                            >
                              <Pencil size={15} />
                            </button>

                            <button
                              type="button"
                              className={`icon-btn ${openMenu?.key === key ? 'active' : ''}`}
                              data-row-menu-trigger="true"
                              disabled={anyBusy}
                              onClick={(e) => handleOpenMenu(r, e.currentTarget)}
                              title="Menu lainnya"
                              aria-label="Menu lainnya"
                              aria-haspopup="menu"
                              aria-expanded={openMenu?.key === key}
                            >
                              <MoreVertical size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {openMenu &&
        createPortal(
          <div
            ref={menuRef}
            className="floating-menu"
            role="menu"
            style={{
              top: openMenu.top,
              left: openMenu.left,
              transform: openMenu.openUp ? 'translateY(-100%)' : undefined
            }}
          >
            {openMenu.row.status === 'Draft Siap' && (
              <button
                type="button"
                className="floating-menu-item warn"
                role="menuitem"
                onClick={() => {
                  const target = openMenu.row;
                  setOpenMenu(null);
                  onRequestCancel(target);
                }}
              >
                <XCircle size={15} />
                <span>Batalkan Draft</span>
              </button>
            )}

            {(() => {
              const deleteBlocked = openMenu.row.pernahTerkirim && !canDeleteSent;
              return (
                <button
                  type="button"
                  className="floating-menu-item danger"
                  role="menuitem"
                  disabled={deleteBlocked}
                  title={
                    deleteBlocked
                      ? 'Hanya Admin atau Owner yang boleh menghapus baris yang sudah pernah terkirim.'
                      : 'Arsipkan lalu hapus baris ini'
                  }
                  onClick={() => {
                    const target = openMenu.row;
                    setOpenMenu(null);
                    onRequestDelete(target);
                  }}
                >
                  <Trash2 size={15} />
                  <span>{deleteBlocked ? 'Hapus (Khusus Admin)' : 'Hapus Baris'}</span>
                </button>
              );
            })()}
          </div>,
          document.body
        )}
    </section>
  );
}
