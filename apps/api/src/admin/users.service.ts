import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as argon2 from 'argon2';
import { userCreateSchema, userUpdateSchema, permissionsForRole, STAFF_ROLES, type UserRole } from '@news/shared';
import { User } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { CryptoService } from '../common/services/crypto.service';
import { AuditService } from '../common/services/audit.service';
import { AdminCommonService } from './admin-common.service';
import { RevalidateService } from './revalidate.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly context: TenantContextService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly common: AdminCommonService,
    private readonly revalidate: RevalidateService,
    @Inject('MAIL_SERVICE') private readonly mail: { send: (m: { to: string; subject: string; text: string; html?: string }) => Promise<unknown> },
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }
  private get userId(): string { return this.userId ?? ''; }

  private view(user: User) {
    return {
      id: user.id, name: user.name, email: user.email, role: user.role, isActive: user.isActive,
      isTrustedReporter: user.isTrustedReporter, twoFactorEnabled: user.twoFactorEnabled,
      avatarKey: user.avatarKey, lastLoginAt: user.lastLoginAt, createdAt: user.createdAt,
      permissions: permissionsForRole(user.role as UserRole),
    };
  }

  async list(role?: string) {
    const builder = this.users.createQueryBuilder('u').where('u.tenant_id = :tenantId', { tenantId: this.tenantId }).orderBy('u.created_at', 'DESC');
    if (role === 'staff') builder.andWhere("u.role != 'reader'");
    else if (role) builder.andWhere('u.role = :role', { role });
    const rows = await builder.take(500).getMany();
    const limits = await this.common.planLimits();
    return { items: rows.map((u) => this.view(u)), seats: { used: rows.filter((u) => u.role !== 'reader').length, limit: limits.staffSeats } };
  }

  async create(input: unknown) {
    const data = userCreateSchema.parse(input);
    if (data.role === 'super_admin') throw new ForbiddenException('Platform administrators cannot be created here');
    if (data.role === 'reader') throw new BadRequestException('Use reader registration to create reader accounts');
    if (!(STAFF_ROLES as readonly string[]).includes(data.role)) throw new BadRequestException('Invalid staff role');
    if (await this.users.findOne({ where: { email: data.email.toLowerCase() } })) throw new ConflictException('An account with this email already exists');
    await this.common.enforceStaffSeats();
    const temporary = data.password ?? ('Np-' + this.crypto.randomToken(9) + '!9');
    const user = await this.users.save(this.users.create({
      tenantId: this.tenantId, name: data.name, email: data.email.toLowerCase(),
      passwordHash: await argon2.hash(temporary, { type: argon2.argon2id }),
      role: data.role, isTrustedReporter: data.isTrustedReporter, preferences: {},
    }));
    await this.mail.send({ to: user.email, subject: 'Your newsroom account', text: 'Your account has been created. Sign in at your publication domain. Temporary password: ' + temporary + ' — change it after signing in.' });
    await this.audit.record('user.create', 'user', user.id, { role: user.role });
    return { ...this.view(user), temporaryPassword: data.password ? undefined : temporary };
  }

  async update(id: string, input: unknown) {
    const data = userUpdateSchema.parse(input);
    const user = await this.users.findOne({ where: { id, tenantId: this.tenantId } });
    if (!user) throw new NotFoundException('User not found');
    if (id === this.userId && data.isActive === false) throw new BadRequestException('You cannot deactivate your own account');
    if (id === this.userId && data.role && data.role !== user.role) throw new BadRequestException('You cannot change your own role');
    if (data.role === 'super_admin') throw new ForbiddenException('Invalid role');
    if (data.role && data.role !== 'reader' && !(STAFF_ROLES as readonly string[]).includes(data.role)) throw new BadRequestException('Invalid staff role');
    if (data.role && user.role === 'reader' && data.role !== 'reader') await this.common.enforceStaffSeats();
    if (data.name) user.name = data.name;
    if (data.role) user.role = data.role;
    if (data.isActive !== undefined) user.isActive = data.isActive;
    if (data.isTrustedReporter !== undefined) user.isTrustedReporter = data.isTrustedReporter;
    if (data.password) user.passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
    await this.users.save(user);
    await this.audit.record('user.update', 'user', user.id, { role: user.role, active: user.isActive });
    await this.revalidate.tags(['author:' + user.id]);
    return this.view(user);
  }

  async remove(id: string) {
    if (id === this.userId) throw new BadRequestException('You cannot remove your own account');
    const user = await this.users.findOne({ where: { id, tenantId: this.tenantId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.role === 'tenant_admin') {
      const admins = await this.users.count({ where: { tenantId: this.tenantId, role: 'tenant_admin', isActive: true } });
      if (admins <= 1) throw new BadRequestException('Keep at least one active publication administrator');
    }
    await this.users.remove(user);
    await this.audit.record('user.delete', 'user', id, { role: user.role });
    return { ok: true };
  }

  async resetTwoFactor(id: string) {
    const user = await this.users.findOne({ where: { id, tenantId: this.tenantId } });
    if (!user) throw new NotFoundException('User not found');
    await this.users.update(id, { twoFactorEnabled: false, twoFactorSecret: null });
    await this.audit.record('user.2fa.reset', 'user', id, {});
    return { ok: true };
  }

  async resendInvite(id: string) {
    const user = await this.users.findOne({ where: { id, tenantId: this.tenantId } });
    if (!user) throw new NotFoundException('User not found');
    const temporary = 'Np-' + this.crypto.randomToken(9) + '!9';
    await this.users.update(id, { passwordHash: await argon2.hash(temporary, { type: argon2.argon2id }), failedAttempts: 0, lockedUntil: null });
    await this.mail.send({ to: user.email, subject: 'Your newsroom account', text: 'A new temporary password was issued: ' + temporary });
    return { ok: true };
  }
}
