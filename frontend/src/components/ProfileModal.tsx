import { FormEvent, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { normalizeGmailDelegationInput } from '../modules/otomasi/tracking-email-mitra/dateUtils';
import { AuthUser } from '../modules/otomasi/tracking-email-mitra/types';

interface ProfileModalProps {
  open: boolean;
  user: AuthUser;
  onClose: () => void;
  onUpdated: (user: AuthUser) => void;
  onSessionExpired: (msg?: string) => void;
}

export function ProfileModal({
  open,
  user,
  onClose,
  onUpdated,
  onSessionExpired
}: ProfileModalProps) {
  const [gmailLink, setGmailLink] = useState(user.gmailDelegationUrl || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (open) {
      setGmailLink(user.gmailDelegationUrl || '');
      setError('');
      setSuccess('');
    }
  }, [open, user.gmailDelegationUrl]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const normalized = normalizeGmailDelegationInput(gmailLink);
    if (normalized === null) {
      setError(
        'Format link tidak valid. Gunakan format: https://mail.google.com/mail/u/<angka>/d/<kode>/'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.updateProfile(normalized);
      setGmailLink(res.user.gmailDelegationUrl || '');
      onUpdated(res.user);
      setSuccess(
        normalized
          ? 'Link Gmail Delegasi berhasil disimpan.'
          : 'Link Gmail Delegasi berhasil dikosongkan.'
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan profil.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={onClose}
    >
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 id="profile-modal-title">Profil &amp; Link Gmail Delegasi</h3>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Tutup profil"
          >
            <X size={17} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="confirm-target-box" style={{ marginBottom: 16 }}>
              <div>
                <span>Nama</span>
                <strong>{user.name || '-'}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{user.email}</strong>
              </div>
              <div>
                <span>Role</span>
                <strong style={{ textTransform: 'capitalize' }}>{user.role}</strong>
              </div>
              {user.role === 'drafter' && (
                <div>
                  <span>PIC Drafter</span>
                  <strong>{user.picName || '-'}</strong>
                </div>
              )}
            </div>

            {error && (
              <div className="alert alert-error" style={{ marginBottom: 12 }}>
                <div className="alert-body">
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{error}</span>
                </div>
              </div>
            )}

            {success && (
              <div className="alert alert-success" style={{ marginBottom: 12 }}>
                <div className="alert-body">
                  <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{success}</span>
                </div>
              </div>
            )}

            <div className="field" style={{ marginBottom: 10 }}>
              <label htmlFor="profile-gmail-link">Link Gmail Delegasi</label>
              <input
                id="profile-gmail-link"
                type="url"
                className="input"
                placeholder="https://mail.google.com/mail/u/1/d/ACo.../"
                value={gmailLink}
                onChange={(e) => setGmailLink(e.target.value)}
                disabled={submitting}
              />
              <span className="hint">
                Hanya menerima format{' '}
                <code>https://mail.google.com/mail/u/&lt;angka&gt;/d/&lt;kode&gt;/</code>. Bagian
                setelah <code>#</code> akan dibuang otomatis saat disimpan.
              </span>
            </div>

            <div className="alert alert-info" style={{ fontSize: 12 }}>
              <div className="alert-body">
                <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Link delegasi Gmail bisa berubah sewaktu-waktu (mis. setelah logout/login ulang
                  atau urutan akun Google di browser berganti). Silakan perbarui link ini jika
                  tombol <b>Buka Draft di Gmail</b> tidak membuka inbox delegasi yang benar.
                </span>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Tutup
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={14} className="spin" />
                  Menyimpan...
                </>
              ) : (
                'Simpan'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
