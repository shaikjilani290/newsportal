import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { UsersService } from './users.service';

@Controller('admin/users')
@RequirePermissions('user.manage')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Get()
  list(@Query('role') role?: string) { return this.service.list(role); }

  @Post()
  create(@Body() body: unknown) { return this.service.create(body); }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: unknown) { return this.service.update(id, body); }

  @Delete(':id')
  remove(@Param('id') id: string) { return this.service.remove(id); }

  @Post(':id/reset-2fa')
  resetTwoFactor(@Param('id') id: string) { return this.service.resetTwoFactor(id); }

  @Post(':id/resend-invite')
  resend(@Param('id') id: string) { return this.service.resendInvite(id); }
}
