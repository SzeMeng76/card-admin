import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id, cardNumber, cvc, cardholder, expiresAt, billingAddress, transferBalance, note } = await request.json()
  const newNumber = typeof cardNumber === 'string' ? cardNumber.trim() : ''
  if (!id || !newNumber) return NextResponse.json({ error: 'Card number required' }, { status: 400 })

  const oldCard = db.cards.findById(id)
  if (!oldCard) return NextResponse.json({ error: 'Card not found' }, { status: 404 })
  if (oldCard.provider !== 'manual') return NextResponse.json({ error: 'Only manual cards can be replaced' }, { status: 400 })
  if (db.cards.findByCardNumber(newNumber)) return NextResponse.json({ error: 'Card number already exists' }, { status: 409 })

  const newId = db.cards.replace(oldCard, {
    cardNumber: newNumber,
    cvc: cvc || null,
    cardholder: cardholder || oldCard.cardholder || null,
    expiresAt: expiresAt || null,
    billingAddress: billingAddress || oldCard.billing_address || null,
    transferBalance: !!transferBalance,
    note: note || '',
  }, session.id)

  return NextResponse.json({ ok: true, id: newId }, { status: 201 })
}
