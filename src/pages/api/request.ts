import type { APIRoute } from 'astro'
import { EMAIL_GATEWAY_URL, EMAIL_GATEWAY_SECRET_KEY } from 'astro:env/server'

export const prerender = false

const FIELDS = [
  'firstName',
  'lastName',
  'email',
  'numberOfPeople',
  'destination',
  'duration',
  'arrivalDate',
  'departureDate',
  'phone',
  'message',
] as const

type Field = (typeof FIELDS)[number]
type Payload = Record<Field, string | null>

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const sendingFailed = (status: number) =>
  json({ errors: [{ message: 'Sending failed. Please try again or call us.' }] }, status)

const invalidEmail = () =>
  json({ errors: [{ field: 'email', message: 'is required and must be valid.' }] }, 422)

/** Same payload on the same UTC day, same key: the gateway queues a retry only once. */
async function idempotencyKey(body: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
  return `${hex.join('')}-${new Date().toISOString().slice(0, 10)}`
}

function text(data: Record<string, unknown>, key: string, max: number): string | null {
  const value = data[key]
  if (typeof value !== 'string') return null
  const trimmed = value.trim().slice(0, max)
  return trimmed === '' ? null : trimmed
}

/** Forwards a charter request to email-gateway, which holds the Resend integration. */
export const POST: APIRoute = async ({ request }) => {
  let parsed: unknown
  try {
    parsed = await request.json()
  } catch {
    parsed = null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return json({ errors: [{ message: 'Invalid request body.' }] }, 400)
  }
  const data = parsed as Record<string, unknown>

  // Honeypot: real users never see this field, bots fill it. Pretend success.
  if (text(data, 'website', 10)) return json({ ok: true })

  if (!EMAIL_GATEWAY_SECRET_KEY) {
    console.error('EMAIL_GATEWAY_SECRET_KEY is not set')
    return sendingFailed(503)
  }

  const email = text(data, 'email', 200)
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return invalidEmail()

  const payload = Object.fromEntries(
    FIELDS.map((field) => [
      field,
      field === 'message' ? text(data, field, 2000) : text(data, field, 200),
    ]),
  ) as Payload
  payload.email = email

  const body = JSON.stringify(payload)
  try {
    const upstream = await fetch(`${EMAIL_GATEWAY_URL}/sy-serendipity`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${EMAIL_GATEWAY_SECRET_KEY}`,
        'Idempotency-Key': await idempotencyKey(body),
      },
      body,
      signal: AbortSignal.timeout(10_000),
    })

    if (!upstream.ok) {
      console.error('email-gateway rejected the request', upstream.status, await upstream.text())
      // The gateway's address check is stricter than the one above.
      return upstream.status === 422 ? invalidEmail() : sendingFailed(502)
    }
  } catch (error) {
    console.error('email-gateway request failed', String(error))
    return sendingFailed(502)
  }

  return json({ ok: true })
}
