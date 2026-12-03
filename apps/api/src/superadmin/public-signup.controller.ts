import { BadRequestException, Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { Public } from '../common/decorators/public.decorator';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { ProvisioningService } from './provisioning.service';

const signupSchema = z.object({
  organization: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/).min(3).max(50),
  adminName: z.string().trim().min(2).max(100),
  adminEmail: z.string().trim().toLowerCase().email().max(190),
  password: z.string().min(10).max(128)
    .regex(/[A-Z]/, 'Password needs an uppercase letter')
    .regex(/[a-z]/, 'Password needs a lowercase letter')
    .regex(/[0-9]/, 'Password needs a number')
    .regex(/[^A-Za-z0-9]/, 'Password needs a symbol'),
  language: z.enum(['te', 'en']).optional().default('te'),
  theme: z.enum(['classic', 'modern', 'midnight']).optional().default('classic'),
  planCode: z.enum(['free']).optional(),
});

@Controller('public')
@Public()
export class PublicSignupController {
  constructor(private readonly provisioning: ProvisioningService) {}

  @Post('signup')
  @UseGuards(RateLimitGuard)
  async signup(@Body() body: unknown, @Req() req: Request) {
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    const input = parsed.data;
    const result = await this.provisioning.provision({
      slug: input.slug,
      name: input.organization,
      adminName: input.adminName,
      adminEmail: input.adminEmail,
      password: input.password,
      language: input.language,
      theme: input.theme,
      planCode: 'free',
    });
    return {
      tenant: { slug: result.tenant.slug, name: result.tenant.name },
      admin: { email: result.admin.email },
      plan: { code: result.plan.code },
      url: result.url,
      requestIp: req.ip,
    };
  }
}
