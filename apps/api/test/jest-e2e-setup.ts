import 'dotenv/config';

process.env.NODE_ENV = 'test';
process.env.DISABLE_BACKGROUND_WORKERS = 'true';
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'e2e-test-jwt-secret-key';
}
