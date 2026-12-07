import type { NavigatorScreenParams } from '@react-navigation/native';
import { AUTH_ROUTES, MAIN_TABS, ROOT_ROUTES } from './routes';
import type { OtpChallenge, OtpPurpose } from '../services/authService';
import type { Profile } from '../services/profileService';
import type { Specialty } from '../services/specialtyService';
import type { Doctor, ScheduleDay, TimeSlot } from '../services/scheduleService';
import type {
  ReviewRecord,
  ReviewVisitContext,
} from '../services/reviewsService';

export type AuthStackParamList = {
  [AUTH_ROUTES.LOGIN]: undefined;
  [AUTH_ROUTES.REGISTER]: undefined;
  [AUTH_ROUTES.FORGOT_PASSWORD]: undefined;
  [AUTH_ROUTES.OTP]: {
    phone: string;
    purpose: OtpPurpose;
    challenge: OtpChallenge;
  };
  [AUTH_ROUTES.SET_PASSWORD]: { phone: string; resetToken: string };
};

export type MainTabParamList = {
  [MAIN_TABS.HOME]: undefined;
  [MAIN_TABS.NOTIFICATIONS]: undefined;
  [MAIN_TABS.LOOKUP]: undefined;
  [MAIN_TABS.PROFILE]: undefined;
  [MAIN_TABS.HEALTH_RECORD_TAB]: undefined;
};

export type RootStackParamList = {
  [ROOT_ROUTES.AUTH]: NavigatorScreenParams<AuthStackParamList>;
  [ROOT_ROUTES.MAIN]: NavigatorScreenParams<MainTabParamList>;
  [ROOT_ROUTES.SELECT_SPECIALTY]: {
    doctorId?: string;
    specialtyId?: string;
    dateKey?: string;
    slotId?: string;
  } | undefined;
  [ROOT_ROUTES.SELECT_TIME_SLOT]: {
    profile: Profile;
    specialty: Specialty;
    doctor: Doctor;
    preferredDateKey?: string;
    preferredSlotId?: string;
  };
  [ROOT_ROUTES.CONFIRM_BOOKING]: {
    profile: Profile;
    specialty: Specialty;
    doctor: Doctor;
    day: ScheduleDay;
    slot: TimeSlot;
  };
  [ROOT_ROUTES.APPOINTMENT_HISTORY]: undefined;
  [ROOT_ROUTES.RESCHEDULE]: { appointmentId: string };
  [ROOT_ROUTES.CANCEL_APPOINTMENT]: { appointmentId: string; appointmentCode: string };
  [ROOT_ROUTES.AI_CHAT]: undefined;
  [ROOT_ROUTES.HEALTH_RECORD]: undefined;
  [ROOT_ROUTES.VISIT_HISTORY]: undefined;
  [ROOT_ROUTES.LAB_RESULTS]: { consultationId?: string } | undefined;
  [ROOT_ROUTES.PRESCRIPTION]: undefined;
  [ROOT_ROUTES.ALLERGY_HISTORY]: undefined;
  [ROOT_ROUTES.REVIEW_LIST]: undefined;
  [ROOT_ROUTES.RATING]: {
    visit: ReviewVisitContext;
    initialReview: ReviewRecord | null;
    mode: 'CREATE' | 'EDIT' | 'VIEW';
  };
  [ROOT_ROUTES.INVOICE_LIST]: undefined;
  [ROOT_ROUTES.INVOICE_DETAIL]: { invoiceId: string };
  [ROOT_ROUTES.SEARCH]: undefined;
  [ROOT_ROUTES.DOCTOR_DETAIL]: { doctorId: string };
  [ROOT_ROUTES.PERSONAL_INFO]: undefined;
  [ROOT_ROUTES.CHANGE_PASSWORD]: undefined;
};