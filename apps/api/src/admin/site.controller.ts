import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { SiteService } from './site.service';

@Controller(['admin/site', 'admin'])
export class SiteController {
  constructor(private readonly service: SiteService) {}

  @Get('pages') @RequirePermissions('page.manage') pages() { return this.service.listPages(); }
  @Post('pages') @RequirePermissions('page.manage') createPage(@Body() body: unknown) { return this.service.createPage(body); }
  @Patch('pages/:id') @RequirePermissions('page.manage') updatePage(@Param('id') id: string, @Body() body: unknown) { return this.service.updatePage(id, body); }
  @Delete('pages/:id') @RequirePermissions('page.manage') deletePage(@Param('id') id: string) { return this.service.deletePage(id); }

  @Get('menus') @RequirePermissions('menu.manage') menus() { return this.service.listMenus(); }
  @Post('menus') @RequirePermissions('menu.manage') upsertMenu(@Body() body: unknown) { return this.service.upsertMenu(body); }
  @Patch('menus/:id') @RequirePermissions('menu.manage') updateMenu(@Param('id') id: string, @Body() body: unknown) { return this.service.upsertMenu(body, id); }
  @Delete('menus/:id') @RequirePermissions('menu.manage') deleteMenu(@Param('id') id: string) { return this.service.deleteMenu(id); }

  @Get('ads') @RequirePermissions('ad.manage') ads() { return this.service.listAds(); }
  @Post('ads') @RequirePermissions('ad.manage') createAd(@Body() body: unknown) { return this.service.createAd(body); }
  @Patch('ads/:id') @RequirePermissions('ad.manage') updateAd(@Param('id') id: string, @Body() body: unknown) { return this.service.updateAd(id, body); }
  @Delete('ads/:id') @RequirePermissions('ad.manage') deleteAd(@Param('id') id: string) { return this.service.deleteAd(id); }
}
