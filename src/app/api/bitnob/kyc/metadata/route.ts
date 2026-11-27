import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { listKycOccupations, listKycIndustries, BitnobApiError } from '@/lib/bitnob'

/**
 * The accepted code lists for card KYC and corporate KYB.
 *
 * `occupation` and `entity.industry` are documented as codes, not free text —
 * this endpoint feeds the dropdowns so submissions are not rejected.
 */
export async function GET() {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const [occupations, industries] = await Promise.all([
    listKycOccupations().catch((err: unknown) => {
      if (err instanceof BitnobApiError && err.status === 404) return []
      throw err
    }),
    listKycIndustries().catch((err: unknown) => {
      if (err instanceof BitnobApiError && err.status === 404) return []
      throw err
    }),
  ])

  return NextResponse.json({ occupations, industries })
}
