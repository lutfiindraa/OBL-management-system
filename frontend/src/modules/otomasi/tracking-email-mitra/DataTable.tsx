import { Eye, Inbox, Loader2, Mail, RefreshCw, XCircle } from 'lucide-react';
import { SeleksiBadge, StatusBadge, TahapBadge } from '../../../components/StatusBadge';
import { EmailMitraRow } from './types';

interface DataTableProps {
  rows: EmailMitraRow[];
  totalRows: number;
  loading: boolean;
  busyGlobal: boolean;
  busyRowKey: string | null;
  onDraft: (row: EmailMitraRow, tahap: 'P3' | 'P7') => void;
  onRefreshRow: (row: EmailMitraRow) => void;
  onRequestCancel: (row: EmailMitraRow) => void;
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
  onDraft,
  onRefreshRow,
  onRequestCancel,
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
                <th>ID / No.</th>
                <th>Proyek</th>
                <th>Mitra &amp; Kontak</th>
                <th>Witel &amp; PIC</th>
                <th>Tahap / Revisi</th>
                <th>Status &amp; Catatan</th>
                <th>Seleksi</th>
                <th>HK (Total)</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const key = rowKey(r);
                const isThisBusy = busyRowKey === key;
                const isAktif = AKTIF_STATUS.includes(r.status);
                const isWaiting =
                  r.status === 'Menunggu Balasan' || r.status === 'Dibalas Tanpa Lampiran';
                const catatanWarn =
                  r.catatan.toLowerCase().includes('peringatan') ||
                  r.catatan.toLowerCase().includes('gagal') ||
                  r.catatan.toLowerCase().includes('tanpa lampiran');

                return (
                  <tr key={key}>
                    <td>
                      {r.idKirim ? (
                        <span className="cell-id">{r.idKirim}</span>
                      ) : (
                        <span className="badge badge-gray">Belum ada ID</span>
                      )}
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                        No. {r.no || '-'} · Baris {r.row}
                      </div>
                    </td>

                    <td>
                      <div className="cell-project-title">{r.customer || '-'}</div>
                      <div className="cell-sub" title={r.perihal}>
                        {r.perihal || '-'}
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 600 }}>{r.mitra || '-'}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.email || '-'}</div>
                      {r.cc && (
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--text-light)',
                            maxWidth: 210,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                          title={`CC: ${r.cc}`}
                        >
                          CC: {r.cc}
                        </div>
                      )}
                    </td>

                    <td>
                      <div>{r.witel || '-'}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        PIC: {r.pic || '-'}
                      </div>
                    </td>

                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <TahapBadge value={r.tahap} />
                        {r.revisi && (
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {r.revisi}
                          </span>
                        )}
                      </div>
                    </td>

                    <td>
                      <StatusBadge value={r.status} />
                      {r.catatan && (
                        <div className={`cell-catatan ${catatanWarn ? 'warn' : ''}`}>
                          {r.catatan}
                        </div>
                      )}
                    </td>

                    <td>
                      <SeleksiBadge value={r.seleksi} />
                    </td>

                    <td>
                      <strong>{r.hkTotal === '' ? '-' : `${r.hkTotal} HK`}</strong>
                      {(r.hkP3 !== '' || r.hkP7 !== '') && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                          P3: {r.hkP3 === '' ? '-' : r.hkP3} · P7: {r.hkP7 === '' ? '-' : r.hkP7}
                        </div>
                      )}
                    </td>

                    <td>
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
                          Draft P3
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
                          Draft P7
                        </button>

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={anyBusy}
                          onClick={() => onRefreshRow(r)}
                          title="Cek status balasan email baris ini"
                        >
                          <RefreshCw size={12} className={isThisBusy ? 'spin' : ''} />
                          Refresh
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
