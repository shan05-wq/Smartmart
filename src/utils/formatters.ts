export function formatPKR(amount: number | undefined | null): string {
  const num = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0;
  return `Rs. ${new Intl.NumberFormat('en-PK', {
    maximumFractionDigits: 2,
  }).format(num)}`;
}

export function getKarachiDateISO(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getKarachiMonthISO(date: Date = new Date()): string {
  return getKarachiDateISO(date).slice(0, 7);
}

export function formatKarachiDateTime(value: unknown): string {
  const date = toJsDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toJsDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function normalizePakistaniPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) return digits;
  if (digits.startsWith('03') && digits.length === 11) return `92${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppOrderUrl(params: {
  whatsappNumber: string;
  businessName: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  city: string;
  area?: string;
  items: { name: string; quantity: number; unit: string; unitPrice: number; lineTotal: number }[];
  totalAmount: number;
  paymentMethod: string;
}): string {
  const phone = normalizePakistaniPhone(params.whatsappNumber || '03001234567');
  const lines = [
    `*New Order — ${params.businessName}*`,
    `Order #: ${params.orderNumber}`,
    `Customer: ${params.customerName}`,
    `Mobile: ${params.customerPhone}`,
    `Address: ${params.deliveryAddress}${params.area ? `, ${params.area}` : ''}, ${params.city}`,
    `Payment: ${params.paymentMethod}`,
    '',
    '*Items:*',
    ...params.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.name} (${item.quantity} ${item.unit} × Rs. ${item.unitPrice}) = Rs. ${item.lineTotal}`,
    ),
    '',
    `*Total Amount: ${formatPKR(params.totalAmount)}*`,
  ];
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
