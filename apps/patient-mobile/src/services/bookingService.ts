import { apiRequest } from './apiClient';

export type CreateAppointmentPayload = {
  appointmentSlotId: string;
  reason?: string;
};

export type CreatedAppointment = {
  id: string;
  code: string;
};

type CreatedAppointmentResponse = {
  id: string;
  appointmentCode: string;
};

export async function createAppointment(
  payload: CreateAppointmentPayload,
): Promise<CreatedAppointment> {
  const appointment = await apiRequest<CreatedAppointmentResponse>(
    '/me/appointments',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return {
    id: appointment.id,
    code: appointment.appointmentCode,
  };
}
