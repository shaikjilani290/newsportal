import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { TaxonomyService } from './taxonomy.service';

@Controller('admin')
@RequirePermissions('taxonomy.manage')
export class TaxonomyController {
  constructor(private readonly service: TaxonomyService) {}

  @Get('categories')
  categories() { return this.service.listCategories(); }

  @Post('categories')
  createCategory(@Body() body: unknown) { return this.service.createCategory(body); }

  @Patch('categories/:id')
  updateCategory(@Param('id') id: string, @Body() body: unknown) { return this.service.updateCategory(id, body); }

  @Delete('categories/:id')
  deleteCategory(@Param('id') id: string) { return this.service.deleteCategory(id); }

  @Get('districts')
  districts() { return this.service.listDistricts(); }

  @Post('districts')
  createDistrict(@Body() body: unknown) { return this.service.createDistrict(body); }

  @Patch('districts/:id')
  updateDistrict(@Param('id') id: string, @Body() body: unknown) { return this.service.updateDistrict(id, body); }

  @Delete('districts/:id')
  deleteDistrict(@Param('id') id: string) { return this.service.deleteDistrict(id); }

  @Get('tags')
  tags(@Query('q') q?: string) { return this.service.listTags(q); }
}
