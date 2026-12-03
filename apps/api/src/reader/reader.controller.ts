import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ReaderService } from './reader.service';

@Controller('reader')
export class ReaderController {
  constructor(private readonly service: ReaderService) {}

  @Post('bookmarks/:articleId')
  bookmark(@Param('articleId') articleId: string) { return this.service.bookmark(articleId); }

  @Get('bookmarks')
  bookmarks() { return this.service.listBookmarks(); }

  @Post('history')
  history(@Body() body: { articleId?: string; progress?: number }) {
    return this.service.recordHistory(body.articleId ?? '', Number(body.progress ?? 0));
  }

  @Get('history')
  listHistory() { return this.service.listHistory(); }

  @Delete('history')
  clearHistory() { return this.service.clearHistory(); }

  @Get('preferences')
  preferences() { return this.service.preferences(); }

  @Patch('preferences')
  updatePreferences(@Body() body: Record<string, unknown>) { return this.service.updatePreferences(body); }

  @Patch('profile')
  profile(@Body() body: { name?: string }) { return this.service.updateProfile(body.name ?? ''); }

  @Get('subscription')
  subscription() { return this.service.subscription(); }

  @Get('comments')
  comments() { return this.service.myComments(); }
}
