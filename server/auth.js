import jwt from 'jsonwebtoken'
import { config } from './config.js'

export function auth(db) {
  return function authenticate(req, res, next) {
    const token = req.headers.authorization?.replace(/^Bearer /, '')
    if (!token) return res.status(401).json({ error: 'Login required' })
    try {
      req.user = jwt.verify(token, config.jwtSecret)
      const user = db.prepare(
        'SELECT id, organization_id, name, email, role, status FROM users WHERE id = ?'
      ).get(req.user.sub)
      if (!user || user.status !== 'active') {
        return res.status(401).json({ error: 'Invalid or inactive account' })
      }
      req.user.organizationId = user.organization_id
      req.user.role = user.role
      next()
    } catch {
      return res.status(401).json({ error: 'Invalid or expired session' })
    }
  }
}

export function requireRole(role) {
  return function authorize(req, res, next) {
    if (req.user?.role !== role) {
      return res.status(403).json({ error: 'Admin role required' })
    }
    next()
  }
}
