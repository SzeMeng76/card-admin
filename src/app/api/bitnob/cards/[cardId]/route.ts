import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import {
  updateCardStatus,
  adjustCardBalance,
  getCardSecureDetails,
  getCard,
  terminateCard,
  BitnobApiError,
} from '@/lib/bitnob'
import { withdrawableFloorUsd, programSpec, isCardProgram } from '@/lib/card-program'

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof BitnobApiError) {
    return NextResponse.json(
      { error: err.message, code: err.code, error_code: err.errorCode },
      { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
    )
  }
  return NextResponse.json({ error: fallback }, { status: 502 })
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardId } = await params
  try {
    const result = await getCardSecureDetails(cardId)
    // The PAN, CVV and secure link are deliberately returned once and never cached.
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return errorResponse(err, 'Failed to reach Bitnob')
  }
}

/** Terminates a card. Final — a terminated card cannot be reactivated. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardId } = await params
  const body = await request.json().catch(() => ({}))
  const reason = typeof body?.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Terminated by admin'

  try {
    const card = await terminateCard(cardId, reason.slice(0, 200))
    const local = db.cards.findByProviderCardId(cardId)
    if (local) {
      db.cards.updateStatus(local.id, 'terminated')
      db.cards.updateNote(local.id, `Terminated: ${reason}`)
    }
    return NextResponse.json({ ok: true, card })
  } catch (err) {
    return errorResponse(err, 'Failed to terminate card')
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardId } = await params
  const body = await request.json()
  const { action } = body as {
    action: 'freeze' | 'unfreeze' | 'fund' | 'withdraw'
    amount?: number
    reference?: string
  }

  try {
    if (action === 'freeze' || action === 'unfreeze') {
      const card = await updateCardStatus(cardId, action === 'freeze' ? 'frozen' : 'active')
      const local = db.cards.findByProviderCardId(cardId)
      if (local) db.cards.updateStatus(local.id, action === 'freeze' ? 'frozen' : 'active')
      return NextResponse.json({ ok: true, card })
    }

    if (action === 'fund' || action === 'withdraw') {
      const { amount } = body as { amount: number }
      if (!amount || amount <= 0) return NextResponse.json({ error: 'Invalid amount' }, { status: 400 })

      // Platinum/Premium cards carry a preloaded balance that can never be withdrawn.
      if (action === 'withdraw') {
        let program: string | undefined
        let balanceUsd: number | null = null
        try {
          const live = await getCard(cardId)
          program = live.card_program
          balanceUsd =
            typeof live.display_amount === 'number'
              ? live.display_amount
              : Number(live.balance_amount) / 1_000_000
        } catch {
          // Fall back to the local record; Bitnob still enforces the rule server-side.
          const local = db.cards.findByProviderCardId(cardId)
          if (local) balanceUsd = local.balance
        }

        const floor = withdrawableFloorUsd(program)
        if (floor > 0 && balanceUsd !== null && Number.isFinite(balanceUsd)) {
          const label = isCardProgram(program) ? programSpec(program).label : 'This card programme'
          const withdrawable = Math.max(0, balanceUsd - floor)
          if (amount > withdrawable) {
            const message =
              withdrawable === 0
                ? `${label} keeps $${floor} preloaded on the card, so this card cannot be withdrawn from`
                : `${label} keeps $${floor} on the card. Withdrawable balance is $${withdrawable.toFixed(2)}`
            return NextResponse.json({ error: message }, { status: 400 })
          }
        }
      }

      const tx = await adjustCardBalance(cardId, {
        amount: Math.round(amount * 1_000_000),
        type: action === 'fund' ? 'fund' : 'withdraw',
        reference: `CARDADMIN_BAL_${Date.now()}`,
      })
      return NextResponse.json({ ok: true, transaction: tx })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err) {
    return errorResponse(err, 'Failed to reach Bitnob')
  }
}
