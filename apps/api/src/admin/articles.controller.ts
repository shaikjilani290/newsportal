import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '@news/shared';
import { ArticlesService } from './articles.service';

@Controller('admin/articles')
export class ArticlesController {
  constructor(private readonly service: ArticlesService) {}

  @Get()
  @RequirePermissions('article.read')
  list(@Query() query: Record<string, string | undefined>) {
    return this.service.list({
      page: Number(query.page) || 1,
      pageSize: Number(query.pageSize) || 20,
      status: query.status,
      category: query.category,
      q: query.q,
      author: query.author,
    });
  }

  @Get('dashboard')
  @RequirePermissions('dashboard.view')
  dashboard() { return this.service.dashboard(); }

  @Get(':id')
  @RequirePermissions('article.read')
  get(@Param('id') id: string) { return this.service.get(id); }

  @Post()
  @RequirePermissions('article.create')
  create(@Body() body: unknown, @CurrentUser() _user: AuthUser) { return this.service.create(body as never); }

  @Patch(':id')
  @RequirePermissions('article.update')
  update(@Param('id') id: string, @Body() body: unknown) { return this.service.update(id, body as never); }

  @Post(':id/publish')
  @RequirePermissions('article.publish')
  publish(@Param('id') id: string) { return this.service.publish(id); }

  @Post(':id/unpublish')
  @RequirePermissions('article.publish')
  unpublish(@Param('id') id: string) { return this.service.unpublish(id); }

  @Delete(':id')
  @RequirePermissions('article.delete')
  remove(@Param('id') id: string) { return this.service.remove(id); }

  @Post('bulk')
  @RequirePermissions('article.update')
  bulk(@Body() body: { ids?: string[]; action?: 'publish' | 'archive' | 'delete' }) {
    return this.service.bulk(body.ids ?? [], body.action ?? 'archive');
  }

  @Post(':id/revisions/:revisionId/restore')
  @RequirePermissions('article.update')
  restore(@Param('id') id: string, @Param('revisionId') revisionId: string) {
    return this.service.restoreRevision(id, revisionId);
  }
}
