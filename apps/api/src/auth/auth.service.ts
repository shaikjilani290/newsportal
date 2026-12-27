import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import { randomInt, createHash } from 'node:crypto';
import { passwordSchema, permissionsForRole, safeRedirectPath, userPreferencesSchema, type AuthUser, type UserRole } from '@news/shared';
import { AppConfigService } from '../config/app-config.service';
import { TenantContextService } from '../common/context/tenant-context';
import { AuditService } from '../common/services/audit.service';
import { CryptoService } from '../common/services/crypto.service';
import { User, RefreshToken, OtpCode, Tenant, TenantDomain, ImpersonationToken } from '../database/entities';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
    @InjectRepository(OtpCode) private readonly otpCodes: Repository<OtpCode>,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(TenantDomain) private readonly domains: Repository<TenantDomain>,
    @InjectRepository(ImpersonationToken) private readonly impersonations: Repository<ImpersonationToken>,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    private readonly context: TenantContextService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    @Inject('MAIL_SERVICE') private readonly mail: { send: (m: { to: string; subject: string; text: string; html?: string }) => Promise<unknown> },
  ) {}

  private publicUser(user: User): AuthUser {
    const preferences = (user.preferences ?? {}) as Record<string, unknown>;
    return {
      id: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
      avatarUrl: user.avatarKey,
      permissions: permissionsForRole(user.role as UserRole),
      twoFactorEnabled: user.twoFactorEnabled,
      language: this.interfaceLanguage(user, preferences),
      preferences,
    };
  }

  /**
   * Super Admin always gets English. Staff default to English. Readers default
   * to Telugu. All choices are stored per user and survive logout/login.
   */
  private interfaceLanguage(user: User, preferences: Record<string, unknown>): string {
    if (user.role === 'super_admin') return 'en';
    if (user.role === 'reader') return preferences.readerLanguage === 'en' ? 'en' : 'te';
    return preferences.dashboardLanguage === 'te' ? 'te' : 'en';
  }

  async updatePreferences(userId: string, input: unknown): Promise<AuthUser> {
    const data = userPreferencesSchema.parse(input);
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Account not found');
    const preferences = { ...((user.preferences ?? {}) as Record<string, unknown>) };
    if (user.role === 'super_admin') {
      preferences.dashboardLanguage = 'en';
    } else if (user.role === 'reader') {
      if (data.readerLanguage) preferences.readerLanguage = data.readerLanguage;
    } else if (data.dashboardLanguage) {
      preferences.dashboardLanguage = data.dashboardLanguage;
    }
    if (data.theme) preferences.theme = data.theme;
    user.preferences = preferences;
    await this.users.save(user);
    await this.audit.record('auth.preferences.update', 'user', user.id, { keys: Object.keys(data) });
    return this.publicUser(user);
  }

  private async issue(user: User, ip?: string, userAgent?: string): Promise<TokenPair> {
    if (!user.isActive) throw new ForbiddenException('This account is disabled');
    const payload = {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
      name: user.name,
      scope: 'access' as const,
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.value.JWT_ACCESS_SECRET,
      expiresIn: this.config.value.JWT_ACCESS_TTL,
    });
    const refreshToken = await this.jwt.signAsync(
      { ...payload, scope: 'refresh' as const, nonce: this.crypto.randomToken(12) },
      { secret: this.config.value.JWT_REFRESH_SECRET, expiresIn: this.config.value.JWT_REFRESH_TTL },
    );
    const decoded = this.jwt.decode(refreshToken) as { exp: number };
    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId: user.id,
        tokenHash: this.crypto.sha256(refreshToken),
        expiresAt: new Date(decoded.exp * 1000),
        userAgent: userAgent?.slice(0, 300) ?? null,
        ip: ip ?? null,
      }),
    );
    return { accessToken, refreshToken, user: this.publicUser(user) };
  }

  async login(email: string, password: string, totp?: string, ip?: string, userAgent?: string): Promise<TokenPair> {
    const ctx = this.context.getOrThrow();
    const user = await this.users.findOne({ where: { email: email.toLowerCase() } });
    if (!user) throw new UnauthorizedException('Invalid email or password');
    if (user.lockedUntil && user.lockedUntil > new Date()) throw new UnauthorizedException('Account temporarily locked');
    if (ctx.isPlatform) {
      if (user.role !== 'super_admin') throw new UnauthorizedException('Use your publication domain to sign in');
    } else {
      if (user.role === 'super_admin') throw new UnauthorizedException('Platform administrators must sign in on the platform domain');
      if (user.tenantId !== ctx.tenantId) throw new UnauthorizedException('Invalid email or password');
    }
    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      const failedAttempts = user.failedAttempts + 1;
      await this.users.update(user.id, {
        failedAttempts,
        lockedUntil: failedAttempts >= 8 ? new Date(Date.now() + 15 * 60 * 1000) : null,
      });
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.twoFactorEnabled) {
      if (!totp) throw new UnauthorizedException('Two-factor code required');
      const secret = user.twoFactorSecret ? this.crypto.decrypt<string>(user.twoFactorSecret) : '';
      if (!secret || !authenticator.verify({ token: totp, secret })) throw new UnauthorizedException('Invalid two-factor code');
    }
    await this.users.update(user.id, { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() });
    await this.audit.record('auth.login', 'user', user.id, { role: user.role }, ip);
    return this.issue(user, ip, userAgent);
  }

  async refresh(refreshToken: string, ip?: string, userAgent?: string): Promise<TokenPair> {
    let payload: { sub: string; tenantId: string | null; scope: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, { secret: this.config.value.JWT_REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException('Session expired');
    }
    if (payload.scope !== 'refresh') throw new UnauthorizedException('Invalid refresh token');
    const record = await this.refreshTokens.findOne({
      where: { tokenHash: this.crypto.sha256(refreshToken), revokedAt: null as never, expiresAt: MoreThan(new Date()) },
    });
    if (!record) throw new UnauthorizedException('Session has been revoked');
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException('Account not found');
    const ctx = this.context.getOrThrow();
    if (user.role === 'super_admin' ? !ctx.isPlatform : user.tenantId !== ctx.tenantId) {
      throw new UnauthorizedException('Session does not match this domain');
    }
    await this.refreshTokens.update(record.id, { revokedAt: new Date() });
    return this.issue(user, ip, userAgent);
  }

  async logout(refreshToken?: string): Promise<void> {
    if (refreshToken) await this.refreshTokens.update({ tokenHash: this.crypto.sha256(refreshToken) }, { revokedAt: new Date() });
  }

  async me(userId: string): Promise<AuthUser> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Account not found');
    return this.publicUser(user);
  }

  async registerReader(name: string, email: string, password: string): Promise<TokenPair> {
    const ctx = this.context.getOrThrow();
    if (ctx.isPlatform || !ctx.tenantId) throw new ForbiddenException('Reader registration is available on a publication site');
    const existing = await this.users.findOne({ where: { email: email.toLowerCase() } });
    if (existing) throw new ConflictException('An account with this email already exists');
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    const user = await this.users.save(
      this.users.create({
        tenantId: ctx.tenantId,
        name,
        email: email.toLowerCase(),
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        role: 'reader',
        preferences: {},
      }),
    );
    return this.issue(user);
  }

  async requestOtp(email: string): Promise<{ message: string }> {
    const ctx = this.context.getOrThrow();
    if (ctx.isPlatform) throw new ForbiddenException('Reader OTP is available on a publication site');
    const code = String(randomInt(100000, 999999));
    await this.otpCodes.save(
      this.otpCodes.create({
        email: email.toLowerCase(),
        codeHash: this.crypto.sha256(code + ':' + email.toLowerCase()),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      }),
    );
    await this.mail.send({
      to: email,
      subject: 'Your sign-in code',
      text: 'Your one-time sign-in code is ' + code + '. It expires in 10 minutes.',
    });
    return { message: 'If the address is valid, a sign-in code has been sent.' };
  }

  async verifyOtp(email: string, code: string): Promise<TokenPair> {
    const ctx = this.context.getOrThrow();
    if (ctx.isPlatform || !ctx.tenantId) throw new ForbiddenException('Reader OTP is available on a publication site');
    const normalized = email.toLowerCase();
    const record = await this.otpCodes.findOne({
      where: { email: normalized, consumedAt: null as never, expiresAt: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
    });
    if (!record || record.attempts >= 5) throw new UnauthorizedException('Code expired or invalid');
    if (record.codeHash !== this.crypto.sha256(code + ':' + normalized)) {
      await this.otpCodes.update(record.id, { attempts: record.attempts + 1 });
      throw new UnauthorizedException('Code expired or invalid');
    }
    await this.otpCodes.update(record.id, { consumedAt: new Date() });
    let user = await this.users.findOne({ where: { email: normalized } });
    if (user) {
      if (user.tenantId !== ctx.tenantId || user.role !== 'reader') throw new UnauthorizedException('Code cannot be used for this account');
      if (!user.isActive) throw new ForbiddenException('Account is disabled');
    } else {
      user = await this.users.save(
        this.users.create({
          tenantId: ctx.tenantId,
          name: normalized.split('@')[0].slice(0, 80),
          email: normalized,
          passwordHash: await argon2.hash(this.crypto.randomToken(24)),
          role: 'reader',
          preferences: {},
        }),
      );
    }
    await this.users.update(user.id, { lastLoginAt: new Date() });
    return this.issue(user);
  }

  async setupTwoFactor(userId: string): Promise<{ secret: string; otpauthUrl: string }> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Account not found');
    const secret = authenticator.generateSecret();
    await this.users.update(user.id, { twoFactorSecret: this.crypto.encrypt(secret), twoFactorEnabled: false });
    return { secret, otpauthUrl: authenticator.keyuri(user.email, this.config.value.STAFF_2FA_ISSUER, secret) };
  }

  async enableTwoFactor(userId: string, code: string): Promise<{ enabled: boolean }> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user?.twoFactorSecret) throw new BadRequestException('Start two-factor setup first');
    const secret = this.crypto.decrypt<string>(user.twoFactorSecret);
    if (!authenticator.verify({ token: code, secret })) throw new BadRequestException('Invalid authenticator code');
    await this.users.update(user.id, { twoFactorEnabled: true });
    return { enabled: true };
  }

  async disableTwoFactor(userId: string, password: string): Promise<{ enabled: boolean }> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user || !(await argon2.verify(user.passwordHash, password))) throw new UnauthorizedException('Password is incorrect');
    await this.users.update(user.id, { twoFactorEnabled: false, twoFactorSecret: null });
    return { enabled: false };
  }

