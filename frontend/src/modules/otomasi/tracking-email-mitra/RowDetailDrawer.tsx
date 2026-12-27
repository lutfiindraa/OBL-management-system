import { ExternalLink, X } from 'lucide-react';
import { SeleksiBadge, StatusBadge, TahapBadge } from '../../../components/StatusBadge';
import { EmailMitraRow, RiwayatItem } from './types';

interface RowDetailDrawerProps {
  row: EmailMitraRow | null;
  onClose: () => void;
}

function HistorySection({ title, items, labelDoc }: { title: string; items: RiwayatItem[]; labelDoc: string }) {
  return (
    <div>
      <h4 style={{ margin: '0 0 8px', fontSize: 13.5, color: 'var(--text-main)' }}>{title}</h4>
      <div className="table-wrap">
        <table className="history-table">
          <thead>
            <tr>
              <th style={{ width: 92 }}>Siklus</th>
              <th style={{ width: 155 }}>Waktu Kirim</th>
              <th style={{ width: 155 }}>Waktu Terima</th>
              <th style={{ width: 70 }}>HK</th>
              <th>Lampiran {labelDoc}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const empty = !item.waktuKirim && !item.waktuTerima && !item.lampiran && item.hk === '';
              return (
                <tr key={item.siklus} className={empty ? 'history-row-empty' : ''}>
                  <td>
                    <strong style={{ fontWeight: empty ? 500 : 700 }}>{item.siklus}</strong>
                  </td>
                  <td>{item.waktuKirim || '-'}</td>
                  <td>{item.waktuTerima || '-'}</td>
                  <td>{item.hk === '' ? '-' : item.hk}</td>
                  <td>{item.lampiran || '-'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RowDetailDrawer({ row, onClose }: RowDetailDrawerProps) {
  if (!row) return null;

  return (
    <div
      className="drawer-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Detail baris Tracking Email Mitra"
      onClick={onClose}
    >
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h3>{row.mitra || 'Detail Baris'}</h3>
            <p>
              {row.idKirim || `Baris ${row.row} (belum ada ID_Kirim)`} · No. {row.no || '-'}
            </p>
          </div>
          <button type="button" className="drawer-close" onClick={onClose} title="Tutup detail">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <StatusBadge value={row.status} />
            <TahapBadge value={row.tahap} />
            {row.revisi && <span className="badge badge-gray">{row.revisi}</span>}
            <SeleksiBadge value={row.seleksi} />
          </div>

          {row.status === 'Draft Siap' && (
            <div className="draft-banner" style={{ padding: '12px 14px' }}>
              <div className="draft-banner-top">
                <div className="draft-banner-title">Draft siap dikirim di Gmail akun utama</div>
                <div className="draft-banner-actions">
                  <a
                    href={row.fallbackDraftUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    <ExternalLink size={13} />
                    Buka Folder Draft Gmail
                  </a>
                </div>
              </div>
              {row.draftUrlCandidates.length > 0 && (
                <div className="draft-tester">
                  <div className="draft-tester-label">Uji link langsung (sementara):</div>
                  <div className="draft-tester-links">
                    {row.draftUrlCandidates.map((cand) => (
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
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="detail-grid">
            <div className="detail-item">
              <span>Customer (KB)</span>
              <strong>{row.customer || '-'}</strong>
            </div>
            <div className="detail-item">
              <span>Witel / Segmen</span>
              <strong>
                {row.witel || '-'} / {row.segmen || '-'}
              </strong>
            </div>
            <div className="detail-item detail-item-full">
              <span>Perihal Pekerjaan</span>
              <strong>{row.perihal || '-'}</strong>
            </div>
            <div className="detail-item">
              <span>Email PIC Mitra</span>
              <strong>{row.email || '-'}</strong>
            </div>
            <div className="detail-item">
              <span>Email CC Tim</span>
              <strong>{row.cc || '-'}</strong>
            </div>
            <div className="detail-item">
              <span>PIC Drafter</span>
              <strong>{row.pic || '-'}</strong>
            </div>
            <div className="detail-item">
              <span>Waktu Draft Terakhir</span>
              <strong>{row.waktuDraft || '-'}</strong>
            </div>
            <div className="detail-item">
              <span>Durasi HK (P3 / P7 / Total)</span>
              <strong>
                {row.hkP3 === '' ? '-' : row.hkP3} / {row.hkP7 === '' ? '-' : row.hkP7} /{' '}
                {row.hkTotal === '' ? '-' : row.hkTotal}
              </strong>
            </div>
            <div className="detail-item">
              <span>Folder SharePoint</span>
              <strong>
                {row.link ? (
                  <a href={row.link} target="_blank" rel="noreferrer">
                    Buka SharePoint <ExternalLink size={11} />
                  </a>
                ) : (
                  '-'
                )}
              </strong>
            </div>
            <div className="detail-item detail-item-full">
              <span>Catatan</span>
              <strong>{row.catatan || '-'}</strong>
            </div>
          </div>

          <HistorySection title="Riwayat P3 (SPH) — Baru s.d. Revisi 5" items={row.riwayat.P3} labelDoc="SPH" />
          <HistorySection title="Riwayat P7 (SKM) — Baru s.d. Revisi 5" items={row.riwayat.P7} labelDoc="SKM" />
        </div>
      </div>
    </div>
  );
}
