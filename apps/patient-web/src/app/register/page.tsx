import type { Metadata } from "next";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import RegisterForm from "@/features/auth/components/RegisterForm";

export const metadata: Metadata = {
  title: "Đăng ký tài khoản | MediConnect",
};

export default function RegisterPage() {
  return (
    <section className="patient-page">
      <PatientBreadcrumb currentLabel="Đăng ký" />
      <div className="patient-page-container py-8 md:py-10">
        <div className="patient-page-panel mx-auto max-w-5xl p-6 md:p-10">
          <RegisterForm />
        </div>
      </div>
    </section>
  );
}
