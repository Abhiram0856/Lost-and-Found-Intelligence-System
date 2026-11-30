// Reads required configuration from environment variables.
// The values live in the .env file in the project root (shared with the AI service).
// Credentials are never hard-coded: a request fails with a clear message if one is missing.
import path from 'node:path';
import nextEnv from '@next/env';

let loaded = false;

export function env(name, fallback) {
  if (!loaded) {
    nextEnv.loadEnvConfig(path.resolve(process.cwd(), '..'));
    loaded = true;
  }
  const v = process.env[name];
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`);
  }
  return v;
}
