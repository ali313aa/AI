import { config } from '../config.js'

async function readJson(response) {
  if (!response.ok) {
    throw new Error(`AI provider returned ${response.status}`)
  }
  return response.json()
}

export async function callOpenAI(message) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.providers.openai.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.providers.openai.model,
      messages: [{ role: 'user', content: message }],
    }),
  })
  const data = await readJson(response)
  return data.choices?.[0]?.message?.content || ''
}

export async function callAnthropic(message) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': config.providers.anthropic.apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.providers.anthropic.model,
      max_tokens: 1200,
      messages: [{ role: 'user', content: message }],
    }),
  })
  const data = await readJson(response)
  return data.content?.map(part => part.text || '').join('') || ''
}

export async function callGemini(message) {
  const model = config.providers.gemini.model
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.providers.gemini.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: message }] }] }),
    }
  )
  const data = await readJson(response)
  return data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('') || ''
}

export async function callLocal(message) {
  const response = await fetch(`${config.providers.local.ollamaUrl}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.providers.local.model,
      prompt: message,
      stream: false,
    }),
  })
  const data = await readJson(response)
  return data.response || ''
}
