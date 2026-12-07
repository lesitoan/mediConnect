import { Platform, Share } from 'react-native';
import { apiRequest } from './apiClient';

export type InvoicePaymentStatus =
  | 'UNPAID'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'OVERPAID'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type InvoiceCharge = {
  code: string;
  label: string;
  note: string;
  quantity: number;
  unitPrice: number;
  amount: number;
};

export type Invoice = {
  id: string;
  code: string;
  appointmentCode: string;
  issuedAt: string;
  patient: {
    id: string;
    code: string;
    fullName: string;
    phone: string | null;
  };
  status: 'OPEN' | 'VOID';
  currency: string;
  paymentStatus: InvoicePaymentStatus;
  amount: number;
  receivedAmount: number;
  refundedAmount: number;
  outstandingAmount: number;
  charges: InvoiceCharge[];
};

export type InvoiceOverview = {
  year: number;
  totalPaid: number;
  invoiceCount: number;
  invoices: Invoice[];
};

const PAYMENT_STATUS_LABELS: Record<InvoicePaymentStatus, string> = {
  UNPAID: 'Chờ thanh toán',
  PARTIALLY_PAID: 'Đã thu một phần',
  PAID: 'Đã thanh toán',
  OVERPAID: 'Thu thừa',
  PARTIALLY_REFUNDED: 'Hoàn một phần',
  REFUNDED: 'Đã hoàn tiền',
};
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readAmount(value: unknown): number {
  const amount =
    typeof value === 'number' || typeof value === 'string'
      ? Number(value)
      : Number.NaN;
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error('API trả về số tiền hóa đơn không hợp lệ.');
  }
  return amount;
}

function readChargeDetails(value: unknown): InvoiceCharge[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error('API trả về chi tiết khoản phí không hợp lệ.');
  }
  return value.map((entry) => {
    if (!isRecord(entry)) {
      throw new Error('API trả về chi tiết khoản phí không hợp lệ.');
    }

    if (
      typeof entry.quantity !== 'number' ||
      !Number.isSafeInteger(entry.quantity) ||
      entry.quantity <= 0
    ) {
      throw new Error('API trả về số lượng khoản phí không hợp lệ.');
    }
    const quantity = entry.quantity;
    const serviceName =
      typeof entry.serviceName === 'string' ? entry.serviceName.trim() : '';
    const explicitLabel =
      typeof entry.label === 'string' ? entry.label.trim() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const specialtyName =
      typeof entry.specialtyName === 'string'
        ? entry.specialtyName.trim()
        : '';
    const code = typeof entry.code === 'string' ? entry.code : '';
    const label =
      explicitLabel ||
      serviceName ||
      name ||
      (specialtyName
        ? code === 'CONSULTATION_FEE'
          ? `Phí khám ${specialtyName}`
          : `Khám ${specialtyName}`
        : code || 'Phí dịch vụ');
    const note =
      typeof entry.purpose === 'string'
        ? entry.purpose
        : typeof entry.instructions === 'string'
          ? entry.instructions
          : '';

    return {
      code,
      label,
      note,
      quantity,
      unitPrice: readAmount(entry.unitPrice),
      amount: readAmount(entry.amount),
    };
  });
}

function mapInvoice(
  value: unknown,
  patient: unknown,
  appointmentCode: string,
): Invoice {
  if (!isRecord(value) || !isRecord(patient)) {
    throw new Error('API trả về hóa đơn không hợp lệ.');
  }
  if (
    typeof value.id !== 'string' ||
    typeof value.invoiceCode !== 'string' ||
    typeof value.createdAt !== 'string' ||
    typeof value.status !== 'string' ||
    typeof value.currency !== 'string' ||
    (typeof value.totalAmount !== 'string' &&
      typeof value.totalAmount !== 'number') ||
    typeof patient.id !== 'string' ||
    typeof patient.patientCode !== 'string' ||
    typeof patient.fullName !== 'string'
  ) {
    throw new Error('API thiếu thông tin bắt buộc của hóa đơn.');
  }
  if (value.status !== 'OPEN' && value.status !== 'VOID') {
    throw new Error('API trả về trạng thái hóa đơn không hợp lệ.');
  }

  const amount = readAmount(value.totalAmount);
  if (!Array.isArray(value.transactions)) {
    throw new Error('API trả về danh sách giao dịch thanh toán không hợp lệ.');
  }
  const receivedAmount = readAmount(
    value.transactions.reduce<number>((total, transaction) => {
      if (!isRecord(transaction)) {
        throw new Error('API trả về giao dịch thanh toán không hợp lệ.');
      }
      return total + readAmount(transaction.amount);
    }, 0),
  );
  const paymentStatus: InvoicePaymentStatus =
    amount > 0 && receivedAmount > amount
      ? 'OVERPAID'
      : amount > 0 && receivedAmount === amount
        ? 'PAID'
        : receivedAmount > 0
          ? 'PARTIALLY_PAID'
          : 'UNPAID';

  return {
    id: value.id,
    code: value.invoiceCode,
    appointmentCode,
    issuedAt: value.createdAt,
    patient: {
      id: patient.id,
      code: patient.patientCode,
      fullName: patient.fullName,
      phone: typeof patient.phone === 'string' ? patient.phone : null,
    },
    status: value.status,
    currency: value.currency.trim(),
    paymentStatus,
    amount,
    receivedAmount,
    refundedAmount: 0,
    outstandingAmount: Math.max(amount - receivedAmount, 0),
    charges: readChargeDetails(value.chargeDetails),
  };
}

