import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import multer from 'multer'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import fs from 'node:fs'
import path from 'node:path'
import { db } from './db.js'
import { config } from './config.js'
import { auth, requireRole } from './auth.js'
import {
  callAnthropic,
  callGemini,
  callLocal,
  callOpenAI,
} from './integrations/ai-providers.js'

if (!fs.existsSync(config.dataDir)) fs.mkdirSync(config.dataDir, { recursive: true })
const uploadDir = path.join(config.dataDir, 'uploads')
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true })

const app = express()
const upload = multer({ dest: uploadDir, limits: { fileSize: 10 * 1024 * 1024 } })
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({ origin: config.corsOrigins }))
app.use(express.json({ limit: '1mb' }))
app.use('/api', rateLimit({ windowMs: 60_000, limit: 180 }))

const authenticate = auth(db)

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'WAJHATI AI', timestamp: new Date().toISOString() }))

app.get('/api/me', authenticate, (req, res) => {
  const user = db.prepare('SELECT id, organization_id, name, email, role, status FROM users WHERE id = ?').get(req.user.sub)
  if (!user) return res.status(404).json({ error: 'User not found' })
  res.json({ id: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organization_id })
})

app.get('/api/audit', authenticate, (req, res) => {
  const logs = db.prepare('SELECT action, details, ip, created_at FROM audit_logs WHERE organization_id = ? ORDER BY id DESC LIMIT 100').all(req.user.organizationId)
  res.json(logs)
})

app.post('/api/backup', authenticate, requireRole('admin'), (req, res) => {
  const backupDir = path.join(config.dataDir, 'backups')
  fs.mkdirSync(backupDir, { recursive: true })
  const fileName = `wajhati-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`
  const backupPath = path.join(backupDir, fileName)
  db.prepare('VACUUM INTO ?').run(backupPath)
  db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(req.user.organizationId, req.user.sub, 'database.backup', fileName)
  res.status(201).json({ fileName })
})

app.post('/api/auth/register', (req, res) => {
  const schema = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid registration data' })
  try {
    const organization = db.prepare('INSERT INTO organizations (name, type) VALUES (?, ?)').run(`${parsed.data.name} Organization`, 'platform')
    const password_hash = bcrypt.hashSync(parsed.data.password, 12)
    const result = db.prepare('INSERT INTO users (organization_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)').run(organization.lastInsertRowid, parsed.data.name, parsed.data.email, password_hash, 'admin')
    db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(organization.lastInsertRowid, result.lastInsertRowid, 'user.registered', 'Account created')
    res.status(201).json({ id: result.lastInsertRowid, name: parsed.data.name, email: parsed.data.email })
  } catch {
    res.status(409).json({ error: 'Email already exists' })
  }
})

app.post('/api/auth/login', (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string() }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid credentials' })
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email)
  if (!user || !bcrypt.compareSync(parsed.data.password, user.password_hash)) return res.status(401).json({ error: 'Invalid credentials' })
  db.prepare('INSERT INTO audit_logs (organization_id, user_id, action) VALUES (?, ?, ?)').run(user.organization_id, user.id, 'user.login')
  const token = jwt.sign({ sub: user.id, organizationId: user.organization_id, role: user.role, name: user.name }, config.jwtSecret, { expiresIn: '8h' })
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } })
})

app.get('/api/dashboard', authenticate, (req, res) => {
  const organizationId = req.user.organizationId
  const personCount = db.prepare('SELECT COUNT(*) count FROM persons WHERE organization_id = ?').get(organizationId).count
  const incidentCount = db.prepare('SELECT COUNT(*) count FROM incidents WHERE organization_id = ?').get(organizationId).count
  const openIncidents = db.prepare("SELECT COUNT(*) count FROM incidents WHERE organization_id = ? AND status = 'open'").get(organizationId).count
  res.json({ personCount, incidentCount, openIncidents, services: { api: 'online', database: 'online', ai: 'not configured', camera: 'browser permission required' }, recent: db.prepare('SELECT action, details, created_at FROM audit_logs WHERE organization_id = ? ORDER BY id DESC LIMIT 8').all(organizationId) })
})

app.get('/api/persons', authenticate, (req, res) => {
  res.json(db.prepare('SELECT * FROM persons WHERE organization_id = ? ORDER BY id DESC').all(req.user.organizationId))
})

