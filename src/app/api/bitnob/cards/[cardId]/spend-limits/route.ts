import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { updateSpendLimits, BitnobApiError, type CardLimits } from '@/lib/bitnob'

const LIMIT_KEYS = [
  'daily_limit',
  'weekly_limit',
  'monthly_limit',
  'yearly_limit',
  'all_time_limit',
  'transaction_limit',
] as const

/** Updates a card's spending limits. Amounts are micro-units (1 USD = 1,000,000). */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardId } = await params
  const body = await request.json().catch(() => ({}))
  const input = (body?.limits ?? {}) as Record<string, unknown>

  const limits: CardLimits = {}
  for (const key of LIMIT_KEYS) {
    const raw = input[key]
    if (raw === undefined || raw === null || raw === '') continue
    const value = Number(raw)
    if (!Number.isFinite(value) || value < 0) {
      return NextResponse.json({ error: `${key} must be a non-negative number` }, { status: 400 })
    }
    limits[key] = Math.round(value)
  }

  if (Object.keys(limits).length === 0) {
    return NextResponse.json({ error: 'No spending limits supplied' }, { status: 400 })
  }

  try {
    const card = await updateSpendLimits(cardId, limits)
    return NextResponse.json({ ok: true, card })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, error_code: err.errorCode },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
      )
    }
    return NextResponse.json({ error: 'Failed to update spending limits' }, { status: 502 })
  }
}