function extractRows(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (isRecord(value) && Array.isArray(value.data)) return value.data;
  if (isRecord(value) && Array.isArray(value.items)) return value.items;
  throw new Error('API trả về danh sách lịch hẹn không hợp lệ.');
}

function mapAppointmentInvoices(value: unknown): Invoice[] {
  if (
    !isRecord(value) ||
    typeof value.appointmentCode !== 'string' ||
    !isRecord(value.patient) ||
    !Array.isArray(value.invoices)
  ) {
    throw new Error('API trả về lịch hẹn kèm hóa đơn không hợp lệ.');
  }
  const appointmentCode = value.appointmentCode;
  return value.invoices.map((invoice) =>
    mapInvoice(invoice, value.patient, appointmentCode),
  );
}

export async function getInvoiceOverview(): Promise<InvoiceOverview> {
  const response = await apiRequest<unknown>('/me/appointments');
  const invoices = extractRows(response)
    .flatMap(mapAppointmentInvoices)
    .sort(
      (first, second) =>
        new Date(second.issuedAt).getTime() - new Date(first.issuedAt).getTime(),
    );

  return {
    year: new Date().getFullYear(),
    totalPaid: invoices.reduce(
      (sum, invoice) => sum + invoice.receivedAmount - invoice.refundedAmount,
      0,
    ),
    invoiceCount: invoices.length,
    invoices,
  };
}

export async function getInvoiceById(invoiceId: string): Promise<Invoice> {
  const overview = await getInvoiceOverview();
  const invoice = overview.invoices.find(({ id }) => id === invoiceId);
  if (!invoice) throw new Error('Không tìm thấy hóa đơn.');
  return invoice;
}

