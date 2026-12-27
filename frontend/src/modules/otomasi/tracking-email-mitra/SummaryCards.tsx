interface SummaryCardsProps {
  summary: Record<string, number>;
  selectedStatus: string;
  onSelectStatus: (status: string) => void;
}

const CARDS: Array<{ key: string; label: string; filterVal: string; accent: string }> = [
  { key: 'total', label: 'Total Baris', filterVal: '', accent: 'accent-total' },
  { key: 'Belum Ada Draft', label: 'Belum Ada Draft', filterVal: 'Belum Ada Draft', accent: '' },
  { key: 'Draft Siap', label: 'Draft Siap', filterVal: 'Draft Siap', accent: 'accent-draft' },
  { key: 'Menunggu Balasan', label: 'Menunggu Balasan', filterVal: 'Menunggu Balasan', accent: 'accent-wait' },
  { key: 'Dibalas Tanpa Lampiran', label: 'Tanpa Lampiran', filterVal: 'Dibalas Tanpa Lampiran', accent: 'accent-warn' },
  { key: 'Diterima', label: 'Diterima', filterVal: 'Diterima', accent: 'accent-ok' },
  { key: 'Batal', label: 'Batal', filterVal: 'Batal', accent: 'accent-cancel' }
];

export function SummaryCards({ summary, selectedStatus, onSelectStatus }: SummaryCardsProps) {
  return (
    <section className="summary-grid" aria-label="Ringkasan jumlah per status">
      {CARDS.map((card) => {
        const value = summary[card.key] ?? 0;
        const isSelected = selectedStatus === card.filterVal;
        return (
          <button
            key={card.key}
            type="button"
            className={`summary-card ${card.accent} ${isSelected ? 'selected' : ''}`}
            onClick={() => onSelectStatus(card.filterVal === selectedStatus ? '' : card.filterVal)}
            title={card.filterVal ? `Filter status: ${card.filterVal}` : 'Tampilkan semua status'}
          >
            <span className="summary-card-label">{card.label}</span>
            <span className="summary-card-value">{value}</span>
          </button>
        );
      })}
    </section>
  );
}
