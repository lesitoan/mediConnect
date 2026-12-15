import type { Metadata } from "next";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import LoginForm from "@/features/auth/components/LoginForm";
import LoginPromoPanel from "@/features/auth/components/LoginPromoPanel";

export const metadata: Metadata = {
  title: "Đăng nhập | MediConnect",
};

export default function LoginPage() {
  return (
    <section className="patient-page">
      <PatientBreadcrumb currentLabel="Đăng nhập" />
      <div className="patient-page-container py-8 md:py-10">
        <div className="patient-page-panel mx-auto grid max-w-6xl overflow-hidden lg:grid-cols-2">
          <LoginPromoPanel />
          <div className="bg-white">
            <LoginForm />
          </div>
        </div>
      </div>
    </section>
  );
}
