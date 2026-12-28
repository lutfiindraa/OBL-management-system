import { Eye, Inbox, Loader2, Mail, Pencil, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { SeleksiBadge, StatusBadge, TahapBadge } from '../../../components/StatusBadge';
import { EmailMitraRow } from './types';

interface DataTableProps {
  rows: EmailMitraRow[];
  totalRows: number;
  loading: boolean;
  busyGlobal: boolean;
  busyRowKey: string | null;
  userRole: 'admin' | 'drafter';
  onDraft: (row: EmailMitraRow, tahap: 'P3' | 'P7') => void;
  onRefreshRow: (row: EmailMitraRow) => void;
  onEditRow: (row: EmailMitraRow) => void;
  onRequestCancel: (row: EmailMitraRow) => void;
  onRequestDelete: (row: EmailMitraRow) => void;
  onOpenDetail: (row: EmailMitraRow) => void;
}

const AKTIF_STATUS = ['Draft Siap', 'Menunggu Balasan', 'Dibalas Tanpa Lampiran'];

export function rowKey(row: EmailMitraRow): string {
  return row.idKirim || `row-${row.row}`;
}

export function DataTable({
  rows,
  totalRows,
  loading,
  busyGlobal,
  busyRowKey,
  userRole,
  onDraft,
  onRefreshRow,
  onEditRow,
  onRequestCancel,
  onRequestDelete,
  onOpenDetail
}: DataTableProps) {
  const anyBusy = busyGlobal || busyRowKey !== null;

  return (
    <section className="card">
      <div className="table-header-row">
        <strong>Daftar Tracking Email Mitra</strong>
        <span>
          Menampilkan <b>{rows.length}</b> dari <b>{totalRows}</b> baris
        </span>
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
                <th className="col-aksi">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const key = rowKey(r);
                const isThisBusy = busyRowKey === key;
                const isAktif = AKTIF_STATUS.includes(r.status);
                const isWaiting =
                  r.status === 'Menunggu Balasan' || r.status === 'Dibalas Tanpa Lampiran';
                const deleteBlocked = r.pernahTerkirim && userRole !== 'admin';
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
                    </td>

                    <td className="col-proyek">
                      <div className="cell-project-title">{r.customer || '-'}</div>
                      <div className="cell-sub" title={r.perihal}>
                        {r.perihal || '-'}
                      </div>
                    </td>

                    <td className="col-mitra">
                      <div style={{ fontWeight: 600, wordBreak: 'break-word' }}>
                        {r.mitra || '-'}
                      </div>
                      <div className="cell-email" title={r.email}>
                        {r.email || '-'}
                      </div>
                      {r.cc && (
                        <div className="cell-cc" title={`CC: ${r.cc}`}>
                          CC: {r.cc}
                        </div>
                      )}
                    </td>

                    <td className="col-witel">
                      <div>{r.witel || '-'}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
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

                    <td className="col-aksi">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-p3 btn-sm"
                          disabled={anyBusy || isWaiting}
                          onClick={() => onDraft(r, 'P3')}
                          title={
                            isWaiting
                              ? 'Siklus aktif belum dibalas. Tunggu balasan atau batalkan dulu.'
                              : 'Buat Draft email P3 (SPH)'
                          }
                        >
                          {isThisBusy ? <Loader2 size={12} className="spin" /> : <Mail size={12} />}
                          P3
                        </button>

                        <button
                          type="button"
                          className="btn btn-p7 btn-sm"
                          disabled={anyBusy || isWaiting}
                          onClick={() => onDraft(r, 'P7')}
                          title={
                            isWaiting
                              ? 'Siklus aktif belum dibalas. Tunggu balasan atau batalkan dulu.'
                              : 'Buat Draft email P7 (SKM)'
                          }
                        >
                          <Mail size={12} />
                          P7
                        </button>

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={anyBusy}
                          onClick={() => onRefreshRow(r)}
                          title="Refresh status balasan email baris ini"
                        >
                          <RefreshCw size={12} className={isThisBusy ? 'spin' : ''} />
                          Refresh
                        </button>

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={anyBusy}
                          onClick={() => onEditRow(r)}
                          title="Edit baris ini"
                        >
                          <Pencil size={12} />
                          Edit
                        </button>

                        <button
                          type="button"
                          className="btn btn-outline-red btn-sm"
                          disabled={anyBusy || !isAktif}
                          onClick={() => onRequestCancel(r)}
                          title={
                            isAktif
                              ? 'Batalkan siklus aktif pada baris ini'
                              : 'Hanya siklus aktif yang bisa dibatalkan'
                          }
                        >
                          <XCircle size={12} />
                          Batalkan
                        </button>

                        <button
                          type="button"
                          className="btn btn-outline-red btn-sm"
                          disabled={anyBusy || deleteBlocked}
                          onClick={() => onRequestDelete(r)}
                          title={
                            deleteBlocked
                              ? 'Hanya admin yang boleh menghapus baris yang sudah pernah terkirim.'
                              : 'Arsipkan lalu hapus baris ini'
                          }
                        >
                          <Trash2 size={12} />
                          Hapus
                        </button>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenDetail(r)}
                          title="Lihat detail & riwayat Baru s.d. Revisi 5"
                        >
                          <Eye size={13} />
                          Detail
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
