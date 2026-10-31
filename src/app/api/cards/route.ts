import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (session.role === 'admin') {
    return NextResponse.json(db.cards.list())
  }
  return NextResponse.json(db.cards.listByOwner(session.id))
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardNumber, ownerId, balance, note, expiresAt, cvc, cardholder, currency, billingAddress } = await request.json()
  if (!cardNumber) return NextResponse.json({ error: 'Card number required' }, { status: 400 })

  try {
    db.cards.create(cardNumber, ownerId || null, balance || 0, note || '', expiresAt || null, cvc || null, cardholder || null, currency || 'USD', billingAddress || null)
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Card number already exists' }, { status: 409 })
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()

  if (body.status !== undefined) {
    db.cards.updateStatus(body.id, body.status)
  } else {
    const newNumber = typeof body.cardNumber === 'string' ? body.cardNumber.trim() : ''
    if (newNumber) {
      const card = db.cards.findById(body.id)
      if (!card) return NextResponse.json({ error: 'Card not found' }, { status: 404 })
      if (newNumber !== card.card_number) {
        if (card.provider !== 'manual') return NextResponse.json({ error: 'Only manual cards can change number' }, { status: 400 })
        const dup = db.cards.findByCardNumber(newNumber)
        if (dup && dup.id !== card.id) return NextResponse.json({ error: 'Card number already exists' }, { status: 409 })
        db.cards.updateCardNumber(body.id, newNumber)
      }
    }
    db.cards.updateInfo(body.id, body.cvc || null, body.cardholder || null, body.expiresAt || null, body.note || '', body.ownerId || null, body.currency || 'USD', body.billingAddress || null)
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id } = await request.json()
  db.cards.delete(id)
  return NextResponse.json({ ok: true })
}
