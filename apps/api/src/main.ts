import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import sharp from 'sharp';

async function bootstrap() {
  // Otimização de memória para ambientes restritos (Render Free 512 MB):
  // Desativa cache em memória e limita concorrência do Sharp a 1 thread.
  sharp.cache(false);
  sharp.concurrency(1);

  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Limite de body ampliado (5 MB) isolado apenas na rota de exportação Excel,
  // mantendo o teto global padrão de 100 KB nas demais rotas da API.
  app.use('/api/export/xlsx', json({ limit: '5mb' }));
  app.use(json({ limit: '100kb' }));
  app.use(urlencoded({ extended: true, limit: '100kb' }));

  // Necessario para detectar HTTPS corretamente atras de proxy/load balancer.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  // Prefixo global da API
  app.setGlobalPrefix('api');

  // Parser de cookies HTTP-only para extração do JWT
  app.use(cookieParser());

  // Pipe global de validação dos DTOs (class-validator)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,        // Remove campos não declarados no DTO
      forbidNonWhitelisted: true, // Rejeita request com campos fora do DTO (400)
      transform: true,        // Transforma tipos automaticamente (string → number etc.)
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const configuredOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3001')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const isDevelopment = process.env.NODE_ENV !== 'production';
  const localNetworkOriginPattern = /^http:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

  // CORS - permite o frontend acessar a API com cookies em cross-domain.
  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      if (configuredOrigins.includes(origin) || (isDevelopment && localNetworkOriginPattern.test(origin))) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    exposedHeaders: ['Content-Disposition', 'X-Document-Page-Count', 'ETag', 'Retry-After'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'If-None-Match'],
  });

  // Configuração do Swagger apenas fora de produção para economizar memória (heap/metadados)
  if (isDevelopment) {
    const config = new DocumentBuilder()
      .setTitle('Church Management API')
      .setDescription('API para gerenciamento de membros, ministérios, escalas e eventos.')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');

  console.log(`🚀 Church Management API rodando em: http://localhost:${port}/api`);
  if (isDevelopment) {
    console.log(`📖 Documentação Swagger disponível em: http://localhost:${port}/api/docs`);
  }
}

bootstrap();