async googleStatus(origin?: string): Promise<{ enabled: boolean; redirectUri: string }> {
    return {
enabled: this.googleConfigured(),
redirectUri: origin ? origin + '/api/auth/google/callback' : this.config.value.GOOGLE_REDIRECT_URI,
    };
  }

  private googleConfigured(): boolean {
  return Boolean(this.config.value.GOOGLE_CLIENT_ID && this.config.value.GOOGLE_CLIENT_SECRET);
}

/**
 * Builds the consent URL. `state` carries the tenant slug and a timestamp,
 * authenticated with the CSRF secret so the callback cannot be replayed.
 */
googleAuthorizeUrl(redirectUri: string, returnTo = '/account'): { url: string; state: string } {
  if (!this.googleConfigured()) throw new BadRequestException('Google sign-in is not configured');
  const ctx = this.context.getOrThrow();
  if (ctx.isPlatform || !ctx.tenantId) throw new ForbiddenException('Google sign-in is available on a publication site');
  const payload = { tenantId: ctx.tenantId, exp: Math.floor(Date.now() / 1000) + 600, returnTo: safeRedirectPath(returnTo, '/account'), redirectUri };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const state = encoded + '.' + this.crypto.hmac(encoded, 'oauth:' + this.config.value.CSRF_SECRET);
  const params = new URLSearchParams({
    client_id: this.config.value.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });
  return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString(), state };
}

