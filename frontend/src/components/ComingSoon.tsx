import { Clock } from 'lucide-react';

interface ComingSoonProps {
  category: string;
  title: string;
  description?: string;
  onBackToActive?: () => void;
}

export function ComingSoon({ category, title, description, onBackToActive }: ComingSoonProps) {
  return (
    <div className="page-body">
      <div className="coming-soon">
        <div className="coming-soon-icon">
          <Clock size={26} />
        </div>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '1px',
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
            marginBottom: 6
          }}
        >
          {category}
        </div>
        <h2>{title} — Segera hadir</h2>
        <p>
          {description ||
            'Modul ini sedang disiapkan dan akan dikembangkan pada tahap berikutnya. Struktur aplikasi sudah siap sehingga fitur baru dapat langsung ditambahkan.'}
        </p>
        {onBackToActive && (
          <button type="button" className="btn btn-primary" onClick={onBackToActive}>
            Kembali ke Tracking Email Mitra
          </button>
        )}
      </div>
    </div>
  );
}
