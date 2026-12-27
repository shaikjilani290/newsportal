import { BadRequestException, Body, Controller, Get, Patch, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { loginSchema, otpRequestSchema, otpVerifySchema, registerReaderSchema, safeRedirectPath } from '@news/shared';
import { AuthService } from './auth.service';
import { AppConfigService } from '../config/app-config.service';
import { CryptoService } from '../common/services/crypto.service';
import { TenantContextService } from '../common/context/tenant-context';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '@news/shared';

function parse<T>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T; error?: { issues: Array<{ message: string }> } } }, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success || !parsed.data) throw new BadRequestException((parsed.error?.issues ?? []).map((i) => i.message));
  return parsed.data;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly crypto: CryptoService,
    private readonly context: TenantContextService,
  ) {}

  private csrfToken(): { token: string; expiresAt: number } {
    const tenantId = this.context.get()?.tenantId ?? 'platform';
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return { token: this.crypto.signPayload({ tenantId, exp, nonce: this.crypto.randomToken(8) }, 'csrf:' + tenantId), expiresAt: exp };
  }

  private setCookies(res: Response, tokens: { accessToken: string; refreshToken: string }): string {
    const secure = this.config.value.COOKIE_SECURE;
    const domain = this.config.value.COOKIE_DOMAIN || undefined;
    const sameSite = 'lax' as const;
    res.cookie('tn_at', tokens.accessToken, { httpOnly: true, secure, sameSite, domain, path: '/', maxAge: 15 * 60 * 1000 });
    res.cookie('tn_rt', tokens.refreshToken, { httpOnly: true, secure, sameSite, domain, path: '/api/auth', maxAge: 30 * 24 * 3600 * 1000 });
    const csrf = this.csrfToken();
    res.cookie('tn_csrf', csrf.token, { httpOnly: false, secure, sameSite, domain, path: '/', maxAge: 3600 * 1000 });
    return csrf.token;
  }

  private clearCookies(res: Response): void {
    const domain = this.config.value.COOKIE_DOMAIN || undefined;
    for (const name of ['tn_at', 'tn_rt', 'tn_csrf']) res.clearCookie(name, { domain, path: name === 'tn_rt' ? '/api/auth' : '/' });
  }

  @Public()
  @Get('csrf')
  csrf(@Res({ passthrough: true }) res: Response) {
    const csrf = this.csrfToken();
    res.cookie('tn_csrf', csrf.token, {
      httpOnly: false,
      secure: this.config.value.COOKIE_SECURE,
      sameSite: 'lax',
      domain: this.config.value.COOKIE_DOMAIN || undefined,
      path: '/',
      maxAge: 3600 * 1000,
    });
    return { csrfToken: csrf.token };
  }

  @Public()
  @Post('login')
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const input = parse(loginSchema, body);
    const tokens = await this.auth.login(input.email, input.password, input.totp, req.ip, req.headers['user-agent']);
    const csrfToken = this.setCookies(res, tokens);
    return { user: tokens.user, csrfToken };
  }

  @Public()
  @Post('impersonate')
  async impersonate(@Body() body: { token?: string }, @Res({ passthrough: true }) res: Response) {
    if (!body.token) throw new BadRequestException('Impersonation token required');
    const tokens = await this.auth.impersonate(body.token);
    return { user: tokens.user, csrfToken: this.setCookies(res, tokens) };
  }

  @Public()
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = (req.cookies?.['tn_rt'] as string | undefined) ?? (req.body?.refreshToken as string | undefined);
    if (!token) throw new UnauthorizedException('No refresh session');
    const tokens = await this.auth.refresh(token, req.ip, req.headers['user-agent']);
    const csrfToken = this.setCookies(res, tokens);
    return { user: tokens.user, csrfToken };
  }

  @Public()
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.['tn_rt'] as string | undefined);
    this.clearCookies(res);
    return { ok: true };
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser | null) {
    if (!user) throw new UnauthorizedException('Authentication required');
    return { user: await this.auth.me(user.id) };
  }

  @Patch('preferences')
  async preferences(@CurrentUser() user: AuthUser | null, @Body() body: unknown) {
    if (!user) throw new UnauthorizedException('Authentication required');
    return { user: await this.auth.updatePreferences(user.id, body) };
  }

  @Public()
  @Post('reader/register')
  async registerReader(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parse(registerReaderSchema, body);
    const tokens = await this.auth.registerReader(input.name, input.email, input.password);
    return { user: tokens.user, csrfToken: this.setCookies(res, tokens) };
  }

  @Public()
  @Post('otp/request')
  async requestOtp(@Body() body: unknown) {
    const input = parse(otpRequestSchema, body);
    return this.auth.requestOtp(input.email);
  }

  @Public()
  @Post('otp/verify')
  async verifyOtp(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parse(otpVerifySchema, body);
    const tokens = await this.auth.verifyOtp(input.email, input.code);
    return { user: tokens.user, csrfToken: this.setCookies(res, tokens) };
  }

  @Public()
