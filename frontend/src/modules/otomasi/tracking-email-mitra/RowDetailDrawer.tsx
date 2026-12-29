import { useRef, useState } from 'react';
import { Check, ChevronRight, ExternalLink, X } from 'lucide-react';
import { resolveGmailDraftTarget } from './dateUtils';
import { AuthUser, EmailMitraRow, RiwayatItem } from './types';

interface RowDetailDrawerProps {
  row: EmailMitraRow | null;
  user: AuthUser;
  onOpenProfile: () => void;
  onClose: () => void;
}

type StepState = 'done' | 'active' | 'warn' | 'muted' | 'upcoming';

interface StepInfo {
  key: 'p3' | 'seleksi' | 'p7';
  title: string;
  statusLabel: string;
  revision: string;
  date: string;
  note?: string;
  state: StepState;
}

function getLatestFilledItem(items: RiwayatItem[]): RiwayatItem | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.waktuTerima || it.waktuKirim || it.lampiran || it.hk !== '') {
      return it;
    }
  }
  return null;
}

function shortDate(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '-';
  return s.slice(0, 10);
}

function buildSteps(row: EmailMitraRow): StepInfo[] {
  const p3Latest = getLatestFilledItem(row.riwayat.P3);
  const p7Latest = getLatestFilledItem(row.riwayat.P7);

  const isP3Active = row.tahap.includes('P3');
  const isP7Active = row.tahap.includes('P7');
  const notSelected = row.seleksi === 'Mitra Tidak Dipilih';
  const selected = row.seleksi === 'Mitra Dipilih';
  const waitingSelection = row.seleksi === 'Menunggu Seleksi';

  // Step 1: P3 (SPH)
  let p3Status = 'Belum';
  let p3State: StepState = 'upcoming';
  let p3Rev = '';
  let p3Date = '-';

  if (isP3Active) {
    p3Status = row.status || 'Draft Siap';
    p3Rev = row.revisi || p3Latest?.siklus || '';
    p3Date =
      row.status === 'Draft Siap'
        ? shortDate(row.waktuDraft)
        : shortDate(p3Latest?.waktuTerima || p3Latest?.waktuKirim || row.waktuDraft);
    if (row.status === 'Diterima') {
      p3State = 'done';
    } else if (row.status === 'Dibalas Tanpa Lampiran') {
      p3State = 'warn';
    } else {
      p3State = 'active';
    }
  } else if (p3Latest) {
    p3Status = p3Latest.waktuTerima ? 'Diterima' : 'Menunggu Balasan';
    p3Rev = p3Latest.siklus;
    p3Date = shortDate(p3Latest.waktuTerima || p3Latest.waktuKirim);
    p3State = p3Latest.waktuTerima ? 'done' : 'active';
  } else if (!row.tahap && row.status === 'Draft Siap') {
    p3Status = 'Draft Siap';
    p3Date = shortDate(row.waktuDraft);
    p3State = 'active';
  }

  // Step 2: Seleksi Mitra
  let selStatus = 'Belum';
  let selState: StepState = 'upcoming';
  let selDate = p3Latest?.waktuTerima ? shortDate(p3Latest.waktuTerima) : '-';
  if (selected) {
    selStatus = 'Mitra Dipilih';
    selState = 'done';
  } else if (notSelected) {
    selStatus = 'Mitra Tidak Dipilih';
    selState = 'muted';
  } else if (waitingSelection) {
    selStatus = 'Menunggu Seleksi';
    selState = isP3Active && row.status === 'Diterima' ? 'active' : 'upcoming';
  }

  // Step 3: P7 (SKM)
  let p7Status = 'Belum';
  let p7State: StepState = 'upcoming';
  let p7Rev = '';
  let p7Date = '-';
  let p7Note: string | undefined;

  if (notSelected) {
    p7Status = 'Tidak dilanjutkan';
    p7State = 'muted';
    p7Note = 'Mitra tidak dipilih';
  } else if (isP7Active) {
    p7Status = row.status || 'Draft Siap';
    p7Rev = row.revisi || p7Latest?.siklus || '';
    p7Date =
      row.status === 'Draft Siap'
        ? shortDate(row.waktuDraft)
        : shortDate(p7Latest?.waktuTerima || p7Latest?.waktuKirim || row.waktuDraft);
    if (row.status === 'Diterima') {
      p7State = 'done';
    } else if (row.status === 'Dibalas Tanpa Lampiran') {
      p7State = 'warn';
    } else {
      p7State = 'active';
    }
  } else if (p7Latest) {
    p7Status = p7Latest.waktuTerima ? 'Diterima' : 'Menunggu Balasan';
    p7Rev = p7Latest.siklus;
    p7Date = shortDate(p7Latest.waktuTerima || p7Latest.waktuKirim);
    p7State = p7Latest.waktuTerima ? 'done' : 'active';
  }

  return [
    {
      key: 'p3',
      title: 'P3 (SPH)',
      statusLabel: p3Status,
      revision: p3Rev,
      date: p3Date,
      state: p3State
    },
    {
      key: 'seleksi',
      title: 'Seleksi Mitra',
      statusLabel: selStatus,
      revision: '',
      date: selDate,
      state: selState
    },
    {
      key: 'p7',
      title: 'P7 (SKM)',
      statusLabel: p7Status,
      revision: p7Rev,
      date: p7Date,
      note: p7Note,
      state: p7State
    }
  ];
}

