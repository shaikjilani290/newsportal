import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AppConfigService } from '../../config/app-config.service';

@Injectable()
export class CryptoService {
  private readonly key: Buffer;

  constructor(private readonly config: AppConfigService) {
    this.key = createHash('sha256').update(config.value.ENCRYPTION_KEY).digest();
  }

  encrypt(value: unknown): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return 'v1.' + iv.toString('base64url') + '.' + tag.toString('base64url') + '.' + encrypted.toString('base64url');
  }

  decrypt<T = unknown>(payload: string): T {
    const [version, ivPart, tagPart, dataPart] = payload.split('.');
    if (version !== 'v1' || !ivPart || !tagPart || !dataPart) throw new Error('Invalid encrypted payload');
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(ivPart, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
    const plaintext = Buffer.concat([decipher.update(Buffer.from(dataPart, 'base64url')), decipher.final()]);
    return JSON.parse(plaintext.toString('utf8')) as T;
  }

  sha256(value: string | Buffer): string {
    return createHash('sha256').update(value).digest('hex');
  }

  hmac(value: string, secret?: string): string {
    return createHmac('sha256', secret ?? this.config.value.CSRF_SECRET).update(value).digest('base64url');
  }

  safeEqual(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
  }

  randomToken(bytes = 24): string {
    return randomBytes(bytes).toString('base64url');
  }

  signPayload(payload: Record<string, unknown>, secret: string): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    return body + '.' + this.hmac(body, secret);
  }

  verifyPayload<T>(token: string, secret: string): T | null {
    const [body, signature] = token.split('.');
    if (!body || !signature || !this.safeEqual(this.hmac(body, secret), signature)) return null;
    try {
      return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
    } catch {
      return null;
    }
  }
}