app.post('/api/persons', authenticate, (req, res) => {
  const parsed = z.object({
    name: z.string().min(2),
    externalId: z.string().optional(),
    personType: z.string().default('staff'),
    height: z.string().optional(),
    appearance: z.string().optional(),
    retentionDays: z.number().int().min(1).max(3650).default(365),
    consent: z.boolean().refine(v => v === true),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'A clear consent confirmation is required' })
  const retentionUntil = new Date(Date.now() + parsed.data.retentionDays * 86400000).toISOString()
  const result = db.prepare('INSERT INTO persons (organization_id, name, external_id, person_type, height, appearance, consent_at, retention_until) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(req.user.organizationId, parsed.data.name, parsed.data.externalId || null, parsed.data.personType, parsed.data.height || null, parsed.data.appearance || null, new Date().toISOString(), retentionUntil)
  db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(req.user.organizationId, req.user.sub, 'person.created', `Person ${result.lastInsertRowid}`)
  res.status(201).json(db.prepare('SELECT * FROM persons WHERE id = ?').get(result.lastInsertRowid))
})

app.delete('/api/persons/:id', authenticate, (req, res) => {
  const result = db.prepare('DELETE FROM persons WHERE id = ? AND organization_id = ?').run(req.params.id, req.user.organizationId)
  if (!result.changes) return res.status(404).json({ error: 'Person not found' })
  db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(req.user.organizationId, req.user.sub, 'person.deleted', `Person ${req.params.id}`)
  res.status(204).end()
})

app.get('/api/incidents', authenticate, (req, res) => res.json(db.prepare('SELECT * FROM incidents WHERE organization_id = ? ORDER BY id DESC').all(req.user.organizationId)))

app.patch('/api/incidents/:id', authenticate, (req, res) => {
  const parsed = z.object({ status: z.enum(['open', 'investigating', 'resolved']) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid incident status' })
  const result = db.prepare('UPDATE incidents SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ?').run(parsed.data.status, req.params.id, req.user.organizationId)
  if (!result.changes) return res.status(404).json({ error: 'Incident not found' })
  db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(req.user.organizationId, req.user.sub, 'incident.updated', `Incident ${req.params.id}: ${parsed.data.status}`)
  res.json(db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id))
})

app.post('/api/incidents', authenticate, (req, res) => {
  const parsed = z.object({ title: z.string().min(3), description: z.string().optional(), severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium') }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid incident data' })
  const result = db.prepare('INSERT INTO incidents (organization_id, title, description, severity) VALUES (?, ?, ?, ?)').run(req.user.organizationId, parsed.data.title, parsed.data.description || '', parsed.data.severity)
  res.status(201).json(db.prepare('SELECT * FROM incidents WHERE id = ?').get(result.lastInsertRowid))
})

app.post('/api/files', authenticate, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' })
  db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(req.user.organizationId, req.user.sub, 'file.uploaded', req.file.originalname)
  res.status(201).json({ name: req.file.originalname, size: req.file.size, id: req.file.filename })
})

app.delete('/api/files/:id', authenticate, (req, res) => {
  const filePath = path.join(uploadDir, path.basename(req.params.id))
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' })
  fs.unlinkSync(filePath)
  db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(req.user.organizationId, req.user.sub, 'file.deleted', req.params.id)
  res.status(204).end()
})

app.get('/api/ai/providers', authenticate, (_req, res) => {
  res.json({
    providers: [
      { id: 'openai', configured: Boolean(config.providers.openai.apiKey), name: 'OpenAI' },
      { id: 'anthropic', configured: Boolean(config.providers.anthropic.apiKey), name: 'Anthropic Claude' },
      { id: 'gemini', configured: Boolean(config.providers.gemini.apiKey), name: 'Google Gemini' },
      { id: 'local', configured: Boolean(config.providers.local.ollamaUrl), name: 'Local Ollama' },
    ],
  })
})

app.post('/api/ai/chat', authenticate, async (req, res) => {
  const parsed = z.object({ message: z.string().min(1).max(4000), provider: z.enum(['openai', 'anthropic', 'gemini', 'local']).default('local') }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid message' })

  const adapters = {
    openai: [Boolean(config.providers.openai.apiKey), callOpenAI],
    anthropic: [Boolean(config.providers.anthropic.apiKey), callAnthropic],
    gemini: [Boolean(config.providers.gemini.apiKey), callGemini],
    local: [Boolean(config.providers.local.ollamaUrl), callLocal],
  }
  const preferred = adapters[parsed.data.provider]
  if (!preferred?.[0]) return res.status(503).json({ error: 'هذا المزود غير مُعدّ على الخادم.', provider: parsed.data.provider })

  try {
    const reply = await preferred[1](parsed.data.message)
    db.prepare('INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)').run(req.user.organizationId, req.user.sub, 'ai.chat', `Provider: ${parsed.data.provider}`)
    res.json({ reply, provider: parsed.data.provider })
  } catch {
    res.status(502).json({ error: 'تعذر الاتصال بالمزود. لم يُكشف مفتاح API.', provider: parsed.data.provider })
  }
})

app.get('/api/ai/brain/status', authenticate, async (_req, res) => {
  try {
    const response = await fetch(`${config.siroCoreUrl}/v1/brain/status`)
    if (!response.ok) return res.status(502).json({ error: 'SIRO Brain core is unavailable.' })
    res.json(await response.json())
  } catch {
    res.status(503).json({ error: 'SIRO Brain core is not running locally.' })
  }
})

app.post('/api/ai/brain/process', authenticate, async (req, res) => {
  const parsed = z.object({ message: z.string().min(1).max(12000) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid Brain request' })
  try {
    const response = await fetch(`${config.siroCoreUrl}/v1/brain/process`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: parsed.data.message }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return res.status(response.status).json(data)
    db.prepare(
      'INSERT INTO audit_logs (organization_id, user_id, action, details) VALUES (?, ?, ?, ?)'
    ).run(req.user.organizationId, req.user.sub, 'siro.brain.process', `Intent: ${data.intent || 'unknown'}`)
    res.json(data)
  } catch {
    res.status(503).json({ error: 'SIRO Brain core is not running locally.' })
  }
})

app.get('/api/memory', authenticate, async (_req, res) => {
  try {
    const response = await fetch(`${config.siroCoreUrl}/v1/memory`)
    if (!response.ok) return res.status(502).json({ error: 'SIRO memory service is unavailable.' })
    res.json(await response.json())
  } catch {
    res.status(503).json({ error: 'SIRO memory core is not running locally.' })
  }
})

function purgeExpiredPersons() {
  const now = new Date().toISOString()
  db.prepare("DELETE FROM persons WHERE retention_until IS NOT NULL AND retention_until < ?").run(now)
}

purgeExpiredPersons()
setInterval(purgeExpiredPersons, 6 * 60 * 60 * 1000).unref()

const distDir = path.join(config.projectRoot, 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.use((req, res, next) => {
    if (req.method === 'GET' && req.accepts('html') && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(distDir, 'index.html'))
    }
    next()
  })
}

app.listen(config.port, config.host, () =>
  console.log(`WAJHATI AI server running on http://${config.host}:${config.port}`)
)
