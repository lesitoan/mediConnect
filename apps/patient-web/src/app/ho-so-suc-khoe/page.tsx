import type { Metadata } from "next";
import HealthRecordPage from "@/features/medical-records/components/HealthRecordPage";

export const metadata: Metadata = {
  title: "Hồ sơ sức khỏe | MediConnect",
  description:
    "Sổ khám bệnh điện tử tổng hợp lịch sử khám, chẩn đoán, đơn thuốc điện tử, kết quả cận lâm sàng và tiền sử sức khỏe của bạn.",
};

export default function Page() {
  return <HealthRecordPage />;
}
