import { canAccessStaffPath } from "@/features/auth/authRoutes";

export function getNotificationPath(
  referenceType: string | null | undefined,
  role: unknown,
): string | null {
  let path: string | null = null;
  if (referenceType === "APPOINTMENT") {
    if (role === "DOCTOR") path = "/examinations";
    if (role === "RECEPTIONIST") path = "/reception";
  }
  if (referenceType === "LEAVE_REQUEST") {
    path = role === "ADMIN" ? "/schedules/approvals" : "/schedules/calendar";
  }
  if (referenceType === "SCHEDULE_EXCEPTION" && role === "ADMIN")
    path = "/exceptions";
  return path && canAccessStaffPath(role, path) ? path : null;
}
