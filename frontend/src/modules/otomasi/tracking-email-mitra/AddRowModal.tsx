import { FormEvent, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Search, X } from 'lucide-react';
import { api, ApiError } from '../../../api/client';
import { EmailMitraRow, ProyekInfo } from './types';

interface AddRowModalProps {
  open: boolean;
  picList: string[];
  defaultPic?: string;
  lockPic?: boolean;
  onClose: () => void;
  onCreated: (row: EmailMitraRow) => void;
  onSessionExpired: (msg?: string) => void;
}

export function AddRowModal({
  open,
  picList,
  defaultPic = '',
  lockPic = false,
  onClose,
  onCreated,
  onSessionExpired
}: AddRowModalProps) {
  const [no, setNo] = useState('');
  const [proyek, setProyek] = useState<ProyekInfo | null>(null);
  const [mitra, setMitra] = useState('');
  const [email, setEmail] = useState('');
  const [cc, setCc] = useState('');
  const [pic, setPic] = useState(defaultPic || picList[0] || '');

  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPic(defaultPic || picList[0] || '');
    }
  }, [open, defaultPic, picList]);

  if (!open) return null;

  const resetAndClose = () => {
    setNo('');
    setProyek(null);
    setMitra('');
    setEmail('');
    setCc('');
    setPic(defaultPic || picList[0] || '');
    setError('');
    onClose();
  };

  const handleLookup = async (noValue?: string) => {
    const targetNo = (noValue ?? no).trim();
    if (!targetNo) {
      setProyek(null);
      setError('Isi No. proyek dari sheet Monitoring OBL terlebih dahulu.');
      return;
    }

    setError('');
    setLookupLoading(true);
    try {
      const res = await api.lookupProject(targetNo);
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

    if (!no.trim()) {
      setError('No. proyek wajib diisi.');
      return;
    }
    if (!mitra.trim() || !email.trim() || !pic.trim()) {
      setError('Lengkapi Nama Mitra, Email PIC Mitra, dan PIC Drafter.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError(`Format Email PIC Mitra tidak valid: ${email.trim()}`);
      return;
    }
    if (cc.trim()) {
      const invalidCc = cc
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .filter((e) => !emailRegex.test(e));
      if (invalidCc.length > 0) {
        setError(`Format Email CC Tim tidak valid: ${invalidCc.join(', ')}`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await api.createRow({
        no: no.trim(),
        mitra: mitra.trim(),
        email: email.trim(),
        cc: cc.trim(),
        pic: pic.trim()
      });
      if (res.row) {
        onCreated(res.row);
        resetAndClose();
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal menambahkan baris baru.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="add-row-title">
      <div className="modal">
        <div className="modal-header">
          <h3 id="add-row-title">Tambah Baris Tracking Email Mitra</h3>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={resetAndClose}
            disabled={submitting}
          >
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && (
              <div className="alert alert-error" style={{ marginBottom: 14 }}>
                <div className="alert-body">
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{error}</span>
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="add-no">No. Proyek (sesuai sheet Monitoring OBL) *</label>
              <div className="input-row">
                <input
                  id="add-no"
                  type="text"
                  className="input"
                  placeholder="Contoh: 1"
                  value={no}
                  onChange={(e) => {
                    setNo(e.target.value);
                    if (proyek && proyek.no !== e.target.value.trim()) setProyek(null);
                  }}
                  onBlur={() => {
                    if (no.trim() && (!proyek || proyek.no !== no.trim())) {
                      void handleLookup(no);
                    }
                  }}
                  disabled={submitting}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleLookup()}
                  disabled={lookupLoading || submitting || !no.trim()}
                >
                  {lookupLoading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
                  Ambil Data
                </button>
              </div>
              <span className="hint">
                Data customer, perihal, witel, segmen, dan link SharePoint akan terisi otomatis.
              </span>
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
                {proyek.link && (
                  <div style={{ marginTop: 4 }}>
                    <a href={proyek.link} target="_blank" rel="noreferrer">
                      Buka Folder SharePoint
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="add-mitra">Nama Mitra *</label>
                <input
                  id="add-mitra"
                  type="text"
                  className="input"
                  placeholder="Contoh: MITRA UJI"
                  value={mitra}
                  onChange={(e) => setMitra(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="field">
                <label htmlFor="add-pic">PIC Drafter *</label>
                <select
                  id="add-pic"
                  className="select"
                  value={pic}
                  onChange={(e) => setPic(e.target.value)}
                  disabled={submitting || lockPic}
                >
                  <option value="">-- Pilih PIC --</option>
                  {picList.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                {lockPic && (
                  <span className="hint">Terisi otomatis sesuai akun Drafter Anda.</span>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="add-email">Email PIC Mitra *</label>
              <input
                id="add-email"
                type="email"
                className="input"
                placeholder="nama@mitra.co.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="add-cc">Email CC Tim (opsional)</label>
              <input
                id="add-cc"
                type="text"
                className="input"
                placeholder="Pisahkan dengan koma jika lebih dari satu email"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={resetAndClose}
              disabled={submitting}
            >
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
                'Simpan Baris'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
