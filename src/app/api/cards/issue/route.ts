import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { createCard, submitCardKyc, getCardKycStatus, BitnobApiError, BitnobCardCustomer } from '@/lib/bitnob'
import { resolveCardProgram, programSpec, ISSUABLE_PROGRAMS, type IssuableProgram } from '@/lib/card-program'

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()
  const {
    name, amount, currency, ownerId, cardBrand, contactlessPayment, customer,
    customerId, occupation, employmentStatus, accountPurpose, annualSalary,
    expectedMonthlyVolume, placeOfBirth, idFrontImage, idBackImage, cardProgram,
  } = body as {
    name?: string
    amount?: number
    currency?: string
    ownerId?: number | null
    cardBrand?: string
    contactlessPayment?: boolean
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

  if (!name || !amount || !currency) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const program = resolveCardProgram(cardProgram)
  if (!(ISSUABLE_PROGRAMS as readonly string[]).includes(program)) {
    return NextResponse.json(
      { error: `This card programme (${program}) cannot be issued from the admin panel` },
      { status: 400 },
    )
  }
  const spec = programSpec(program as IssuableProgram)

  const usd = Number(amount)
  if (!Number.isFinite(usd) || usd < spec.minOpeningUsd || usd > spec.maxOpeningUsd) {
    return NextResponse.json(
      { error: `Funding amount for ${spec.label} must be between $${spec.minOpeningUsd} and $${spec.maxOpeningUsd.toLocaleString()}` },
      { status: 400 },
    )
  }
  if (!customerId && !customer) {
    return NextResponse.json({ error: 'Missing customer or customerId' }, { status: 400 })
  }
  // Platinum/Premium only accept an already-verified customer_id — an inline customer object is refused.
  if (spec.requiresApprovedCustomerId && !customerId) {
    return NextResponse.json(
      { error: `${spec.label} requires a customer that has already passed KYC. Run KYC first, then issue with the customer ID.` },
      { status: 400 },
    )
  }

  try {
    let resolvedCustomerId = customerId

    if (!resolvedCustomerId) {
      const requiredCustomerFields: (keyof BitnobCardCustomer)[] = [
        'customer_type', 'first_name', 'last_name', 'email', 'phone_number', 'dial_code',
        'date_of_birth', 'id_type', 'id_number', 'line1', 'city', 'state', 'postal_code', 'country',
      ]
      for (const field of requiredCustomerFields) {
        if (!customer![field]) return NextResponse.json({ error: `Missing customer.${field}` }, { status: 400 })
      }
      if (!occupation || !employmentStatus || !accountPurpose || !annualSalary || !expectedMonthlyVolume) {
        return NextResponse.json({ error: 'Missing KYC fields' }, { status: 400 })
      }
      if (spec.individualOnly && customer!.customer_type !== 'individual') {
        return NextResponse.json(
          { error: `${spec.label} cards are available to individual customers only`, kyc_status: 'rejected' },
          { status: 400 },
        )
      }
      const needsDocumentImage = spec.requiresIdFrontImage && !['bvn', 'nin'].includes(customer!.id_type)
      if (needsDocumentImage && !idFrontImage) {
        return NextResponse.json({ error: 'An ID front photo is required for this card programme' }, { status: 400 })
      }

      const kyc = await submitCardKyc({
        customer: customer!,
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

      if (kyc.normalized_status !== 'approved') {
        return NextResponse.json({
          error: 'KYC not approved',
          kyc_status: kyc.normalized_status,
          customer_id: kyc.customer_id,
          verification_link: kyc.verification_link || kyc.completion_link || undefined,
        }, { status: 422 })
      }
      resolvedCustomerId = kyc.customer_id
    }

    const reference = `CARDADMIN_${Date.now()}`
    const card = await createCard({
      amount: Math.round(usd * 1_000_000),
      card_type: 'virtual',
      currency,
      name,
      reference,
      card_brand: cardBrand === 'visa' || cardBrand === 'mastercard' ? cardBrand : undefined,
      contactless_payment: contactlessPayment ?? false,
      customer_id: resolvedCustomerId,
      card_program: program,
    })

    const billing = card.billing_address || {}
    const billingAddr = JSON.stringify({
      line1: billing.line1 || '',
      line2: billing.line2 || '',
      line3: billing.line3 || '',
      city: billing.city || '',
      state: billing.state || '',
      postal_code: billing.postal_code || '',
      country: billing.country || '',
    })
    db.cards.create(
      card.masked_pan || `PENDING_${card.id}`,
      ownerId || null,
      card.display_amount || usd,
      `Issued via Bitnob (${reference})`,
      null,
      null,
      name,
      currency,
      billingAddr,
      'bitnob',
      card.id,
      program,
    )

    return NextResponse.json({ ok: true, card, card_program: program }, { status: 201 })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status >= 400 && err.status < 600 ? err.status : 502 })
    }
    return NextResponse.json({ error: 'Failed to issue card' }, { status: 502 })
  }
}

/** Poll a customer's KYC outcome — verification is asynchronous for most ID types. */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const customerId = searchParams.get('customerId')
  if (!customerId) return NextResponse.json({ error: 'Missing customerId' }, { status: 400 })

  const program = resolveCardProgram(searchParams.get('cardProgram'))
  try {
    const kyc = await getCardKycStatus(customerId, program)
    return NextResponse.json({ ok: true, kyc, card_program: program })
  } catch (err) {
    if (err instanceof BitnobApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status >= 400 && err.status < 600 ? err.status : 502 })
    }
    return NextResponse.json({ error: 'Failed to reach Bitnob' }, { status: 502 })
  }
}
