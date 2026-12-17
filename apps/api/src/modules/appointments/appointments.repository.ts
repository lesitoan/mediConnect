import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import {
  AppointmentStatus,
  CareSessionStatus,
} from '../../generated/prisma/enums';
import { PrismaService } from '../database/services/prisma.service';
import { InvoiceQueriesService } from '../invoices/invoice-queries.service';

type DatabaseClient = PrismaService | Prisma.TransactionClient;

const DOCTOR_PUBLIC_INCLUDE = {
  user: { select: { id: true, fullName: true } },
  specialty: true,
} as const;

const APPOINTMENT_INCLUDE = {
  patient: {
    select: {
      id: true,
      userId: true,
      patientCode: true,
      fullName: true,
      dateOfBirth: true,
      gender: true,
      phone: true,
      email: true,
      address: true,
      emergencyContactName: true,
      emergencyContactPhone: true,
      createdAt: true,
      updatedAt: true,
    },
  },
  careSessions: {
    include: {
      specialty: true,
      consultation: {
        select: {
          id: true,
          review: true,
        },
      },
      appointmentSlot: {
        include: {
          doctorSchedule: {
            include: { doctor: { include: DOCTOR_PUBLIC_INCLUDE } },
          },
        },
      },
    },
  },
  invoices: {
    include: {
      transactions: {
        where: {
          transactionType: 'PAYMENT',
          status: 'SUCCESS',
        },
        select: { amount: true },
      },
    },
  },
} as const;

@Injectable()
export class AppointmentsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoiceQueriesService,
  ) {}

  findPatientByUserId(userId: string) {
    return this.prisma.patient.findUnique({ where: { userId } });
  }

  expireMissedCheckInsForPatient(
    patientId: string,
    cutoff: Date,
    client: DatabaseClient = this.prisma,
  ) {
    return client.careSession.updateMany({
      where: {
        status: CareSessionStatus.SCHEDULED,
        appointment: {
          patientId,
          status: AppointmentStatus.CONFIRMED,
        },
        appointmentSlot: {
          startsAt: { lt: cutoff },
        },
      },
      data: { status: CareSessionStatus.NO_SHOW },
    });
  }

  closeUnfinishedSessionsBefore(
    cutoff: Date,
    patientId?: string,
    client: DatabaseClient = this.prisma,
  ) {
    return client.careSession.updateMany({
      where: {
        status: {
          in: [
            CareSessionStatus.SCHEDULED,
            CareSessionStatus.CHECKED_IN,
            CareSessionStatus.WAITING,
            CareSessionStatus.CALLED,
            CareSessionStatus.SKIPPED,
          ],
        },
        appointment: {
          status: AppointmentStatus.CONFIRMED,
          ...(patientId ? { patientId } : {}),
        },
        appointmentSlot: { startsAt: { lt: cutoff } },
      },
      data: { status: CareSessionStatus.NO_SHOW },
    });
  }

  findSlotForBooking(slotId: string, client: DatabaseClient = this.prisma) {
    return client.appointmentSlot.findUnique({
      where: { id: slotId },
      include: {
        careSessions: {
          where: {
            status: {
              notIn: [CareSessionStatus.CANCELLED, CareSessionStatus.NO_SHOW],
            },
          },
          select: { id: true },
        },
        doctorSchedule: {
          include: {
            doctor: {
              include: {
                user: {
                  select: {
                    id: true,
                    fullName: true,
                    status: true,
                    deletedAt: true,
                    role: {
                      select: { name: true, status: true, deletedAt: true },
                    },
                  },
                },
                specialty: true,
              },
            },
          },
        },
      },
    });
  }

  findPatientAppointments(patientId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const appointments = await tx.appointment.findMany({
          where: { patientId },
          include: APPOINTMENT_INCLUDE,
          orderBy: { createdAt: 'desc' },
        });
        return this.withBalances(appointments, tx);
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  findPatientAppointment(patientId: string, appointmentId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const appointment = await tx.appointment.findFirst({
          where: { id: appointmentId, patientId },
          include: APPOINTMENT_INCLUDE,
        });
        return appointment
          ? (await this.withBalances([appointment], tx))[0]
          : null;
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async withBalances(
    appointments: Prisma.AppointmentGetPayload<{
      include: typeof APPOINTMENT_INCLUDE;
    }>[],
    tx: Prisma.TransactionClient,
  ) {
    const balances = new Map(
      (
        await this.invoices.summaries(
          tx,
          appointments.flatMap((item) =>
            item.invoices.map((invoice) => invoice.id),
          ),
        )
      ).map((item) => [item.id, item]),
    );
    return appointments.map((item) => ({
      ...item,
      invoices: item.invoices.map((invoice) => {
        const balance = balances.get(invoice.id)!;
        return {
          ...invoice,
          receivedAmount: balance.receivedAmount,
          refundedAmount: balance.refundedAmount,
          outstandingAmount: balance.outstandingAmount,
          overpaidAmount: balance.overpaidAmount,
          paymentStatus: balance.paymentStatus,
          hasPendingReconciliation: balance.hasPendingReconciliation,
        };
      }),
    }));
  }

  createAppointment(
    data: Prisma.AppointmentUncheckedCreateInput,
    client: DatabaseClient,
  ) {
    return client.appointment.create({
      data,
      include: APPOINTMENT_INCLUDE,
    });
  }

  createCareSession(
    data: Prisma.CareSessionUncheckedCreateInput,
    client: DatabaseClient,
  ) {
    return client.careSession.create({ data });
  }

  updateAppointment(
    appointmentId: string,
    data: Prisma.AppointmentUncheckedUpdateInput,
    client: DatabaseClient,
  ) {
    return client.appointment.update({
      where: { id: appointmentId },
      data,
      include: APPOINTMENT_INCLUDE,
    });
  }

  updateCareSession(
    careSessionId: string,
    data: Prisma.CareSessionUncheckedUpdateInput,
    client: DatabaseClient,
  ) {
    return client.careSession.update({ where: { id: careSessionId }, data });
  }

  transaction<T>(callback: (client: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(callback, {
      isolationLevel: 'Serializable',
    });
  }
}
