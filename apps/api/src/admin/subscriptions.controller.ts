import { Controller, Get, Param, Post } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { SubscriptionsService } from './subscriptions.service';

@Controller('admin/subscriptions')
@RequirePermissions('billing.manage')
export class SubscriptionsController {
  constructor(private readonly service: SubscriptionsService) {}
  @Get() overview() { return this.service.overview(); }
  @Post(':id/cancel') cancel(@Param('id') id: string) { return this.service.cancel(id); }
}
