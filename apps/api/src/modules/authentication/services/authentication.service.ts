import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcrypt';
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { isIP } from 'node:net';
import {
  AuthSessionClientType,
  RoleStatusEnum,
  UserStatus,
} from '../../../generated/prisma/enums';
import { UsersService } from '../../users/services/users.service';
import { UserSessionsService } from '../../users/services/user-sessions.service';
import { OtpService } from './otp.service';
import { OtpStoreService } from './otp-store.service';
import { OtpChallengeDto } from '../dto/responses/otp-challenge.dto';
import { LoginDto } from '../dto/requests/login.dto';
import { LoginResponseDto } from '../dto/responses/login-response.dto';
import { RegisterDto } from '../dto/requests/register.dto';
import { SESSION_ID_PATTERN } from '../constants/token.constant';
import { SESSION_IDLE_TIMEOUT_MS } from '../constants/token.constant';
import type { IJwtPayload } from '../../../common/interfaces/jwt-payload.interface';

export interface AuthenticationTokens extends LoginResponseDto {
  refreshToken: string;
  clientType: AuthSessionClientType;
}

export interface SessionMetadata {
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AuthenticationService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly otpService: OtpService,
    private readonly sessions: UserSessionsService,
    @Optional() private readonly otpStore?: OtpStoreService,
  ) {}

  async login(
    input: LoginDto,
    metadata: SessionMetadata = {},
  ): Promise<AuthenticationTokens> {
    if (this.otpStore) {
      const ip = metadata.ip?.trim() || 'unknown';
      const identifier = (input.email ?? input.phone ?? '')
        .trim()
        .toLowerCase();
      if (!(await this.otpStore.throttle(ip, 'LOGIN_IP'))) {
        throw new HttpException(
          'Too many requests. Try again later',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (
        identifier &&
        !(await this.otpStore.throttle(`${ip}:${identifier}`, 'LOGIN_ACCOUNT'))
      ) {
        throw new HttpException(
          'Too many requests. Try again later',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    const user = await this.usersService.findForAuthentication(input);
    if (!user?.passwordHash || user.deletedAt !== null || !user.role) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const isPasswordValid = await compare(input.password, user.passwordHash);
    if (!isPasswordValid)
      throw new UnauthorizedException('Invalid credentials');
    if (
      user.status === UserStatus.PENDING_VERIFICATION &&
      user.role.status === RoleStatusEnum.ACTIVE &&
      user.role.deletedAt === null
    ) {
      throw new ForbiddenException({
        code: 'ACCOUNT_VERIFICATION_REQUIRED',
        message: 'Tài khoản chưa được xác thực.',
      });
    }
    if (!this.usersService.isAllowedToAuthenticate(user)) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.usersService.withLockedAccount(user.id, async (tx) => {
      const current = await tx.user.findUnique({
        where: { id: user.id },
        include: { role: true },
      });
      if (
        !current ||
        !this.usersService.isAllowedToAuthenticate(current) ||
        current.passwordHash !== user.passwordHash ||
        current.contactVersion !== user.contactVersion ||
        (input.email !== undefined
          ? current.email !== input.email
          : current.phone !== input.phone) ||
        (current.passwordChangedAt?.toISOString() ?? null) !==
          (user.passwordChangedAt?.toISOString() ?? null)
      ) {
        throw new UnauthorizedException('Invalid credentials');
      }
      const id = randomUUID();
      const expiresAt = new Date(
        Date.now() +
          this.configService.getOrThrow<number>('jwt.refreshExpiresInSeconds') *
            1000,
      );
      const tokens = await this.issueTokens(
        current,
        id,
        expiresAt,
        input.clientType,
      );
      await this.sessions.create(tx, {
        id,
        userId: current.id,
        refreshTokenHash: this.tokenHash(tokens.refreshToken),
        clientType: input.clientType,
        deviceName: input.deviceName,
        userAgent: metadata.userAgent?.slice(0, 4096),
        ipAddress: metadata.ip && isIP(metadata.ip) ? metadata.ip : null,
        expiresAt,
      });
      await this.usersService.recordAccountEvent(
        tx,
        current.id,
        'ACCOUNT_LOGIN',
        { sessionId: id },
      );
      return tokens;
    });
  }

  private tokenHash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async issueTokens(
    user: { id: string; passwordChangedAt: Date | null },
    sessionId: string,
    expiresAt: Date,
    clientType: AuthSessionClientType,
  ): Promise<AuthenticationTokens> {
    const refreshExpiresIn = Math.floor(
      (expiresAt.getTime() - Date.now()) / 1000,
    );
    const expiresIn = Math.min(
      this.configService.getOrThrow<number>('jwt.expiresInSeconds'),
      refreshExpiresIn,
    );
    if (expiresIn < 1)
      throw new UnauthorizedException('Invalid or expired session');
    const claims: Pick<IJwtPayload, 'sub' | 'sid' | 'cv'> = {
      sub: user.id,
      sid: sessionId,
      cv: user.passwordChangedAt?.toISOString() ?? null,
    };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...claims, tokenUse: 'ACCESS', jti: randomUUID() },
        { expiresIn },
      ),
      this.jwtService.signAsync(
        {
          ...claims,
          tokenUse: 'REFRESH',
          jti: randomBytes(32).toString('hex'),
        },
        {
          audience: this.configService.getOrThrow<string>(
            'jwt.refreshAudience',
          ),
          expiresIn: refreshExpiresIn,
        },
      ),
    ]);
    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn,
      refreshExpiresIn,
      sessionId,
      clientType,
    };
  }

  private async verifyRefreshToken(
    token: string,
  ): Promise<{ sub: string; sid: string; cv: unknown }> {
    try {
      const payload = await this.jwtService.verifyAsync<
        Record<string, unknown>
      >(token, {
        audience: this.configService.getOrThrow<string>('jwt.refreshAudience'),
      });
      if (
        payload.tokenUse !== 'REFRESH' ||
        typeof payload.sub !== 'string' ||
        !payload.sub ||
        typeof payload.sid !== 'string' ||
        !SESSION_ID_PATTERN.test(payload.sid) ||
        typeof payload.jti !== 'string' ||
        !/^[a-f0-9]{64}$/.test(payload.jti) ||
        !Number.isInteger(payload.iat) ||
        !Number.isInteger(payload.exp)
      ) {
        throw new Error('Invalid claims');
      }
      return { sub: payload.sub, sid: payload.sid, cv: payload.cv };
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async refresh(token: string): Promise<AuthenticationTokens> {
    const payload = await this.verifyRefreshToken(token);
    const actualHash = this.tokenHash(token);
    const result = await this.usersService.withLockedAccount(
      payload.sub,
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: payload.sub },
          include: { role: true },
        });
        const session = await this.sessions.findById(tx, payload.sid);
        if (
          !user ||
          !this.usersService.isAllowedToAuthenticate(user) ||
          (user.passwordChangedAt?.toISOString() ?? null) !== payload.cv ||
          !session ||
          session.userId !== user.id ||
          session.revokedAt ||
          session.expiresAt.getTime() <= Date.now() ||
          session.lastActiveAt.getTime() <= Date.now() - SESSION_IDLE_TIMEOUT_MS
        )
          return null;
        const stored = Buffer.from(session.refreshTokenHash, 'hex');
        const actual = Buffer.from(actualHash, 'hex');
        if (
          stored.length !== actual.length ||
          !timingSafeEqual(stored, actual)
        ) {
          // Return after the transaction commits so reuse revocation is not rolled back by a 401.
          await this.sessions.revoke(
            tx,
            user.id,
            'REFRESH_TOKEN_REUSE',
            session.id,
          );
          await this.usersService.recordAccountEvent(
            tx,
            user.id,
            'ACCOUNT_REVOKE_REUSED_SESSION',
            { sessionId: session.id },
            true,
          );
          return null;
        }
        const tokens = await this.issueTokens(
          user,
          session.id,
          session.expiresAt,
          session.clientType,
        );
        const updated = await this.sessions.rotate(
          tx,
          session.id,
          actualHash,
          this.tokenHash(tokens.refreshToken),
        );
        if (updated.count !== 1) return null;
        return tokens;
      },
    );
    if (!result)
      throw new UnauthorizedException('Invalid or expired refresh token');
    return result;
  }

  listSessions(userId: string, currentId: string) {
    return this.sessions.listActive(userId, currentId);
  }

  async logout(userId: string, id?: string): Promise<{ message: string }> {
    await this.usersService.withLockedAccount(userId, async (tx) => {
      const revoked = await this.sessions.revoke(
        tx,
        userId,
        id ? 'LOGOUT' : 'LOGOUT_ALL',
        id,
      );
      if (revoked.count)
        await this.usersService.recordAccountEvent(
          tx,
          userId,
          id ? 'ACCOUNT_LOGOUT' : 'ACCOUNT_LOGOUT_ALL',
          { revokedSessions: revoked.count, ...(id ? { sessionId: id } : {}) },
        );
    });
    return { message: id ? 'Signed out' : 'Signed out from all devices' };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    nextPassword: string,
  ): Promise<{ message: string }> {
    await this.usersService.withLockedAccount(userId, async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        include: { role: true },
      });
      if (!user || !this.usersService.isAllowedToAuthenticate(user))
        throw new UnauthorizedException('Account is unavailable');
      if (
        !user.passwordHash ||
        !(await compare(currentPassword, user.passwordHash))
      )
        throw new BadRequestException('Mật khẩu hiện tại không chính xác.');
      if (await compare(nextPassword, user.passwordHash)) {
        throw new BadRequestException(
          'Mật khẩu mới phải khác mật khẩu hiện tại. Vui lòng đặt mật khẩu khác.',
        );
      }
      const passwordHash = await hash(nextPassword, 12);
      await this.usersService.changePassword(
        tx,
        userId,
        passwordHash,
        new Date(),
      );
    });
    return { message: 'Password updated. Please sign in again' };
  }

  async revokeSession(
    userId: string,
    id: string,
  ): Promise<{ message: string }> {
    await this.usersService.withLockedAccount(userId, async (tx) => {
      const session = await this.sessions.findById(tx, id);
      if (!session || session.userId !== userId)
        throw new NotFoundException('Session not found');
      const revoked = await this.sessions.revoke(
        tx,
        userId,
        'USER_REVOKED',
        id,
      );
      if (revoked.count)
        await this.usersService.recordAccountEvent(
          tx,
          userId,
          'ACCOUNT_REVOKE_SESSION',
          { sessionId: id },
        );
    });
    return { message: 'Session revoked' };
  }

  async register(input: RegisterDto, ip = 'UNKNOWN'): Promise<OtpChallengeDto> {
    const existingByPhone = await this.usersService.findForAuthentication({
      phone: input.phone,
    });
    const existingByEmail = input.email
      ? await this.usersService.findForAuthentication({ email: input.email })
      : null;
    if (existingByPhone || existingByEmail) {
      if (
        existingByPhone?.status === UserStatus.PENDING_VERIFICATION &&
        existingByPhone.role?.name === 'PATIENT' &&
        existingByPhone.deletedAt === null &&
        (!existingByEmail || existingByEmail.id === existingByPhone.id)
      ) {
        return this.otpService.send(
          { phone: input.phone },
          'REGISTER',
          existingByPhone.id,
          ip,
        );
      }
      throw new ConflictException('Account already exists');
    }
    await this.otpService.assertCanSend({ phone: input.phone }, ip);
    const passwordHash = await hash(input.password, 12);
    const user = await this.usersService.createPatient({
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash,
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
    });
    return this.otpService.send(
      { phone: input.phone },
      'REGISTER',
      user.id,
      ip,
    );
  }
}