export function formatIssuedDate(issuedAt: string): string {
  const date = new Date(issuedAt);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

export function formatIssuedTime(issuedAt: string): string {
  const date = new Date(issuedAt);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

export function getInvoicePaymentStatusLabel(status: InvoicePaymentStatus): string {
  return PAYMENT_STATUS_LABELS[status];
}

export function getInvoiceStatusLabel(invoice: Invoice): string {
  return invoice.status === 'VOID'
    ? 'Đã hủy'
    : getInvoicePaymentStatusLabel(invoice.paymentStatus);
}

function formatAmount(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} ₫`;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (character) => {
    const escaped: Record<string, string> = {
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      '"': '&quot;',
      "'": '&apos;',
    };
    return escaped[character] ?? character;
  });
}

function createInvoiceImageDataUri(invoice: Invoice): string {
  const width = 900;
  const rowHeight = 76;
  const tableTop = 350;
  const totalsTop = tableTop + Math.max(invoice.charges.length, 1) * rowHeight + 36;
  const height = totalsTop + 220;
  const chargeRows = invoice.charges.length
    ? invoice.charges
    : [{
        code: '',
        label: 'Chưa có chi tiết khoản phí',
        note: '',
        quantity: 0,
        unitPrice: 0,
        amount: 0,
      }];
  const rows = chargeRows.map((charge, index) => {
    const y = tableTop + 70 + index * rowHeight;
    return `
      <line x1="52" y1="${y + 22}" x2="848" y2="${y + 22}" stroke="#E2E8F0"/>
      <text x="60" y="${y}" font-size="21" fill="#172B4D" textLength="440" lengthAdjust="spacingAndGlyphs">${escapeXml(charge.label)}</text>
      <text x="525" y="${y}" font-size="19" text-anchor="middle" fill="#475569">${charge.quantity}</text>
      <text x="675" y="${y}" font-size="19" text-anchor="end" fill="#475569">${escapeXml(formatAmount(charge.unitPrice))}</text>
      <text x="840" y="${y}" font-size="19" text-anchor="end" font-weight="700" fill="#172B4D">${escapeXml(formatAmount(charge.amount))}</text>
      ${charge.note ? `<text x="60" y="${y + 26}" font-size="14" fill="#64748B">${escapeXml(charge.note)}</text>` : ''}
    `;
  }).join('');
  const patientName = escapeXml(invoice.patient.fullName);
  const patientCode = escapeXml(invoice.patient.code);
  const patientPhone = escapeXml(invoice.patient.phone ?? '—');
  const invoiceCode = escapeXml(invoice.code);
  const appointmentCode = escapeXml(invoice.appointmentCode);
  const statusLabel = escapeXml(getInvoiceStatusLabel(invoice));
  const paymentRows =
    invoice.status === 'VOID'
      ? `<text x="60" y="${totalsTop + 56}" font-size="17" fill="#B42318">Hóa đơn đã hủy</text>`
      : `
        <text x="60" y="${totalsTop + 56}" font-size="17" fill="#475569">Đã thanh toán</text>
        <text x="840" y="${totalsTop + 56}" font-size="17" text-anchor="end" fill="#475569">${escapeXml(formatAmount(invoice.receivedAmount))}</text>
        <text x="60" y="${totalsTop + 94}" font-size="17" fill="#475569">Còn phải thanh toán</text>
        <text x="840" y="${totalsTop + 94}" font-size="17" text-anchor="end" fill="#475569">${escapeXml(formatAmount(invoice.outstandingAmount))}</text>
      `;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="#F1F5F9"/>
      <rect x="28" y="28" width="844" height="${height - 56}" rx="24" fill="#FFFFFF"/>
      <path d="M52 28h796a24 24 0 0 1 24 24v72H28V52a24 24 0 0 1 24-24Z" fill="#E0F2FE"/>
      <text x="60" y="82" font-size="19" font-weight="700" fill="#005B8D">MEDICONNECT · HÓA ĐƠN</text>
      <text x="60" y="142" font-size="28" font-weight="700" fill="#102A43">Hóa đơn thanh toán</text>
      <text x="60" y="188" font-size="18" fill="#475569">Mã hóa đơn: ${invoiceCode}</text>
      <text x="60" y="222" font-size="18" fill="#475569">Lập ngày: ${formatIssuedDate(invoice.issuedAt)} ${formatIssuedTime(invoice.issuedAt)}</text>
      <text x="60" y="270" font-size="18" font-weight="700" fill="#172B4D">Bệnh nhân: ${patientName}</text>
      <text x="60" y="302" font-size="16" fill="#475569">Mã bệnh nhân: ${patientCode} · SĐT: ${patientPhone}</text>
      <text x="60" y="334" font-size="16" fill="#475569">Mã lịch hẹn: ${appointmentCode}</text>
      <rect x="52" y="${tableTop}" width="796" height="48" rx="8" fill="#EFF6FF"/>
      <text x="60" y="${tableTop + 31}" font-size="16" font-weight="700" fill="#1E3A5F">Khoản phí</text>
      <text x="525" y="${tableTop + 31}" font-size="16" text-anchor="middle" font-weight="700" fill="#1E3A5F">SL</text>
      <text x="675" y="${tableTop + 31}" font-size="16" text-anchor="end" font-weight="700" fill="#1E3A5F">Đơn giá</text>
      <text x="840" y="${tableTop + 31}" font-size="16" text-anchor="end" font-weight="700" fill="#1E3A5F">Thành tiền</text>
      ${rows}
      <text x="60" y="${totalsTop + 12}" font-size="19" font-weight="700" fill="#172B4D">Tổng tiền</text>
      <text x="840" y="${totalsTop + 12}" font-size="24" text-anchor="end" font-weight="700" fill="#005B8D">${escapeXml(formatAmount(invoice.amount))}</text>
      ${paymentRows}
      <text x="60" y="${totalsTop + 150}" font-size="16" fill="#64748B">Trạng thái: ${statusLabel}</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function downloadInvoiceImage(invoice: Invoice): Promise<void> {
  const uri = createInvoiceImageDataUri(invoice);
  const fileName = `hoa-don-${invoice.code.replace(/[^\w.-]/g, '_')}.svg`;

  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') {
      throw new Error('Không thể tải ảnh hóa đơn trên thiết bị này.');
    }
    const link = document.createElement('a');
    link.href = uri;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }

  await Share.share({
    title: `Hóa đơn ${invoice.code}`,
    message: `${fileName}\n${uri}`,
    url: uri,
  });
}
