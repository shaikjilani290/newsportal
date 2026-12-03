import { Injectable } from '@nestjs/common';
import { loadEnv, type AppEnv } from './env';

@Injectable()
export class AppConfigService {
  private readonly env = loadEnv();

  get value(): AppEnv {
    return this.env;
  }
}
