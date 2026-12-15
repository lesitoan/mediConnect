import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '../../generated/prisma/client';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { PaginationUtils } from '../../common/utils/pagination.utils';
import { PrismaService } from '../database/services/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notifyAppointmentChange(
    tx: Prisma.TransactionClient,
    appointmentId: string,
    notificationType: string,
    title: string,
    extraRecipientUserIds: string[] = [],
  ) {
    const appointment = await tx.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      select: {
        patient: { select: { userId: true } },
        careSessions: {
          select: {
            appointmentSlot: {
              select: {
                doctorSchedule: {
                  select: { doctor: { select: { userId: true } } },
                },
              },
            },
          },
        },
      },
    });
    const ids = [
      appointment.patient.userId,
      ...extraRecipientUserIds,
      ...appointment.careSessions.map(
        (item) => item.appointmentSlot.doctorSchedule.doctor.userId,
      ),
    ].filter((id): id is string => Boolean(id));
    const users = await tx.user.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        role: { status: 'ACTIVE', deletedAt: null },
        OR: [{ id: { in: ids } }, { role: { name: UserRole.RECEPTIONIST } }],
      },
      select: { id: true },
    });
    if (users.length)
      await tx.notification.createMany({
        data: users.map(({ id }) => ({
          userId: id,
          notificationType,
          title,
          content: 'Mở danh sách lịch hẹn để xem thông tin mới nhất.',
          referenceType: 'APPOINTMENT',
          referenceId: appointmentId,
        })),
      });
  }

  async list(userId: string, query: PaginationDto) {
    const page = new PaginationUtils().extractSkipTakeFromPagination(query);
    const [items, total, unreadCount] = await this.prisma.$transaction(
      [
        this.prisma.notification.findMany({
          where: { userId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: page.skip,
          take: page.take,
        }),
        this.prisma.notification.count({ where: { userId } }),
        this.prisma.notification.count({ where: { userId, readAt: null } }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      data: { items, unreadCount },
      pagination: page.convertPaginationResponseDtoFromTotalRecords(total),
    };
  }

  async markRead(id: string, userId: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
    });
    if (!notification) throw new NotFoundException('Không tìm thấy thông báo.');
    return notification;
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count, unreadCount: 0 };
  }

  create(
    tx: Prisma.TransactionClient,
    userId: string | null,
    notificationType: string,
    title: string,
    content: string,
    referenceType: string,
    referenceId: string,
  ) {
    if (!userId) return;
    return tx.notification.create({
      data: {
        userId,
        notificationType,
        title,
        content,
        referenceType,
        referenceId,
      },
    });
  }

  async createForRole(
    tx: Prisma.TransactionClient,
    role: UserRole,
    notificationType: string,
    title: string,
    content: string,
    referenceType: string,
    referenceId: string,
  ) {
    const users = await tx.user.findMany({
      where: {
        role: { name: role, status: 'ACTIVE', deletedAt: null },
        status: 'ACTIVE',
        deletedAt: null,
      },
      select: { id: true },
    });
    if (users.length)
      await tx.notification.createMany({
        data: users.map(({ id }) => ({
          userId: id,
          notificationType,
          title,
          content,
          referenceType,
          referenceId,
        })),
      });
  }
}
