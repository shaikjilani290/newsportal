import 'reflect-metadata';
import { loadDotenv } from './config/load-dotenv';
loadDotenv();
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { loadEnv } from './config/env';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';
import type { Request } from 'express';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  app.use(compression());
  app.use(cookieParser());
  app.use(json({
    limit: '2mb',
    verify: (req, _res, buffer) => { (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer); },
  }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidUnknownValues: false }));
  app.useGlobalFilters(new ApiExceptionFilter());
  const origins = env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean);
  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || origins.includes(origin) || env.NODE_ENV !== 'production') callback(null, true);
      else callback(new Error('Origin not allowed'), false);
    },
    credentials: true,
    exposedHeaders: ['x-request-id', 'x-tenant-slug'],
  });
  app.enableShutdownHooks();
  await app.listen(env.API_PORT, env.API_HOST);
  Logger.log('API listening on http://' + env.API_HOST + ':' + env.API_PORT, 'Bootstrap');
}
bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});