import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getCustomers, submitCardKyc, BitnobApiError, BitnobCardCustomer } from '@/lib/bitnob'
import { resolveCardProgram } from '@/lib/card-program'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  try {
    const page = await getCustomers({
      cursor: searchParams.get('cursor') || undefined,
      offset: searchParams.get('offset') ? Number(searchParams.get('offset')) : undefined,
      limit: searchParams.get('limit') ? Number(searchParams.get('limit')) : 100,
    })
    return NextResponse.json(page)
  } catch (err) {
    const message = err instanceof BitnobApiError ? err.message : 'Failed to reach Bitnob'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()
  const {
    customer, customerId, occupation, employmentStatus, accountPurpose, annualSalary,
    expectedMonthlyVolume, placeOfBirth, idFrontImage, idBackImage, cardProgram,
  } = body as {
    customer?: BitnobCardCustomer
    customerId?: string
    occupation?: string
    employmentStatus?: string
    accountPurpose?: string
    annualSalary?: string
    expectedMonthlyVolume?: string
    placeOfBirth?: string
    idFrontImage?: string
    idBackImage?: string
    cardProgram?: string
  }

  // Either a fresh identity, or an existing customer to verify on another programme.
  if (!customer && !customerId) {
    return NextResponse.json({ error: 'Missing customer or customerId' }, { status: 400 })
  }
  if (customer) {
    const requiredCustomerFields: (keyof BitnobCardCustomer)[] = [
      'customer_type', 'first_name', 'last_name', 'email', 'phone_number', 'dial_code',
      'date_of_birth', 'id_type', 'id_number', 'line1', 'city', 'state', 'postal_code', 'country',
    ]
    for (const field of requiredCustomerFields) {
      if (!customer[field]) return NextResponse.json({ error: `Missing customer.${field}` }, { status: 400 })
    }
  }
  if (!occupation || !employmentStatus || !accountPurpose || !annualSalary || !expectedMonthlyVolume) {
    return NextResponse.json({ error: 'Missing KYC fields' }, { status: 400 })
  }

  const program = resolveCardProgram(cardProgram)

  try {
    const kyc = await submitCardKyc({
      customer: customerId ? undefined : customer,
      customer_id: customerId || undefined,
      occupation,
      employment_status: employmentStatus as 'employed' | 'self_employed' | 'unemployed' | 'retired' | 'student',
      account_purpose: accountPurpose,
      annual_salary: annualSalary,
      expected_monthly_volume: expectedMonthlyVolume,
      place_of_birth: placeOfBirth || undefined,
      terms_of_service_accepted: true,
      id_front_image: idFrontImage || undefined,
      id_back_image: idBackImage || undefined,
      card_program: program,
    })
    return NextResponse.json({ ok: true, kyc, card_program: program }, { status: 201 })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status >= 400 && err.status < 600 ? err.status : 502 })
    }
    return NextResponse.json({ error: 'Failed to reach Bitnob' }, { status: 502 })
  }
}
