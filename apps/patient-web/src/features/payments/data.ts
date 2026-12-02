export type ItemIcon = "visit" | "endoscopy" | "lab" | "drug";

export type InvoiceItem = {
  icon: ItemIcon;
  name: string;
  desc: string;
  original: number; // nguyên giá
  bhyt: number; // BHYT chi trả
};

export type Invoice = {
  code: string; // mã phiên khám
  invoiceNo: string;
  basePending: boolean; // trạng thái trong dữ liệu gốc
  doctor: { name: string; dept: string; initials: string };
  location: string;
  time: string;
  diagnosis: string;
  note: string;
  items: InvoiceItem[];
  advance: number; // tạm ứng trước khám
  points: number; // ưu đãi MediPoint
};

export function totals(inv: Invoice) {
  const gross = inv.items.reduce((s, i) => s + i.original, 0);
  const bhyt = inv.items.reduce((s, i) => s + i.bhyt, 0);
  const remaining = Math.max(0, gross - bhyt - inv.advance - inv.points);
  return { gross, bhyt, advance: inv.advance, points: inv.points, remaining };
}

// Định dạng tiền thủ công để SSR và client luôn cho cùng kết quả
export const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");