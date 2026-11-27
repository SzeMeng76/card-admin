import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { listAllCards, BitnobApiError } from '@/lib/bitnob'
import { CARD_PROGRAMS, ISSUABLE_PROGRAMS, programSpec } from '@/lib/card-program'

export async function GET() {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  try {
    // Follows every page — the previous version silently stopped at 100 cards.
    const allCards = await listAllCards()
    const localByProviderId = new Map(
      db.cards.listByProvider('bitnob').map((c: any) => [c.provider_card_id, c]),
    )
    const cards = allCards.map(card => {
      const local = localByProviderId.get(card.id)
      return {
        ...card,
        owner_id: local?.owner_id ?? null,
        owner_name: local?.owner_name ?? null,
      }
    })
    return NextResponse.json({
      cards,
      total: cards.length,
      // Programme metadata so the UI can size the amount field and warn before a call fails.
      programs: ISSUABLE_PROGRAMS.map(id => programSpec(id)),
      all_programs: CARD_PROGRAMS,
    })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, error_code: err.errorCode },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
      )
    }
    return NextResponse.json({ error: 'Failed to reach Bitnob' }, { status: 502 })
  }
}