private decodeState(state: string): { tenantId: string; returnTo: string; redirectUri: string } {
  const [encoded, signature] = state.split('.');
  if (!encoded || !signature) throw new BadRequestException('Invalid sign-in state');
  if (this.crypto.hmac(encoded, 'oauth:' + this.config.value.CSRF_SECRET) !== signature) throw new BadRequestException('Invalid sign-in state');
  let payload: { tenantId: string; exp: number; returnTo: string; redirectUri: string };
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new BadRequestException('Invalid sign-in state');
  }
  if (!payload.exp || payload.exp * 1000 < Date.now()) throw new BadRequestException('Sign-in link expired, try again');
  if (!payload.redirectUri || !payload.redirectUri.startsWith('http')) throw new BadRequestException('Invalid sign-in redirect');
  return payload;
}

async googleCallback(state: string, code: string, ip?: string, userAgent?: string): Promise<{ tokens: TokenPair; returnTo: string }> {
  if (!this.googleConfigured()) throw new BadRequestException('Google sign-in is not configured');
  const decoded = this.decodeState(state);
  const ctx = this.context.getOrThrow();
  if (!ctx.isPlatform && ctx.tenantId !== decoded.tenantId) throw new BadRequestException('Sign-in state does not match this site');
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: this.config.value.GOOGLE_CLIENT_ID,
      client_secret: this.config.value.GOOGLE_CLIENT_SECRET,
      redirect_uri: decoded.redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
  });
  if (!tokenResponse.ok) throw new UnauthorizedException('Google rejected the sign-in');
  const tokenJson = (await tokenResponse.json()) as { access_token?: string; id_token?: string };
  if (!tokenJson.access_token && !tokenJson.id_token) throw new UnauthorizedException('Google returned no credentials');
  const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { authorization: 'Bearer ' + (tokenJson.access_token ?? tokenJson.id_token) },
  });
  if (!profileResponse.ok) throw new UnauthorizedException('Could not read the Google profile');
  const profile = (await profileResponse.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
  if (!profile.email || profile.email_verified === false) throw new UnauthorizedException('Google account email is not verified');
  const email = profile.email.toLowerCase();
  let user = await this.users.findOne({ where: { email } });
  if (user) {
    if (user.role === 'super_admin') throw new UnauthorizedException('Platform administrators must sign in on the platform domain');
    if (user.tenantId !== decoded.tenantId) throw new UnauthorizedException('This email belongs to another publication');
    if (!user.isActive) throw new ForbiddenException('This account is disabled');
  } else {
    user = await this.users.save(
      this.users.create({
        tenantId: decoded.tenantId,
        name: (profile.name ?? email.split('@')[0]).slice(0, 100),
        email,
        passwordHash: await argon2.hash(this.crypto.randomToken(32)),
        role: 'reader',
        preferences: { sso: 'google', googleSub: profile.sub ?? null },
      }),
    );
  }
  await this.users.update(user.id, { lastLoginAt: new Date() });
  await this.audit.record('auth.login.google', 'user', user.id, { role: user.role }, ip);
  return { tokens: await this.issue(user, ip, userAgent), returnTo: safeRedirectPath(decoded.returnTo, '/account') };
}

