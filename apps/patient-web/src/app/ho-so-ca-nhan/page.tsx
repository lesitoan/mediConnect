import type { Metadata } from "next";
import ProfilePage from "@/features/profiles/components/ProfilePage";

export const metadata: Metadata = {
  title: "Hồ sơ cá nhân | MediConnect",
  description:
    "Quản lý thông tin định danh cá nhân, liên hệ khẩn cấp, dị ứng và bảo mật tài khoản tại MediConnect.",
};

export default function Page() {
  return <ProfilePage />;
}

