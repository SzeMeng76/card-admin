import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getCardDepositAddresses, addCardDepositAddress, BitnobApiError } from '@/lib/bitnob'

/**
 * Collateral cards are funded by the cardholder sending stablecoins to a
 * per-network address, not from your company balance.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardId } = await params
  try {
    return NextResponse.json({ addresses: await getCardDepositAddresses(cardId) })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 502 })
    }
    return NextResponse.json({ error: 'Failed to load deposit addresses' }, { status: 502 })
  }
}

/** Issues a deposit address for one more network. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { cardId } = await params
  const body = await request.json().catch(() => ({}))
  const network = typeof body?.network === 'string' ? body.network.trim() : ''
  if (!network) return NextResponse.json({ error: 'Missing network' }, { status: 400 })

  try {
    return NextResponse.json({ addresses: await addCardDepositAddress(cardId, network) })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 502 })
    }
    return NextResponse.json({ error: 'Failed to add deposit address' }, { status: 502 })
  }
}
