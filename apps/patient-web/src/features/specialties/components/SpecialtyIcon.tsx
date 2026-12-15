import {
  Brain,
  Ear,
  Eye,
  HeartPulse,
  Stethoscope,
  Tooth,
} from "@/components/layout/icons";
import { norm } from "../data";

export default function SpecialtyIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const normalizedName = norm(name);
  const Icon = normalizedName.includes("tim mach")
    ? HeartPulse
    : normalizedName.includes("mat")
      ? Eye
      : normalizedName.includes("tai mui hong")
        ? Ear
        : normalizedName.includes("than kinh")
          ? Brain
          : normalizedName.includes("rang ham mat")
            ? Tooth
            : Stethoscope;

  return <Icon aria-hidden="true" className={className} />;
}
