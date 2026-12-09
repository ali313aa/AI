import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'

test('WAJHATI API health endpoint responds', async () => {
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: '8791', JWT_SECRET: 'test-secret-with-at-least-32-characters' },
    stdio: 'pipe',
  })

  let response
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      response = await fetch('http://127.0.0.1:8791/api/health')
      if (response.ok) break
    } catch {
      await new Promise(resolve => setTimeout(resolve, 100))
    }
  }

  try {
    assert.ok(response?.ok)
    const data = await response.json()
    assert.equal(data.service, 'WAJHATI AI')
  } finally {
    child.kill('SIGTERM')
  }
})
