import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '@news/shared';

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | null => {
  const request = ctx.switchToHttp().getRequest();
  return (request.user as AuthUser | undefined) ?? null;
});
