import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const here = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(here, '..')

dotenv.config({ path: path.join(projectRoot, '.env') })

const isProduction = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '127.0.0.1'

export const config = Object.freeze({
  isProduction,
  host,
  port,
  projectRoot,
  dataDir: path.resolve(projectRoot, process.env.SIRO_DATA_DIR || 'data'),
  databasePath: path.resolve(projectRoot, process.env.SIRO_DATABASE_PATH || 'data/wajhati.sqlite'),
  jwtSecret: process.env.JWT_SECRET || (isProduction ? '' : 'change-this-local-development-secret'),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean),
  siroCoreUrl: (process.env.SIRO_CORE_URL || 'http://127.0.0.1:8000').replace(/\/$/, ''),
  providers: {
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    },
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY || '',
      model: process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest',
    },
    gemini: {
      apiKey: process.env.GOOGLE_API_KEY || '',
      model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
    },
    local: {
      ollamaUrl: (process.env.OLLAMA_URL || '').replace(/\/$/, ''),
      model: process.env.OLLAMA_MODEL || 'llama3.2',
    },
  },
})

if (isProduction && (!config.jwtSecret || config.jwtSecret.length < 32)) {
  throw new Error('JWT_SECRET must contain at least 32 characters in production')
}
