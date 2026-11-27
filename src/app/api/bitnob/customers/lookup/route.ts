import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { findKycCustomerByEmail, BitnobApiError } from '@/lib/bitnob'

/**
 * Looks up an existing card-KYC customer by email.
 *
 * Card KYC refuses a submission whose id_number or phone number already belongs
 * to a customer under a different email (400 VALIDATION_ERROR), naming that
 * customer in the detail. Checking first lets the UI offer "use the existing
 * customer" instead of surfacing a dead end.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const email = new URL(request.url).searchParams.get('email')
  if (!email) return NextResponse.json({ error: 'Missing email' }, { status: 400 })

  try {
    return NextResponse.json({ customer: await findKycCustomerByEmail(email) })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, customer: null },
        { status: err.status === 404 ? 404 : 502 },
      )
    }
    return NextResponse.json({ error: 'Failed to reach Bitnob', customer: null }, { status: 502 })
  }
}
