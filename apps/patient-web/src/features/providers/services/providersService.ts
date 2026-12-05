import { getPublicApiItems } from "@/lib/api/publicApi";
import { isPlaceholderContent } from "@/lib/isPlaceholderContent";

const SHOULD_FILTER_PLACEHOLDERS = process.env.NODE_ENV === "production";

export type PublicDoctor = {
  id: string;
  doctorCode: string;
  academicTitle: string | null;
  qualification: string | null;
  bio: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  averageRating?: number | null;
  reviewCount?: number;
  specialty: {
    id: string;
    code: string;
    name: string;
    roomCode: string;
  };
  user: {
    fullName: string;
  };
};

export function getPublicDoctors(signal?: AbortSignal) {
  return getPublicApiItems<PublicDoctor>("/providers", signal).then((items) =>
    items.filter(
      (doctor) =>
        doctor.isActive &&
        (!SHOULD_FILTER_PLACEHOLDERS ||
          !isPlaceholderContent(
            doctor.user.fullName,
            doctor.bio,
            doctor.specialty.name,
            doctor.doctorCode,
          )),
    ),
  );
}
