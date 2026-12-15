import Link from "next/link";
import { Plus } from "./icons";

type BrandLogoProps = {
  variant?: "DEFAULT" | "INVERSE";
};

export default function BrandLogo({ variant = "DEFAULT" }: BrandLogoProps) {
  const isInverse = variant === "INVERSE";

  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5">
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl shadow ${
          isInverse
            ? "bg-white text-[#174A8F]"
            : "bg-[#174A8F] text-white"
        }`}
      >
        <Plus className="h-5 w-5" strokeWidth={3} />
      </span>
      <span className="leading-tight">
        <span
          className={`block text-lg font-extrabold tracking-wide ${
            isInverse ? "text-white" : "text-[#174A8F]"
          }`}
        >
          MEDICONNECT
        </span>
        <span
          className={`block text-[10px] font-semibold uppercase tracking-wider ${
            isInverse ? "text-blue-100" : "text-slate-500"
          }`}
        >
          Clinic Portal
        </span>
      </span>
    </Link>
  );
}