function HistorySection({
  sectionRef,
  highlighted,
  title,
  items,
  labelDoc
}: {
  sectionRef: React.RefObject<HTMLDivElement>;
  highlighted: boolean;
  title: string;
  items: RiwayatItem[];
  labelDoc: string;
}) {
  return (
    <div
      ref={sectionRef}
      className={`history-section ${highlighted ? 'is-highlighted' : ''}`}
    >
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

export function RowDetailDrawer({
  row,
  user,
  onOpenProfile,
  onClose
}: RowDetailDrawerProps) {
  const p3Ref = useRef<HTMLDivElement | null>(null);
  const p7Ref = useRef<HTMLDivElement | null>(null);
  const seleksiRef = useRef<HTMLDivElement | null>(null);
  const [highlighted, setHighlighted] = useState<'p3' | 'seleksi' | 'p7' | null>(null);

  if (!row) return null;

  const steps = buildSteps(row);
  const gmailTarget = resolveGmailDraftTarget(user);

  const handleStepClick = (key: 'p3' | 'seleksi' | 'p7') => {
    const targetRef = key === 'p3' ? p3Ref : key === 'p7' ? p7Ref : seleksiRef;
    targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlighted(key);
    window.setTimeout(() => {
      setHighlighted((prev) => (prev === key ? null : prev));
    }, 1400);
  };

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
          {/* Stepper interaktif: klik langkah untuk melompat ke riwayatnya */}
          <div className="progress-stepper" role="group" aria-label="Tahapan proses">
            {steps.map((step, idx) => (
              <div key={step.key} className="stepper-item-wrap">
                <button
                  type="button"
                  className={`stepper-card state-${step.state}`}
                  onClick={() => handleStepClick(step.key)}
                  title={`Klik untuk melihat bagian ${step.title}`}
                >
                  <div className="stepper-card-top">
                    <span className="stepper-dot">
                      {step.state === 'done' ? <Check size={12} strokeWidth={3} /> : idx + 1}
                    </span>
                    <span className="stepper-title">{step.title}</span>
                  </div>
                  <div className="stepper-status">{step.statusLabel}</div>
                  <div className="stepper-meta">
                    {step.revision ? <span>{step.revision}</span> : null}
                    {step.revision && step.date !== '-' ? <span>·</span> : null}
                    <span>{step.date}</span>
                  </div>
                  {step.note && <div className="stepper-note">{step.note}</div>}
                </button>
                {idx < steps.length - 1 && (
                  <ChevronRight size={16} className="stepper-arrow" aria-hidden="true" />
                )}
              </div>
            ))}
          </div>

          {row.status === 'Draft Siap' && (
            <div className="draft-banner" style={{ padding: '12px 14px' }}>
              <div className="draft-banner-top">
                <div className="draft-banner-title">
                  Draft siap untuk <b>{row.mitra || '-'}</b> — {row.customer || '-'}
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
                      <ExternalLink size={13} />
                      Buka Draft di Gmail
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          <div
            ref={seleksiRef}
            className={`detail-grid ${highlighted === 'seleksi' ? 'is-highlighted' : ''}`}
          >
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
              <span>Hasil Seleksi Mitra</span>
              <strong>{row.seleksi || '-'}</strong>
            </div>
            <div className="detail-item">
              <span>PIC Drafter</span>
              <strong>{row.pic || '-'}</strong>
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
            <div className="detail-item detail-item-full">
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

          <HistorySection
            sectionRef={p3Ref}
            highlighted={highlighted === 'p3'}
            title="Riwayat P3 (SPH) — Baru s.d. Revisi 5"
            items={row.riwayat.P3}
            labelDoc="SPH"
          />
          <HistorySection
            sectionRef={p7Ref}
            highlighted={highlighted === 'p7'}
            title="Riwayat P7 (SKM) — Baru s.d. Revisi 5"
            items={row.riwayat.P7}
            labelDoc="SKM"
          />
        </div>
      </div>
    </div>
  );
}
