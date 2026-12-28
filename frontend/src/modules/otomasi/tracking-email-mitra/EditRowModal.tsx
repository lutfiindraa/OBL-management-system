import { FormEvent, useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Lock, Search, X } from 'lucide-react';
import { api, ApiError } from '../../../api/client';
import { EmailMitraRow, ProyekInfo } from './types';

interface EditRowModalProps {
  row: EmailMitraRow | null;
  picList: string[];
  onClose: () => void;
  onSaved: (row: EmailMitraRow, draftReset: boolean) => void;
  onSessionExpired: (msg?: string) => void;
}

function validateEmailClient(value: string, label: string, required: boolean): string | null {
  const trimmed = value.trim();
  if (!trimmed) return required ? `${label} wajib diisi.` : null;
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const parts = trimmed
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return required ? `${label} wajib diisi.` : null;
  if (required && label === 'Email PIC Mitra' && parts.length > 1) {
    return 'Email PIC Mitra cukup 1 alamat email. Gunakan kolom CC untuk tambahan.';
  }
  const invalid = parts.filter((p) => !regex.test(p));
  if (invalid.length > 0) return `Format ${label} tidak valid: ${invalid.join(', ')}`;
  return null;
}

export function EditRowModal({
  row,
  picList,
  onClose,
  onSaved,
  onSessionExpired
}: EditRowModalProps) {
  const [no, setNo] = useState('');
  const [proyek, setProyek] = useState<ProyekInfo | null>(null);
  const [mitra, setMitra] = useState('');
  const [email, setEmail] = useState('');
  const [cc, setCc] = useState('');
  const [pic, setPic] = useState('');
  const [catatan, setCatatan] = useState('');

  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!row) return;
    setNo(row.no);
    setProyek(
      row.customer
        ? {
            no: row.no,
            customer: row.customer,
            perihal: row.perihal,
            witel: row.witel,
            segmen: row.segmen,
            link: row.link
          }
        : null
    );
    setMitra(row.mitra);
    setEmail(row.email);
    setCc(row.cc);
    setPic(row.pic);
    setCatatan(row.catatan);
    setError('');
  }, [row]);

  if (!row) return null;

  const isSent = row.pernahTerkirim;
  const hasDraftOrId = Boolean(row.draftId || row.idKirim || row.status === 'Draft Siap');

  const handleLookup = async (targetNo?: string) => {
    const val = (targetNo ?? no).trim();
    if (!val) {
      setProyek(null);
      setError('Isi No. proyek dari Monitoring OBL terlebih dahulu.');
      return;
    }
    setError('');
    setLookupLoading(true);
    try {
      const res = await api.lookupProject(val);
      setProyek(res.proyek);
    } catch (err) {
      setProyek(null);
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : 'Proyek tidak ditemukan di Monitoring OBL.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const emailErr = validateEmailClient(email, 'Email PIC Mitra', true);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    const ccErr = validateEmailClient(cc, 'Email CC Tim', false);
    if (ccErr) {
      setError(ccErr);
      return;
    }
    if (!pic.trim()) {
      setError('PIC Drafter wajib dipilih.');
      return;
    }
    if (!isSent && (!no.trim() || !mitra.trim())) {
      setError('No. proyek dan Nama Mitra wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.editRow({
        idKirim: row.idKirim || undefined,
        row: row.idKirim ? undefined : row.row,
        matchNo: row.idKirim ? undefined : row.no,
        matchMitra: row.idKirim ? undefined : row.mitra,
        no: isSent ? row.no : no.trim(),
        mitra: isSent ? row.mitra : mitra.trim(),
        email: email.trim(),
        cc: cc.trim(),
        pic: pic.trim(),
        catatan: isSent ? catatan.trim() : undefined
      });
      if (res.row) {
        onSaved(res.row, Boolean(res.draftReset));
        onClose();
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan baris.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="edit-row-title">
      <div className="modal">
        <div className="modal-header">
          <h3 id="edit-row-title">Edit Baris — {row.mitra || `Baris ${row.row}`}</h3>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-body">
            {isSent ? (
              <div className="alert alert-info" style={{ marginBottom: 14 }}>
                <div className="alert-body">
                  <Lock size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Email sudah pernah terkirim. <b>No.</b> dan <b>Nama Mitra</b> dikunci agar
                    riwayat tidak rusak. Anda tetap bisa mengubah Email, CC, PIC, dan Catatan.
                  </span>
                </div>
              </div>
            ) : hasDraftOrId ? (
              <div className="alert alert-warning" style={{ marginBottom: 14 }}>
                <div className="alert-body">
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Baris ini sudah memiliki draft/ID_Kirim. Jika Anda menyimpan perubahan, sistem
                    akan memeriksa Gmail dulu — bila belum terkirim, draft lama akan dihapus dan
                    ID_Kirim direset agar Anda bisa membuat draft ulang.
                  </span>
                </div>
              </div>
            ) : null}

            {error && (
              <div className="alert alert-error" style={{ marginBottom: 14 }}>
                <div className="alert-body">
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{error}</span>
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="edit-no">No. Proyek (sesuai Monitoring OBL)</label>
              <div className="input-row">
                <input
                  id="edit-no"
                  type="text"
                  className="input"
                  value={no}
                  readOnly={isSent}
                  disabled={submitting || isSent}
                  onChange={(e) => {
                    setNo(e.target.value);
                    if (proyek && proyek.no !== e.target.value.trim()) setProyek(null);
                  }}
                  onBlur={() => {
                    if (!isSent && no.trim() && (!proyek || proyek.no !== no.trim())) {
                      void handleLookup(no);
                    }
                  }}
                />
                {!isSent && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void handleLookup()}
                    disabled={lookupLoading || submitting || !no.trim()}
                  >
                    {lookupLoading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
                    Ambil Data
                  </button>
                )}
              </div>
              {isSent && (
                <span className="hint">Dikunci karena email sudah pernah terkirim.</span>
              )}
            </div>

            {proyek && (
              <div className="project-preview">
                <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={15} color="#16a34a" />
                  Data Proyek Ditemukan (No. {proyek.no})
                </strong>
                <div>
                  <b>Customer:</b> {proyek.customer || '-'}
                </div>
                <div>
                  <b>Perihal:</b> {proyek.perihal || '-'}
                </div>
                <div>
                  <b>Witel / Segmen:</b> {proyek.witel || '-'} / {proyek.segmen || '-'}
                </div>
              </div>
            )}

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="edit-mitra">Nama Mitra</label>
                <input
                  id="edit-mitra"
                  type="text"
                  className="input"
                  value={mitra}
                  readOnly={isSent}
                  disabled={submitting || isSent}
                  onChange={(e) => setMitra(e.target.value)}
                />
                {isSent && (
                  <span className="hint">Dikunci karena email sudah pernah terkirim.</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="edit-pic">PIC Drafter *</label>
                <select
                  id="edit-pic"
                  className="select"
                  value={pic}
                  onChange={(e) => setPic(e.target.value)}
                  disabled={submitting}
                >
                  <option value="">-- Pilih PIC --</option>
                  {picList.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="edit-email">Email PIC Mitra *</label>
              <input
                id="edit-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div className="field" style={{ marginBottom: isSent ? 14 : 0 }}>
              <label htmlFor="edit-cc">Email CC Tim (opsional)</label>
              <input
                id="edit-cc"
                type="text"
                className="input"
                placeholder="Pisahkan dengan koma jika lebih dari satu email"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                disabled={submitting}
              />
            </div>

            {isSent && (
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="edit-catatan">Catatan</label>
                <textarea
                  id="edit-catatan"
                  className="textarea"
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  disabled={submitting}
                />
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Batal
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || lookupLoading}
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="spin" />
                  Menyimpan...
                </>
              ) : (
                'Simpan Perubahan'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
