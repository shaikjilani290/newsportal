import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { ContentService } from '../admin/content.service';

@Controller('public/spot-news')
@Public()
export class PublicSpotController {
  constructor(private readonly content: ContentService) {}

  @Get()
  async latest() {
    const rows = await this.content.spotList('published');
    return { items: rows.slice(0, 30) };
  }
}
