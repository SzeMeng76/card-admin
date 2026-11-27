import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyWebhookSignature } from '@/lib/bitnob'

/**
 * Bitnob card webhooks.
 *
 * The signature is the hex HMAC-SHA512 of the **raw** request body keyed with
 * BITNOB_WEBHOOK_SECRET, sent in `x-bitnob-signature`. It must be verified
 * before the JSON is parsed, and deliveries are de-duplicated on `event_id`
 * because Bitnob retries.
 *
 * A successful API response only means "accepted" — the card's real state
 * always arrives here, not in the HTTP reply to Create card.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.BITNOB_WEBHOOK_SECRET
  if (!secret) {
    console.error('[bitnob-webhook] BITNOB_WEBHOOK_SECRET is not configured')
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
  }

  const rawBody = await request.text()
  const signature = request.headers.get('x-bitnob-signature')

  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    // Not authenticated — do not parse or act on the body.
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let payload: any
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 })
  }

  const eventId = typeof payload?.event_id === 'string' ? payload.event_id : null
  const event = typeof payload?.event === 'string' ? payload.event : 'unknown'

  if (eventId && !db.webhookEvents.record(eventId, event, rawBody)) {
    // Already handled — acknowledge so Bitnob stops retrying.
    return NextResponse.json({ ok: true, duplicate: true })
  }

  try {
    handleEvent(event, payload?.data ?? {})
  } catch (err) {
    console.error('[bitnob-webhook] handler failed', event, err)
    // Acknowledge anyway: the event is recorded, and a 500 would only cause retries.
  }

  return NextResponse.json({ ok: true })
}

function handleEvent(event: string, data: any) {
  const providerCardId = typeof data?.id === 'string' ? data.id : typeof data?.cardId === 'string' ? data.cardId : null
  if (!providerCardId) return

  const local = db.cards.findByProviderCardId(providerCardId)
  if (!local) return

  switch (event) {
    case 'virtualcard.created.completed':
      db.cards.updateStatus(local.id, 'active')
      break

    case 'virtualcard.created.failed':
      db.cards.updateStatus(local.id, 'failed')
      if (typeof data?.failureReason === 'string') {
        db.cards.updateNote(local.id, `Issuance failed: ${data.failureReason}`)
      }
      break

    case 'virtualcard.frozen':
      db.cards.updateStatus(local.id, 'frozen')
      break

    case 'virtualcard.unfrozen':
      db.cards.updateStatus(local.id, 'active')
      break

    case 'virtualcard.terminated':
      db.cards.updateStatus(local.id, 'terminated')
      break

    default:
      // Balance and transaction events don't need to mutate the local row;
      // the UI reads live balances from Bitnob.
      break
  }
}
