import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { ContentService } from './content.service';

@Controller('admin')
export class ContentController {
  constructor(private readonly service: ContentService) {}

  @Get('menus') @RequirePermissions('menu.manage') menus() { return this.service.menus(); }
  @Post('menus') @RequirePermissions('menu.manage') createMenu(@Body() body: unknown) { return this.service.saveMenu(null, body); }
  @Patch('menus/:id') @RequirePermissions('menu.manage') updateMenu(@Param('id') id: string, @Body() body: unknown) { return this.service.saveMenu(id, body); }
  @Delete('menus/:id') @RequirePermissions('menu.manage') deleteMenu(@Param('id') id: string) { return this.service.deleteMenu(id); }

  @Get('homepage') @RequirePermissions('homepage.manage') layout() { return this.service.layout(); }
  @Post('homepage') @RequirePermissions('homepage.manage') saveLayout(@Body() body: unknown) { return this.service.saveLayout(body); }

  @Get('pages') @RequirePermissions('page.manage') pages() { return this.service.pages(); }
  @Post('pages') @RequirePermissions('page.manage') createPage(@Body() body: unknown) { return this.service.savePage(null, body); }
  @Patch('pages/:id') @RequirePermissions('page.manage') updatePage(@Param('id') id: string, @Body() body: unknown) { return this.service.savePage(id, body); }
  @Delete('pages/:id') @RequirePermissions('page.manage') deletePage(@Param('id') id: string) { return this.service.deletePage(id); }

  @Get('ads') @RequirePermissions('ad.manage') ads() { return this.service.ads(); }
  @Post('ads') @RequirePermissions('ad.manage') createAd(@Body() body: unknown) { return this.service.saveAd(null, body); }
  @Patch('ads/:id') @RequirePermissions('ad.manage') updateAd(@Param('id') id: string, @Body() body: unknown) { return this.service.saveAd(id, body); }
  @Delete('ads/:id') @RequirePermissions('ad.manage') deleteAd(@Param('id') id: string) { return this.service.deleteAd(id); }

  @Get('redirects') @RequirePermissions('settings.manage') redirects() { return this.service.redirects(); }
  @Post('redirects') @RequirePermissions('settings.manage') createRedirect(@Body() body: unknown) { return this.service.saveRedirect(null, body); }
  @Patch('redirects/:id') @RequirePermissions('settings.manage') updateRedirect(@Param('id') id: string, @Body() body: unknown) { return this.service.saveRedirect(id, body); }
  @Delete('redirects/:id') @RequirePermissions('settings.manage') deleteRedirect(@Param('id') id: string) { return this.service.deleteRedirect(id); }

  @Get('newsletter') @RequirePermissions('settings.manage') subscribers() { return this.service.subscribers(); }
  @Get('newsletter/export') @RequirePermissions('settings.manage') @Header('content-type', 'text/csv') @Header('content-disposition', 'attachment; filename="subscribers.csv"') async export() { return this.service.subscribersCsv(); }

  @Get('comments') @RequirePermissions('comment.moderate') comments(@Query('status') status?: string) { return this.service.comments(status); }
  @Patch('comments/:id') @RequirePermissions('comment.moderate') moderate(@Param('id') id: string, @Body() body: { status?: 'approved' | 'rejected' }) { return this.service.moderateComment(id, body.status ?? 'approved'); }
  @Delete('comments/:id') @RequirePermissions('comment.moderate') deleteComment(@Param('id') id: string) { return this.service.deleteComment(id); }

  @Get('tips') @RequirePermissions('tip.moderate') tips(@Query('status') status?: string) { return this.service.tips(status); }
  @Patch('tips/:id') @RequirePermissions('tip.moderate') tip(@Param('id') id: string, @Body() body: { status?: 'pending' | 'reviewed' | 'archived' }) { return this.service.updateTip(id, body.status ?? 'reviewed'); }

  @Get('spot-news') @RequirePermissions('spot.create') spots(@Query('status') status?: string) { return this.service.spotList(status); }
  @Post('spot-news') @RequirePermissions('spot.create') createSpot(@Body() body: unknown) { return this.service.spotCreate(body); }
  @Post('spot-news/:id/:action') @RequirePermissions('spot.approve') moderateSpot(@Param('id') id: string, @Param('action') action: string, @Body() body: { reason?: string }) {
    return this.service.spotModerate(id, action === 'approve' ? 'approve' : 'reject', body.reason);
  }
}
