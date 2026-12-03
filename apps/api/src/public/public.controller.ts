import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { commentSchema, newsletterSchema, tipSchema } from '@news/shared';
import { Public } from '../common/decorators/public.decorator';
import { TenantOptional } from '../common/decorators/platform.decorator';
import { PublicService } from './public.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tip } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';

function parse<T>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T; error?: { issues: Array<{ message: string }> } } }, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success || !parsed.data) throw new BadRequestException((parsed.error?.issues ?? []).map((i) => i.message));
  return parsed.data;
}

@Controller('public')
@Public()
export class PublicController {
  constructor(
    private readonly service: PublicService,
    private readonly context: TenantContextService,
    @InjectRepository(Tip) private readonly tips: Repository<Tip>,
  ) {}

  @Get('tenant/resolve')
  @TenantOptional()
  resolve(@Query('host') host?: string, @Req() req?: Request) {
    const value = host || String(req?.headers['x-forwarded-host'] ?? req?.headers.host ?? '');
    return this.service.resolveHostInfo(value);
  }

  @Get('config')
  config() { return this.service.publicConfig(); }

  @Get('home')
  home() { return this.service.home(); }

  @Get('categories')
  categories() { return this.service.categoriesList(); }

  @Get('districts')
  districts(@Query('state') state?: string) { return this.service.districtsList(state); }

  @Get('articles')
  articles(@Query() query: Record<string, string | undefined>) {
    return this.service.articleSummaries({
      categorySlug: query.category,
      districtSlug: query.district,
      tagSlug: query.tag,
      authorId: query.author,
      q: query.q,
      page: query.page ? Number(query.page) : 1,
      pageSize: query.pageSize ? Number(query.pageSize) : 12,
      sort: query.sort === 'popular' ? 'popular' : 'latest',
      breaking: query.breaking === '1',
    });
  }

  @Get('search')
  search(@Query('q') q = '', @Query('page') page = '1', @Query('pageSize') pageSize = '12') {
    return this.service.searchArticles(q, Number(page) || 1, Number(pageSize) || 12);
  }

  @Get('ads')
  ads(@Query('slot') slot?: string) { return this.service.adsFor(slot); }

  @Get('pages/:slug')
  page(@Param('slug') slug: string) { return this.service.page(slug); }

  @Get('domains')
  domains() { return this.service.domainsList(); }

  @Get('articles/:id')
  article(@Param('id') id: string) { return this.service.articleDetail(id); }

  @Post('articles/:id/view')
  async view(@Param('id') id: string, @Req() req: Request, @Ip() ip: string) {
    await this.service.recordView(id, ip, req.headers['user-agent']);
    return { ok: true };
  }

  @Post('comments')
  async comment(@Body() body: unknown, @Req() req: Request, @Ip() ip: string) {
    const input = parse(commentSchema, body);
    if (input.honeypot) return { message: 'Thank you.' };
    const user = this.context.currentUser();
    return this.service.submitComment(input, user.id, ip);
  }

  @Post('newsletter')
  async newsletter(@Body() body: unknown) {
    const input = parse(newsletterSchema, body);
    return this.service.newsletterSignup(input.email.toLowerCase(), input.name);
  }

  @Post('tips')
  async tip(@Body() body: unknown, @Req() req: Request, @Ip() ip: string) {
    const input = parse(tipSchema, body);
    if (input.honeypot) return { message: 'Thank you. Our newsroom will review this lead.' };
    const tenant = this.context.getTenant();
    await this.tips.save(this.tips.create({
      tenantId: tenant.id, name: input.name, phone: input.phone, message: input.message,
      mediaId: input.mediaId ?? null, ip: ip ?? null, status: 'pending',
    }));
    return { message: 'Thank you. Our newsroom will review this lead.' };
  }
}