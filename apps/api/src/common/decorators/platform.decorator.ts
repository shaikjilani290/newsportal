import { SetMetadata } from '@nestjs/common';
export const PLATFORM_ONLY_KEY = 'platformOnly';
export const PlatformOnly = () => SetMetadata(PLATFORM_ONLY_KEY, true);
export const TENANT_OPTIONAL_KEY = 'tenantOptional';
export const TenantOptional = () => SetMetadata(TENANT_OPTIONAL_KEY, true);
