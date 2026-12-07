export const AUTH_ROUTES = {
  LOGIN: 'Login',
  REGISTER: 'Register',
  FORGOT_PASSWORD: 'ForgotPassword',
  OTP: 'Otp',
  SET_PASSWORD: 'SetPassword',
} as const;

export const MAIN_TABS = {
  HOME: 'Home',
  NOTIFICATIONS: 'Notifications',
  LOOKUP: 'Lookup',
  PROFILE: 'Profile',
  HEALTH_RECORD_TAB: 'HealthRecordTab',
} as const;

export const ROOT_ROUTES = {
  AUTH: 'Auth',
  MAIN: 'Main',
  SELECT_SPECIALTY: 'SelectSpecialty',
  SELECT_TIME_SLOT: 'SelectTimeSlot',
  CONFIRM_BOOKING: 'ConfirmBooking',
  APPOINTMENT_HISTORY: 'AppointmentHistory',
  RESCHEDULE: 'Reschedule',
  CANCEL_APPOINTMENT: 'CancelAppointment',
  AI_CHAT: 'AIChat',
  HEALTH_RECORD: 'HealthRecord',
  VISIT_HISTORY: 'VisitHistory',
  LAB_RESULTS: 'LabResults',
  PRESCRIPTION: 'Prescription',
  ALLERGY_HISTORY: 'AllergyHistory',
  REVIEW_LIST: 'ReviewList',
  RATING: 'Rating',
  INVOICE_LIST: 'InvoiceList',
  INVOICE_DETAIL: 'InvoiceDetail',
  SEARCH: 'Search',
  DOCTOR_DETAIL: 'DoctorDetail',
  PERSONAL_INFO: 'PersonalInfo',
  CHANGE_PASSWORD: 'ChangePassword',
} as const;