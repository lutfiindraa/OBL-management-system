import { ReactNode } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message?: string;
  children?: ReactNode;
  confirmLabel?: string;
  loadingLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  children,
  confirmLabel = 'Ya, Batalkan',
  loadingLabel = 'Memproses...',
  loading = false,
  onConfirm,
  onCancel
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="modal modal-sm">
        <div className="modal-header">
          <h3 id="confirm-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} color="#b91c1c" />
            {title}
          </h3>
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={loading}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          {message && (
            <p style={{ margin: 0, color: 'var(--text-main)', lineHeight: 1.6 }}>{message}</p>
          )}
          {children}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={loading}>
            Kembali
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={loading}>
            {loading ? (
              <>
                <Loader2 size={14} className="spin" />
                {loadingLabel}
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
