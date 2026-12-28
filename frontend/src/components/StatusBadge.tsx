interface BadgeProps {
  value: string;
}

export function StatusBadge({ value }: BadgeProps) {
  const label = value || 'Belum ada draft';
  let cls = 'badge-gray';

  if (label === 'Draft Siap') cls = 'badge-yellow';
  else if (label === 'Menunggu Balasan') cls = 'badge-blue';
  else if (label === 'Dibalas Tanpa Lampiran') cls = 'badge-orange';
  else if (label === 'Diterima') cls = 'badge-green';
  else if (label === 'Batal') cls = 'badge-red';

  return <span className={`badge ${cls}`}>{label}</span>;
}

export function TahapBadge({ value }: BadgeProps) {
  if (!value) return <span className="badge badge-gray">-</span>;
  const cls = value.includes('P7') ? 'badge-purple' : 'badge-blue';
  return <span className={`badge ${cls}`}>{value}</span>;
}

export function SeleksiBadge({ value }: BadgeProps) {
  if (!value) return <span className="badge badge-gray">-</span>;
  let cls = 'badge-gray';
  if (value === 'Mitra Dipilih') cls = 'badge-green';
  else if (value === 'Menunggu Seleksi') cls = 'badge-blue';
  else if (value === 'Mitra Tidak Dipilih') cls = 'badge-gray';
  return <span className={`badge ${cls}`}>{value}</span>;
}
