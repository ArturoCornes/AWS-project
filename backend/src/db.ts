import { Pool } from 'pg';
import type { ConnectionOptions } from 'tls';
import dotenv from 'dotenv';
dotenv.config();

const connectionString = process.env.DATABASE_URL;

let config: Record<string, unknown>;

if (connectionString) {
  config = { connectionString };
} else {
  config = {
    host: process.env.PGHOST || process.env.DB_HOST,
    port: Number(process.env.PGPORT || process.env.DB_PORT || 5432),
    user: process.env.PGUSER || process.env.DB_USER,
    password: process.env.PGPASSWORD || process.env.DB_PASSWORD,
    database: process.env.PGDATABASE || process.env.DB_NAME,
  };
}

const sslMode = (process.env.PGSSLMODE || process.env.DB_SSL || '').toLowerCase();
const shouldUseSSL = ['require', 'true', 'verify-full'].includes(sslMode);

if (shouldUseSSL) {
  const sslConfig: ConnectionOptions = {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
  };
  if (process.env.DB_SSL_CA_BASE64) {
    sslConfig.ca = Buffer.from(process.env.DB_SSL_CA_BASE64, 'base64').toString('utf-8');
  }
  config.ssl = sslConfig;
}

export const db = new Pool(config);