async impersonate(token: string): Promise<TokenPair> {
    let payload: { sub: string; scope: string; tenantId: string; actorId: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.config.value.JWT_ACCESS_SECRET });
    } catch {
      throw new UnauthorizedException('Impersonation link expired');
    }
    if (payload.scope !== 'impersonate') throw new UnauthorizedException('Invalid impersonation token');
    const ctx = this.context.getOrThrow();
    if (!ctx.tenantId || ctx.tenantId !== payload.tenantId) throw new UnauthorizedException('Open this link on the publication domain');
    const record = await this.impersonations.findOne({
      where: { tokenHash: this.crypto.sha256(token), consumedAt: null as never, expiresAt: MoreThan(new Date()) },
    });
    if (!record) throw new UnauthorizedException('Impersonation link has already been used');
    await this.impersonations.update(record.id, { consumedAt: new Date() });
    const user = await this.users.findOne({ where: { id: payload.sub, tenantId: payload.tenantId } });
    if (!user || !user.isActive || user.role === 'super_admin') throw new UnauthorizedException('Account cannot be impersonated');
    await this.audit.record('platform.impersonate.consume', 'user', user.id, { actorId: payload.actorId });
    return this.issue(user);
  }

  hashEmail(email: string): string {
    return createHash('sha256').update(email.toLowerCase()).digest('hex');
  }
}