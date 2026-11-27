import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { updateCardContact, BitnobApiError } from '@/lib/bitnob'

/** Updates the cardholder's contact email / mobile for a card. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardId } = await params
  const body = await request.json().catch(() => ({}))
  const contact: { email?: string; mobile?: string } = {}

  if (typeof body?.email === 'string' && body.email.trim()) contact.email = body.email.trim()
  if (typeof body?.mobile === 'string' && body.mobile.trim()) contact.mobile = body.mobile.trim()

  if (!contact.email && !contact.mobile) {
    return NextResponse.json({ error: 'Supply an email or mobile number' }, { status: 400 })
  }

  try {
    const card = await updateCardContact(cardId, contact)
    return NextResponse.json({ ok: true, card })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, error_code: err.errorCode },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
      )
    }
    return NextResponse.json({ error: 'Failed to update cardholder contact' }, { status: 502 })
  }
}