@Get('google/status')
googleStatus(@Req() req: Request) {
return this.auth.googleStatus(this.requestOrigin(req));
}

@Public()
@Get('google/start')
googleStart(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
const origin = this.requestOrigin(req);
const returnTo = safeRedirectPath(typeof req.query.return_to === 'string' ? req.query.return_to : '/account', '/account');
const { url, state } = this.auth.googleAuthorizeUrl(origin + '/api/auth/google/callback', returnTo);
res.cookie('tn_oauth_state', state, { httpOnly: true, secure: this.config.value.COOKIE_SECURE, sameSite: 'lax', domain: this.config.value.COOKIE_DOMAIN || undefined, path: '/api/auth', maxAge: 10 * 60 * 1000 });
return { url };
}

@Public()
@Get('google/callback')
async googleCallback(@Req() req: Request, @Res() res: Response) {
const cookieState = (req.cookies?.['tn_oauth_state'] as string | undefined) ?? '';
const state = typeof req.query.state === 'string' ? req.query.state : '';
const code = typeof req.query.code === 'string' ? req.query.code : '';
const origin = this.requestOrigin(req);
if (typeof req.query.error === 'string') return res.redirect(303, origin + '/login?google=cancelled');
if (!state || !cookieState || state !== cookieState || !code) return res.redirect(303, origin + '/login?google=invalid');
try {
const result = await this.auth.googleCallback(state, code, req.ip, req.headers['user-agent']);
this.setCookies(res, result.tokens);
const target = safeRedirectPath(result.returnTo, '/account');
return res.redirect(303, origin + target + (target.includes('?') ? '&' : '?') + 'google=ok');
} catch {
return res.redirect(303, origin + '/login?google=failed');
}
}

private requestOrigin(req: Request): string {
const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'].split(',')[0].trim() : '';
const forwardedProto = typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'].split(',')[0].trim() : '';
const host = forwardedHost || req.headers.host || 'localhost';
const isLocal = host.startsWith('127.0.0.1') || host.startsWith('localhost');
const proto = forwardedProto || req.protocol || (isLocal ? 'http' : 'https');
if (!/^[a-z0-9.:-]+$/i.test(host)) throw new BadRequestException('Invalid host');
return proto + '://' + host;
}

@Post('2fa/setup')
setup2fa(@CurrentUser() user: AuthUser) {
return this.auth.setupTwoFactor(user.id);
}

@Post('2fa/enable')
enable2fa(@CurrentUser() user: AuthUser, @Body() body: { code?: string }) {
if (!body.code) throw new BadRequestException('Authenticator code required');
return this.auth.enableTwoFactor(user.id, body.code);
}

@Post('2fa/disable')
disable2fa(@CurrentUser() user: AuthUser, @Body() body: { password?: string }) {
if (!body.password) throw new BadRequestException('Password required');
return this.auth.disableTwoFactor(user.id, body.password);
}
}