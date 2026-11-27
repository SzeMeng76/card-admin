import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { listAllCardTransactions, BitnobApiError } from '@/lib/bitnob'

/**
 * Card transactions across every card. Supports the filters the Bitnob
 * endpoint documents: card, type, status, date range, merchant, amount range.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const num = (key: string) => {
    const raw = searchParams.get(key)
    return raw ? Number(raw) : undefined
  }

  try {
    const page = await listAllCardTransactions({
      card_id: searchParams.get('cardId') || undefined,
      limit: num('limit') ?? 100,
      cursor: searchParams.get('cursor') || undefined,
      type: searchParams.get('type') || undefined,
      status: searchParams.get('status') || undefined,
      currency: searchParams.get('currency') || undefined,
      start_date: searchParams.get('startDate') || undefined,
      end_date: searchParams.get('endDate') || undefined,
      cardholder_name: searchParams.get('cardholderName') || undefined,
      last_four_digit: searchParams.get('lastFour') || undefined,
      search: searchParams.get('search') || undefined,
    })
    return NextResponse.json(page)
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 502 })
    }
    return NextResponse.json({ error: 'Failed to reach Bitnob' }, { status: 502 })
  }
}
