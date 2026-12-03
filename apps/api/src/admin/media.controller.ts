import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { MediaService } from './media.service';

@Controller('admin/media')
@RequirePermissions('media.manage')
export class MediaController {
  constructor(private readonly service: MediaService) {}

  @Get()
  list(@Query('page') page = '1', @Query('pageSize') pageSize = '30', @Query('q') q?: string) {
    return this.service.list(Number(page) || 1, Number(pageSize) || 30, q);
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 16 * 1024 * 1024, files: 1 } }))
  upload(@UploadedFile() file: Express.Multer.File | undefined, @Body() body: { alt?: string; caption?: string; credit?: string; folder?: string }) {
    return this.service.uploadImage(file, body);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: { alt?: string; caption?: string; credit?: string; focalX?: number; focalY?: number }) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) { return this.service.remove(id); }
}