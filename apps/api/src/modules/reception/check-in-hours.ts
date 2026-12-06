const CLINIC_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const CHECK_IN_START_MINUTES = 7 * 60;
const CHECK_IN_END_MINUTES = 18 * 60;

export function isWithinReceptionCheckInHours(now: Date): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const minute = parts.find((part) => part.type === 'minute')?.value;
  if (!hour || !minute) {
    throw new Error('Could not determine clinic time for check-in.');
  }

  const clinicMinutes = Number(hour) * 60 + Number(minute);
  return (
    clinicMinutes >= CHECK_IN_START_MINUTES &&
    clinicMinutes < CHECK_IN_END_MINUTES
  );
}
