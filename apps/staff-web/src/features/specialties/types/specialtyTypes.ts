export interface SpecialtyRecord {
  type?: "CLINICAL" | "PARACLINICAL";
  id: string;
  code: string;
  name: string;
  description: string | null;
  roomCode: string;
  consultationFee: string | null;
  isActive: boolean;
}
export interface CreateSpecialtyInput {
  type?: "CLINICAL" | "PARACLINICAL";
  code: string;
  name: string;
  roomCode: string;
  description: string | null;
  consultationFee: string | null;
}
