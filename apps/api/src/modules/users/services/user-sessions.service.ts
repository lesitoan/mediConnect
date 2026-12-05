import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../database/services/prisma.service';
import { SESSION_IDLE_TIMEOUT_MS } from '../../authentication/constants/token.constant';

@Injectable()
export class UserSessionsService {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tx: Prisma.TransactionClient,
    data: Prisma.AuthSessionUncheckedCreateInput,
  ) {
    return tx.authSession.create({ data });
  }

  findById(tx: Prisma.TransactionClient, id: string) {
    return tx.authSession.findUnique({ where: { id } });
  }

  async assertActive(
    id: string,
    userId: string,
    isPassive = false,
  ): Promise<void> {
    const now = new Date();
    const where = {
      id,
      userId,
      revokedAt: null,
      expiresAt: { gt: now },
      lastActiveAt: { gt: new Date(now.getTime() - SESSION_IDLE_TIMEOUT_MS) },
    };
    if (isPassive) {
      const session = await this.prisma.authSession.findFirst({
        where,
        select: { id: true },
      });
      if (!session)
        throw new UnauthorizedException('Invalid or expired session');
      return;
    }
    const active = await this.prisma.authSession.updateMany({
      where,
      data: { lastActiveAt: now },
    });
    if (active.count !== 1)
      throw new UnauthorizedException('Invalid or expired session');
  }

  rotate(
    tx: Prisma.TransactionClient,
    id: string,
    previousHash: string,
    nextHash: string,
  ) {
    return tx.authSession.updateMany({
      where: {
        id,
        refreshTokenHash: previousHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        lastActiveAt: { gt: new Date(Date.now() - SESSION_IDLE_TIMEOUT_MS) },
      },
      data: { refreshTokenHash: nextHash },
    });
  }

  revoke(
    tx: Prisma.TransactionClient,
    userId: string,
    reason: string,
    id?: string,
  ) {
    return tx.authSession.updateMany({
      where: { userId, ...(id ? { id } : {}), revokedAt: null },
      data: { revokedAt: new Date(), revocationReason: reason },
    });
  }

  async listActive(userId: string, currentId: string) {
    const sessions = await this.prisma.authSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        lastActiveAt: { gt: new Date(Date.now() - SESSION_IDLE_TIMEOUT_MS) },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        clientType: true,
        deviceName: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        lastActiveAt: true,
        expiresAt: true,
      },
    });
    return sessions.map((session) => ({
      ...session,
      isCurrent: session.id === currentId,
    }));
  }
}
