import type { Metadata } from "next";
import InvoicesPage from "@/features/invoices/components/InvoicesPage";

export const metadata: Metadata = {
  title: "Hóa đơn đã thanh toán | MediConnect",
};

export default function Page() {
  return <InvoicesPage />;
}
