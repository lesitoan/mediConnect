import { getPublicApiItems } from "@/lib/api/publicApi";
import { isPlaceholderContent } from "@/lib/isPlaceholderContent";

export type PublicSpecialty = {
  id: string;
  code: string;
  name: string;
  roomCode: string;
  description: string | null;
};

export function getPublicSpecialties(signal?: AbortSignal) {
  return getPublicApiItems<PublicSpecialty>("/specialties", signal).then(
    (items) =>
      items.filter(
        (specialty) =>
          !isPlaceholderContent(
            specialty.name,
            specialty.code,
            specialty.roomCode,
            specialty.description,
          ),
      ),
  );
}
