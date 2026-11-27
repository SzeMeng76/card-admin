'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { compressImageToBase64 } from '@/lib/image'

interface BitnobCard {
  id: string
  name: string
  masked_pan: string
  status: string
  created_status: string
  display_amount: number
  balance_currency: string
  card_brand: string
  available_actions: string[]
  owner_id: number | null
  owner_name: string | null
  failure_reason?: string
  created_at: string
  card_program?: string
  billing_address?: {
    line1?: string
    line2?: string
    city?: string
    state?: string
    postal_code?: string
    country?: string
  }
}

interface CardProgramSpec {
  id: string
  label: string
  minOpeningUsd: number
  maxOpeningUsd: number
  nonWithdrawableUsd: number
  requiresEncryptionKey: boolean
  usesSecureView: boolean
  individualOnly: boolean
  requiresApprovedCustomerId: boolean
  requiresIdFrontImage: boolean
  supportsOffline: boolean
}

interface CardSecureDetails {
  card_id: string
  card_number: string
  cvv: string
  expiry_month: string
  expiry_year: string
  name: string
  secure_view_url?: string
  secure_view_expires_at?: string
  balance_amount?: number
  balance_currency?: string
}

interface SecureDetailsResponse {
  details: CardSecureDetails
  decrypted: boolean
  secureViewOnly: boolean
}

interface CardTx {
  id: string
  type: string
  status: string
  display_amount: number
  currency: string
  description: string
  created_at: string
}

interface User {
  id: number
  username: string
}

interface CustomerOption {
  id: string
  first_name: string
  last_name: string
  email: string
  kyc_status: string
  customer_type: string
}

const ISSUE_FORM_DEFAULT = {
  ownerId: '', name: '', amount: '', customerType: 'individual', cardProgram: 'prepaid',
  customerMode: 'new' as 'new' | 'existing', existingCustomerId: '',
  firstName: '', lastName: '', email: '', phoneNumber: '', dialCode: '',
  dateOfBirth: '', idType: 'passport', idNumber: '',
  line1: '', city: '', state: '', postalCode: '', country: '',
  contactlessPayment: true,
  occupation: '', employmentStatus: 'employed', accountPurpose: '',
  annualSalary: '', expectedMonthlyVolume: '', placeOfBirth: '',
  idFrontImage: '',
}

const ID_TYPES_NO_IMAGE = new Set(['bvn', 'nin'])

const PROGRAM_FALLBACK: CardProgramSpec = {
  id: 'prepaid',
  label: 'Prepaid',
  minOpeningUsd: 2,
  maxOpeningUsd: 2500,
  nonWithdrawableUsd: 0,
  requiresEncryptionKey: false,
  usesSecureView: false,
  individualOnly: false,
  requiresApprovedCustomerId: false,
  requiresIdFrontImage: false,
  supportsOffline: true,
}

export default function BitnobCardsPage() {
  const t = useTranslations()
  const [cards, setCards] = useState<BitnobCard[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [programs, setPrograms] = useState<CardProgramSpec[]>([PROGRAM_FALLBACK])
  const [existingCustomers, setExistingCustomers] = useState<CustomerOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showIssue, setShowIssue] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [issueError, setIssueError] = useState('')
  const [issueForm, setIssueForm] = useState(ISSUE_FORM_DEFAULT)
  const [compressingImage, setCompressingImage] = useState(false)

  const [fundModal, setFundModal] = useState<BitnobCard | null>(null)
  const [fundAction, setFundAction] = useState<'fund' | 'withdraw'>('fund')
  const [fundAmount, setFundAmount] = useState('')
  const [funding, setFunding] = useState(false)
  const [fundError, setFundError] = useState('')

  const [txModal, setTxModal] = useState<BitnobCard | null>(null)
  const [txList, setTxList] = useState<CardTx[]>([])
  const [txLoading, setTxLoading] = useState(false)
  const [txError, setTxError] = useState('')

  const [detailsModal, setDetailsModal] = useState<BitnobCard | null>(null)
  const [secureDetails, setSecureDetails] = useState<CardSecureDetails | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [detailsError, setDetailsError] = useState('')
  const [showSensitive, setShowSensitive] = useState(false)
  const [secureViewOnly, setSecureViewOnly] = useState(false)
  const [detailsDecrypted, setDetailsDecrypted] = useState(false)

  const [terminateModal, setTerminateModal] = useState<BitnobCard | null>(null)
  const [terminateReason, setTerminateReason] = useState('')
  const [terminating, setTerminating] = useState(false)
  const [terminateError, setTerminateError] = useState('')

  const [limitsModal, setLimitsModal] = useState<BitnobCard | null>(null)
  const [limitForm, setLimitForm] = useState<Record<string, string>>({})
  const [savingLimits, setSavingLimits] = useState(false)
  const [limitsError, setLimitsError] = useState('')

  const [occupations, setOccupations] = useState<{ code: string; description?: string }[]>([])
  const [depositAddresses, setDepositAddresses] = useState<{ network: string; address: string }[]>([])
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupResult, setLookupResult] = useState<{ id: string; first_name: string; last_name: string; kyc_status: string } | null>(null)
  const [contactForm, setContactForm] = useState({ email: '', mobile: '' })
  const [contactSaving, setContactSaving] = useState(false)
  const [contactError, setContactError] = useState('')
  const [contactSaved, setContactSaved] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [cardsRes, usersRes, customersRes] = await Promise.all([
        fetch('/api/bitnob/cards'),
        fetch('/api/users'),
        fetch('/api/bitnob/customers?limit=100'),
      ])
      if (!cardsRes.ok) {
        const d = await cardsRes.json().catch(() => ({}))
        setError(d.error || 'Failed to load cards')
        return
      }
      const data = await cardsRes.json()
      setCards(data.cards)
      if (Array.isArray(data.programs) && data.programs.length > 0) setPrograms(data.programs)
      setUsers(await usersRes.json())
      if (customersRes.ok) {
        const customerData = await customersRes.json().catch(() => null)
        if (Array.isArray(customerData?.customers)) setExistingCustomers(customerData.customers)
      }
      // Occupation is a code list, not free text. Falls back to manual entry if unavailable.
      try {
        const metaRes = await fetch('/api/bitnob/kyc/metadata')
        if (metaRes.ok) {
          const meta = await metaRes.json()
          // occupation is a SOC code from this list, not free text.
          const options = (meta.occupations ?? [])
            .map((o: any) => ({ code: o.code || o.value || o.name, description: o.description || o.label }))
            .filter((o: { code: unknown }) => typeof o.code === 'string' && o.code.length > 0)
          setOccupations(options)
        }
      } catch {
        // Optional — the form still accepts a typed value.
      }
    } catch {
      setError('Failed to load cards')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function issueCard(e: React.FormEvent) {
    e.preventDefault()
    setIssuing(true)
    setIssueError('')
    try {
      const res = await fetch('/api/cards/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: issueForm.name,
          amount: Number(issueForm.amount),
          currency: 'USD',
          ownerId: issueForm.ownerId ? Number(issueForm.ownerId) : null,
          contactlessPayment: issueForm.contactlessPayment,
          cardProgram: issueForm.cardProgram,
          // Platinum/Premium only accept an already-approved customer_id; inline
          // customer objects are refused for those programmes.
          customerId: usingExistingCustomer ? issueForm.existingCustomerId : undefined,
          customer: usingExistingCustomer ? undefined : {
            customer_type: issueForm.customerType,
            first_name: issueForm.firstName,
            last_name: issueForm.lastName,
            email: issueForm.email,
            phone_number: issueForm.phoneNumber,
            dial_code: issueForm.dialCode,
            date_of_birth: issueForm.dateOfBirth,
            id_type: issueForm.idType,
            id_number: issueForm.idNumber,
            line1: issueForm.line1,
            city: issueForm.city,
            state: issueForm.state,
            postal_code: issueForm.postalCode,
            country: issueForm.country,
          },
          ...(usingExistingCustomer ? {} : {
            occupation: issueForm.occupation,
            employmentStatus: issueForm.employmentStatus,
            accountPurpose: issueForm.accountPurpose,
            annualSalary: issueForm.annualSalary,
            expectedMonthlyVolume: issueForm.expectedMonthlyVolume,
            placeOfBirth: issueForm.placeOfBirth || undefined,
            idFrontImage: ID_TYPES_NO_IMAGE.has(issueForm.idType) ? undefined : (issueForm.idFrontImage || undefined),
          }),
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        if (d.kyc_status === 'pending') {
          setIssueError(d.verification_link ? `${t('cards.kycPending')} — ${d.verification_link}` : t('cards.kycPending'))
        } else if (d.kyc_status === 'rejected') {
          setIssueError(t('cards.kycRejected'))
        } else {
          setIssueError(d.error || t('cards.issueFailed'))
        }
        return
      }
      setShowIssue(false)
      setIssueForm(ISSUE_FORM_DEFAULT)
      load()
    } catch {
      setIssueError(t('cards.issueFailed'))
    } finally {
      setIssuing(false)
    }
  }

  async function toggleStatus(card: BitnobCard) {
    const action = card.status === 'active' ? 'freeze' : 'unfreeze'
    const res = await fetch(`/api/bitnob/cards/${card.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      alert(d.error || 'Failed to update card status')
      return
    }
    load()
  }

  /**
   * Card KYC refuses a submission whose id_number or phone already belongs to a
   * customer under another email. Checking the email up front turns a dead-end
   * 400 into an offer to reuse the existing customer.
   */
  async function lookupCustomer() {
    const email = issueForm.email.trim()
    setLookupResult(null)
    if (!email) return
    setLookupLoading(true)
    try {
      const res = await fetch(`/api/bitnob/customers/lookup?email=${encodeURIComponent(email)}`)
      if (res.ok) {
        const data = await res.json()
        if (data?.customer?.id) {
          setLookupResult({
            id: data.customer.id,
            first_name: data.customer.first_name ?? '',
            last_name: data.customer.last_name ?? '',
            kyc_status: data.customer.kyc_status ?? 'unknown',
          })
        }
      }
    } catch {
      // Lookup is advisory only — never block the form on it.
    } finally {
      setLookupLoading(false)
    }
  }

  async function saveContact(e: React.FormEvent) {
    e.preventDefault()
    if (!detailsModal) return
    setContactSaving(true)
    setContactError('')
    setContactSaved(false)
    try {
      const res = await fetch(`/api/bitnob/cards/${detailsModal.id}/contact`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: contactForm.email || undefined,
          mobile: contactForm.mobile || undefined,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setContactError(d.error || t('bitnobCards.contactFailed'))
        return
      }
      setContactSaved(true)
    } catch {
      setContactError(t('bitnobCards.contactFailed'))
    } finally {
      setContactSaving(false)
    }
  }

  async function submitTerminate(e: React.FormEvent) {
    e.preventDefault()
    if (!terminateModal) return
    setTerminating(true)
    setTerminateError('')
    try {
      const res = await fetch(`/api/bitnob/cards/${terminateModal.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: terminateReason }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setTerminateError(d.error || t('bitnobCards.terminateFailed'))
        return
      }
      setTerminateModal(null)
      setTerminateReason('')
      load()
    } catch {
      setTerminateError(t('bitnobCards.terminateFailed'))
    } finally {
      setTerminating(false)
    }
  }

  async function submitLimits(e: React.FormEvent) {
    e.preventDefault()
    if (!limitsModal) return
    setSavingLimits(true)
    setLimitsError('')
    try {
      // The form is in whole USD; Bitnob takes micro-units.
      const limits: Record<string, number> = {}
      for (const [key, raw] of Object.entries(limitForm)) {
        if (!raw) continue
        const value = Number(raw)
        if (!Number.isFinite(value) || value < 0) {
          setLimitsError(t('bitnobCards.limitInvalid'))
          return
        }
        limits[key] = Math.round(value * 1_000_000)
      }
      if (Object.keys(limits).length === 0) {
        setLimitsError(t('bitnobCards.limitRequired'))
        return
      }
      const res = await fetch(`/api/bitnob/cards/${limitsModal.id}/spend-limits`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limits }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setLimitsError(d.error || t('bitnobCards.limitFailed'))
        return
      }
      setLimitsModal(null)
      setLimitForm({})
      load()
    } catch {
      setLimitsError(t('bitnobCards.limitFailed'))
    } finally {
      setSavingLimits(false)
    }
  }

  async function submitFund(e: React.FormEvent) {
    e.preventDefault()
    if (!fundModal) return
    setFunding(true)
    setFundError('')
    try {
      const res = await fetch(`/api/bitnob/cards/${fundModal.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: fundAction, amount: Number(fundAmount) }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setFundError(d.error || 'Failed')
        return
      }
      setFundModal(null)
      setFundAmount('')
      load()
    } catch {
      setFundError('Failed')
    } finally {
      setFunding(false)
    }
  }

  async function viewTx(card: BitnobCard) {
    setTxModal(card)
    setTxLoading(true)
    setTxError('')
    setTxList([])
    try {
      const res = await fetch(`/api/bitnob/cards/${card.id}/transactions?limit=50`)
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setTxError(d.error || t('cards.txLoadFailed'))
        return
      }
      const data = await res.json()
      setTxList(data.transactions)
    } catch {
      setTxError(t('cards.txLoadFailed'))
    } finally {
      setTxLoading(false)
    }
  }

  async function viewDetails(card: BitnobCard) {
    setDetailsModal(card)
    setDetailsLoading(true)
    setDetailsError('')
    setSecureDetails(null)
    setShowSensitive(false)
    setSecureViewOnly(false)
    setDetailsDecrypted(false)
    setDepositAddresses([])
    setContactForm({ email: '', mobile: '' })
    setContactError('')
    setContactSaved(false)
    // Collateral cards are funded by the cardholder sending stablecoins to a per-network address.
    if (card.card_program === 'collateral') {
      fetch(`/api/bitnob/cards/${card.id}/deposit-addresses`)
        .then(r => (r.ok ? r.json() : null))
        .then(d => { if (Array.isArray(d?.addresses)) setDepositAddresses(d.addresses) })
        .catch(() => {})
    }
    try {
      const res = await fetch(`/api/bitnob/cards/${card.id}`)
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setDetailsError(d.error || 'Failed to load card details')
        return
      }
      const data: SecureDetailsResponse = await res.json()
      setSecureDetails(data.details)
      setSecureViewOnly(data.secureViewOnly)
      setDetailsDecrypted(data.decrypted)
    } catch {
      setDetailsError('Failed to load card details')
    } finally {
      setDetailsLoading(false)
    }
  }

  const activeCards = cards.filter(c => c.created_status === 'completed')
  const failedCards = cards.filter(c => c.created_status === 'failed')
  const selectedProgram: CardProgramSpec =
    programs.find(p => p.id === issueForm.cardProgram) || PROGRAM_FALLBACK
  // Platinum/Premium cannot take an inline customer, so those programmes are forced onto
  // an existing KYC-approved customer regardless of the toggle.
  const usingExistingCustomer = selectedProgram.requiresApprovedCustomerId || issueForm.customerMode === 'existing'
  const eligibleCustomers = existingCustomers.filter(c =>
    c.kyc_status === 'approved' && (!selectedProgram.individualOnly || c.customer_type === 'individual'),
  )
  const showIdFrontImage = !ID_TYPES_NO_IMAGE.has(issueForm.idType)

  function programLabel(id?: string) {
    return programs.find(p => p.id === id)?.label || id || ''
  }

  // Bitnob returns pending | active | frozen | blocked | pending_termination | terminated | failed.
  function statusStyle(status: string) {
    switch (status) {
      case 'active':
        return 'bg-gradient-to-br from-green-50 to-emerald-50 text-green-700 border-green-100'
      case 'frozen':
        return 'bg-gradient-to-br from-blue-50 to-sky-50 text-blue-700 border-blue-100'
      case 'pending':
      case 'pending_termination':
        return 'bg-amber-50 text-amber-700 border-amber-100'
      case 'blocked':
        return 'bg-orange-50 text-orange-700 border-orange-100'
      case 'terminated':
      case 'failed':
        return 'bg-gradient-to-br from-red-50 to-rose-50 text-red-700 border-red-100'
      default:
        return 'bg-zinc-50 text-zinc-600 border-zinc-200'
    }
  }

  const isLive = (card: BitnobCard) => card.status === 'active' || card.status === 'frozen'

  const selectedWithdrawFloor = fundModal?.card_program
    ? (programs.find(p => p.id === fundModal.card_program)?.nonWithdrawableUsd ?? 0)
    : 0

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
        <h1 className="text-2xl font-bold text-zinc-900">{t('bitnobCards.title')}</h1>
        <Button onClick={() => setShowIssue(true)} className="w-full sm:w-auto">{t('cards.issueViaBitnob')}</Button>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2">{error}</div>}

      {/* Issue Card Modal */}
      {showIssue && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <h2 className="font-semibold mb-4">{t('cards.issueViaBitnob')}</h2>
            <form onSubmit={issueCard} className="space-y-3">
              {issueError && <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2">{issueError}</div>}
              <div className="space-y-1">
                <Label>{t('cards.owner')}</Label>
                <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={issueForm.ownerId} onChange={e => setIssueForm(f => ({ ...f, ownerId: e.target.value }))}>
                  <option value="">{t('cards.noOwner')}</option>
                  {users.filter((u: any) => u.role !== 'admin').map((u: any) => <option key={u.id} value={u.id}>{u.username}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cardProgram')}</Label>
                <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={issueForm.cardProgram} onChange={e => setIssueForm(f => ({ ...f, cardProgram: e.target.value }))}>
                  {programs.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
                {selectedProgram.id !== 'prepaid' && (
                  <p className="text-xs text-zinc-400">{t('bitnobCards.platinumHint')}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cardholderName')}</Label>
                <Input value={issueForm.name} onChange={e => setIssueForm(f => ({ ...f, name: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.fundingAmount')}</Label>
                <Input type="number" min={selectedProgram.minOpeningUsd} max={selectedProgram.maxOpeningUsd} step="0.01" value={issueForm.amount} onChange={e => setIssueForm(f => ({ ...f, amount: e.target.value }))} required />
                <p className="text-xs text-zinc-400">
                  {t('cards.fundingAmountHintDynamic', { min: selectedProgram.minOpeningUsd, max: selectedProgram.maxOpeningUsd.toLocaleString() })}
                </p>
                {selectedProgram.nonWithdrawableUsd > 0 && (
                  <p className="text-xs text-amber-600">{t('bitnobCards.preloadedBalanceHint', { amount: selectedProgram.nonWithdrawableUsd })}</p>
                )}
              </div>
              <div className="flex items-center gap-2 py-2">
                <input
                  type="checkbox"
                  id="contactlessPayment"
                  checked={issueForm.contactlessPayment}
                  onChange={e => setIssueForm(f => ({ ...f, contactlessPayment: e.target.checked }))}
                  className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
                />
                <Label htmlFor="contactlessPayment" className="cursor-pointer font-normal">{t('cards.contactlessPayment')}</Label>
              </div>
              <div className="pt-2 border-t border-zinc-100" />
              {!selectedProgram.requiresApprovedCustomerId && (
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant={issueForm.customerMode === 'new' ? 'default' : 'outline'} onClick={() => setIssueForm(f => ({ ...f, customerMode: 'new' }))}>{t('bitnobCards.newCustomer')}</Button>
                  <Button type="button" size="sm" variant={issueForm.customerMode === 'existing' ? 'default' : 'outline'} onClick={() => setIssueForm(f => ({ ...f, customerMode: 'existing' }))}>{t('bitnobCards.existingCustomer')}</Button>
                </div>
              )}
              {selectedProgram.requiresApprovedCustomerId && (
                <div className="rounded-lg bg-violet-50 border border-violet-100 text-violet-700 text-xs px-3 py-2">
                  {t('bitnobCards.existingCustomerRequired', { program: selectedProgram.label })}
                </div>
              )}
              {usingExistingCustomer ? (
                <div className="space-y-1">
                  <Label>{t('bitnobCards.kycApprovedCustomer')}</Label>
                  <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono" value={issueForm.existingCustomerId} onChange={e => setIssueForm(f => ({ ...f, existingCustomerId: e.target.value }))} required>
                    <option value="">—</option>
                    {eligibleCustomers.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.first_name} {c.last_name} · {c.email} · {c.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                  {eligibleCustomers.length === 0 && (
                    <p className="text-xs text-amber-600">{t('bitnobCards.noEligibleCustomers')}</p>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>{t('cards.customerType')}</Label>
                      <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={issueForm.customerType} onChange={e => setIssueForm(f => ({ ...f, customerType: e.target.value }))}>
                        <option value="individual">{t('cards.individual')}</option>
                        <option value="business">{t('cards.business')}</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>{t('cards.idType')}</Label>
                      <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={issueForm.idType} onChange={e => setIssueForm(f => ({ ...f, idType: e.target.value }))}>
                        <option value="passport">{t('cards.passport')}</option>
                        <option value="national_id">{t('cards.nationalId')}</option>
                        <option value="drivers_license">{t('cards.driversLicense')}</option>
                        <option value="bvn">{t('cards.bvn')}</option>
                        <option value="nin">{t('cards.nin')}</option>
                        <option value="vnin">{t('cards.vnin')}</option>
                        <option value="voters_card">{t('cards.votersCard')}</option>
                        <option value="ghana_card">{t('cards.ghanaCard')}</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1"><Label>{t('cards.firstName')}</Label><Input value={issueForm.firstName} onChange={e => setIssueForm(f => ({ ...f, firstName: e.target.value }))} required /></div>
                    <div className="space-y-1"><Label>{t('cards.lastName')}</Label><Input value={issueForm.lastName} onChange={e => setIssueForm(f => ({ ...f, lastName: e.target.value }))} required /></div>
                  </div>
                  <div className="space-y-1">
                    <Label>{t('cards.email')}</Label>
                    <Input
                      type="email"
                      value={issueForm.email}
                      onChange={e => { setIssueForm(f => ({ ...f, email: e.target.value })); setLookupResult(null) }}
                      onBlur={lookupCustomer}
                      required
                    />
                    {lookupLoading && <p className="text-xs text-zinc-400">{t('common.loading')}</p>}
                    {lookupResult && (
                      <div className="rounded-lg bg-sky-50 border border-sky-100 text-sky-800 text-xs px-3 py-2 space-y-1">
                        <p>
                          {t('bitnobCards.customerFound', {
                            name: `${lookupResult.first_name} ${lookupResult.last_name}`.trim(),
                            status: lookupResult.kyc_status,
                          })}
                        </p>
                        <button
                          type="button"
                          className="underline font-medium"
                          onClick={() => {
                            setIssueForm(f => ({ ...f, customerMode: 'existing', existingCustomerId: lookupResult.id }))
                            setLookupResult(null)
                          }}
                        >
                          {t('bitnobCards.useExistingCustomer')}
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1"><Label>{t('cards.dialCode')}</Label><Input placeholder="+60" value={issueForm.dialCode} onChange={e => setIssueForm(f => ({ ...f, dialCode: e.target.value }))} required /></div>
                    <div className="space-y-1"><Label>{t('cards.phoneNumber')}</Label><Input value={issueForm.phoneNumber} onChange={e => setIssueForm(f => ({ ...f, phoneNumber: e.target.value }))} required /></div>
                  </div>
                  <div className="space-y-1"><Label>{t('cards.dateOfBirth')}</Label><Input type="date" value={issueForm.dateOfBirth} onChange={e => setIssueForm(f => ({ ...f, dateOfBirth: e.target.value }))} required /></div>
                  <div className="space-y-1"><Label>{t('cards.idNumber')}</Label><Input value={issueForm.idNumber} onChange={e => setIssueForm(f => ({ ...f, idNumber: e.target.value }))} required /></div>
                  {showIdFrontImage && (
                    <div className="space-y-1">
                      <Label>{t('cards.idFrontImage')}</Label>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm file:mr-2 file:rounded file:border-0 file:bg-zinc-100 file:px-2 file:py-1"
                        onChange={async e => {
                          const file = e.target.files?.[0]
                          if (!file) return
                          setCompressingImage(true)
                          try {
                            const base64 = await compressImageToBase64(file)
                            setIssueForm(f => ({ ...f, idFrontImage: base64 }))
                          } finally {
                            setCompressingImage(false)
                          }
                        }}
                        required
                      />
                      {compressingImage && <p className="text-xs text-zinc-400">{t('cards.compressingImage')}</p>}
                    </div>
                  )}
                  <div className="space-y-1"><Label>{t('cards.addressLine1')}</Label><Input value={issueForm.line1} onChange={e => setIssueForm(f => ({ ...f, line1: e.target.value }))} required /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1"><Label>{t('cards.city')}</Label><Input value={issueForm.city} onChange={e => setIssueForm(f => ({ ...f, city: e.target.value }))} required /></div>
                    <div className="space-y-1"><Label>{t('cards.state')}</Label><Input value={issueForm.state} onChange={e => setIssueForm(f => ({ ...f, state: e.target.value }))} required /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1"><Label>{t('cards.postalCode')}</Label><Input value={issueForm.postalCode} onChange={e => setIssueForm(f => ({ ...f, postalCode: e.target.value }))} required /></div>
                    <div className="space-y-1"><Label>{t('cards.country')}</Label><Input placeholder="MYS" maxLength={3} value={issueForm.country} onChange={e => setIssueForm(f => ({ ...f, country: e.target.value.toUpperCase() }))} required /></div>
                  </div>
                  <div className="pt-2 border-t border-zinc-100" />
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>{t('cards.occupation')}</Label>
                      {occupations.length > 0 ? (
                        <select
                          className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
                          value={issueForm.occupation}
                          onChange={e => setIssueForm(f => ({ ...f, occupation: e.target.value }))}
                          required
                        >
                          <option value="">—</option>
                          {occupations.map(o => (
                            <option key={o.code} value={o.code}>
                              {o.description ? `${o.code} — ${o.description}` : o.code}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <>
                          <Input placeholder="e.g. 15-1132" value={issueForm.occupation} onChange={e => setIssueForm(f => ({ ...f, occupation: e.target.value }))} required />
                          <p className="text-xs text-amber-600">{t('cards.occupationCodeHint')}</p>
                        </>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label>{t('cards.employmentStatus')}</Label>
                      <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={issueForm.employmentStatus} onChange={e => setIssueForm(f => ({ ...f, employmentStatus: e.target.value }))}>
                        <option value="employed">{t('cards.employed')}</option>
                        <option value="self_employed">{t('cards.selfEmployed')}</option>
                        <option value="unemployed">{t('cards.unemployed')}</option>
                        <option value="retired">{t('cards.retired')}</option>
                        <option value="student">{t('cards.student')}</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1"><Label>{t('cards.accountPurpose')}</Label><Input value={issueForm.accountPurpose} onChange={e => setIssueForm(f => ({ ...f, accountPurpose: e.target.value }))} required /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1"><Label>{t('cards.annualSalary')}</Label><Input type="number" min="0" value={issueForm.annualSalary} onChange={e => setIssueForm(f => ({ ...f, annualSalary: e.target.value }))} required /></div>
                    <div className="space-y-1"><Label>{t('cards.expectedMonthlyVolume')}</Label><Input type="number" min="0" value={issueForm.expectedMonthlyVolume} onChange={e => setIssueForm(f => ({ ...f, expectedMonthlyVolume: e.target.value }))} required /></div>
                  </div>
                  <div className="space-y-1"><Label>{t('cards.placeOfBirth')}</Label><Input value={issueForm.placeOfBirth} onChange={e => setIssueForm(f => ({ ...f, placeOfBirth: e.target.value }))} /></div>
                </>
              )}
              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={issuing || compressingImage}>{issuing ? t('cards.issuing') : t('cards.issueCard')}</Button>
                <Button type="button" variant="outline" onClick={() => { setShowIssue(false); setIssueError('') }}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fund Modal */}
      {fundModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="font-semibold mb-1">{fundModal.name}</h2>
            <p className="text-sm text-zinc-500 mb-4 font-mono">{fundModal.masked_pan} — ${fundModal.display_amount} {fundModal.balance_currency}</p>
            <div className="flex gap-2 mb-4">
              <Button size="sm" variant={fundAction === 'fund' ? 'default' : 'outline'} onClick={() => setFundAction('fund')}>{t('cards.topup')}</Button>
              <Button size="sm" variant={fundAction === 'withdraw' ? 'destructive' : 'outline'} onClick={() => setFundAction('withdraw')}>{t('cards.deduct')}</Button>
            </div>
            {fundModal.card_program && fundModal.card_program !== 'prepaid' && (
              <p className="text-xs text-zinc-500 mb-3">
                {programLabel(fundModal.card_program)}
                {fundAction === 'withdraw' && selectedWithdrawFloor > 0 && ` — ${t('bitnobCards.withdrawFloorHint', { amount: selectedWithdrawFloor })}`}
              </p>
            )}
            {fundError && <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 mb-3">{fundError}</div>}
            <form onSubmit={submitFund} className="space-y-3">
              <div className="space-y-1">
                <Label>{t('cards.amount')} (USD)</Label>
                <Input
                  type="number"
                  min="0.01"
                  max={fundAction === 'withdraw' && selectedWithdrawFloor > 0 ? Math.max(0.01, fundModal.display_amount - selectedWithdrawFloor) : undefined}
                  step="0.01"
                  value={fundAmount}
                  onChange={e => setFundAmount(e.target.value)}
                  required
                />
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={funding}>{funding ? '...' : t('common.confirm')}</Button>
                <Button type="button" variant="outline" onClick={() => { setFundModal(null); setFundAmount(''); setFundError('') }}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transactions Modal */}
      {txModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-2xl shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <h2 className="font-semibold mb-1">{t('cards.viewTx')} — <span className="font-mono text-sm">{txModal.masked_pan}</span></h2>
            <p className="text-sm text-zinc-500 mb-4">{txModal.name}</p>
            {txLoading ? (
              <div className="py-12 text-center text-zinc-400 text-sm">{t('common.loading')}</div>
            ) : txError ? (
              <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2">{txError}</div>
            ) : txList.length === 0 ? (
              <div className="py-12 text-center text-zinc-400 text-sm">{t('wallet.noTransactions')}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-zinc-50 border-b border-zinc-200">
                    <tr>
                      {[t('wallet.txType'), t('wallet.txAmount'), t('common.status'), t('common.note'), t('common.createdAt')].map(h => (
                        <th key={h} className="text-left px-3 py-2 text-zinc-500 font-medium text-xs whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {txList.map(tx => (
                      <tr key={tx.id} className="hover:bg-zinc-50">
                        <td className="px-3 py-2 text-zinc-600 text-xs capitalize">{tx.type}</td>
                        <td className="px-3 py-2 font-medium text-xs">${tx.display_amount} {tx.currency}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${tx.status === 'completed' ? 'bg-green-50 text-green-700 border-green-100' : tx.status === 'failed' ? 'bg-red-50 text-red-700 border-red-100' : 'bg-amber-50 text-amber-700 border-amber-100'}`}>{tx.status}</span>
                        </td>
                        <td className="px-3 py-2 text-zinc-400 text-xs">{tx.description || '—'}</td>
                        <td className="px-3 py-2 text-zinc-400 text-xs whitespace-nowrap">{new Date(tx.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setTxModal(null)}>{t('common.cancel')}</Button>
            </div>
          </div>
        </div>
      )}

      {/* Card Details Modal */}
      {detailsModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="font-semibold mb-1">{t('bitnobCards.cardDetails')}</h2>
            <p className="text-sm text-zinc-500 mb-4">{detailsModal.name}</p>
            {detailsLoading ? (
              <div className="py-8 text-center text-zinc-400 text-sm">{t('common.loading')}</div>
            ) : detailsError ? (
              <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2">{detailsError}</div>
            ) : secureDetails ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-zinc-500 mb-1">{t('cards.cardNumber')}</p>
                  <p className="font-mono text-sm tracking-widest">
                    {secureViewOnly
                      ? detailsModal.masked_pan
                      : showSensitive && secureDetails.card_number
                        ? secureDetails.card_number.replace(/(.{4})(?=.)/g, '$1 ')
                        : detailsModal.masked_pan}
                  </p>
                </div>
                <div className="flex gap-6">
                  <div>
                    <p className="text-xs text-zinc-500 mb-1">{t('cards.expiresAt')}</p>
                    <p className="font-mono text-sm">
                      {secureViewOnly ? '**/**' : showSensitive && secureDetails.expiry_month ? `${secureDetails.expiry_month}/${secureDetails.expiry_year}` : '**/**'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500 mb-1">{t('cards.cvc')}</p>
                    <p className="font-mono text-sm">{!secureViewOnly && showSensitive && secureDetails.cvv ? secureDetails.cvv : '***'}</p>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-zinc-500 mb-1">{t('cards.cardholder')}</p>
                  <p className="text-sm">{secureDetails.name}</p>
                </div>
                {detailsModal.billing_address && (
                  <div>
                    <p className="text-xs text-zinc-500 mb-1">{t('cards.billingAddress')}</p>
                    <p className="text-sm text-zinc-700">
                      {[
                        detailsModal.billing_address.line1,
                        detailsModal.billing_address.line2,
                        detailsModal.billing_address.city,
                        detailsModal.billing_address.state,
                        detailsModal.billing_address.postal_code,
                        detailsModal.billing_address.country,
                      ].filter(Boolean).join(', ')}
                    </p>
                  </div>
                )}
                {secureViewOnly && secureDetails.secure_view_url && (
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-3 space-y-2">
                    <p className="text-xs text-zinc-600">{t('bitnobCards.secureViewHint')}</p>
                    <a
                      href={secureDetails.secure_view_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
                    >
                      {t('bitnobCards.openSecureView')}
                    </a>
                    {secureDetails.secure_view_expires_at && (
                      <p className="text-xs text-zinc-400">
                        {t('bitnobCards.secureViewExpires', { time: new Date(secureDetails.secure_view_expires_at).toLocaleTimeString() })}
                      </p>
                    )}
                  </div>
                )}
                {!showSensitive && !secureViewOnly && (
                  <div className="rounded-lg bg-amber-50 border border-amber-100 text-amber-700 text-xs px-3 py-2">
                    {t('bitnobCards.sensitiveWarning')}
                  </div>
                )}
                {detailsDecrypted && (
                  <p className="text-xs text-emerald-600">{t('bitnobCards.decryptedNotice')}</p>
                )}
                {depositAddresses.length > 0 && (
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-3 space-y-2">
                    <p className="text-xs text-zinc-600">{t('bitnobCards.depositAddressHint')}</p>
                    {depositAddresses.map(d => (
                      <div key={d.network + d.address} className="text-xs">
                        <span className="text-zinc-500 uppercase">{d.network}</span>
                        <p className="font-mono break-all text-zinc-800">{d.address}</p>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={saveContact} className="rounded-lg border border-zinc-200 px-3 py-3 space-y-2">
                  <p className="text-xs text-zinc-600">{t('bitnobCards.contactHint')}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">{t('cards.email')}</Label>
                      <Input
                        type="email"
                        value={contactForm.email}
                        onChange={e => { setContactForm(f => ({ ...f, email: e.target.value })); setContactSaved(false) }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{t('bitnobCards.mobile')}</Label>
                      <Input
                        value={contactForm.mobile}
                        onChange={e => { setContactForm(f => ({ ...f, mobile: e.target.value })); setContactSaved(false) }}
                      />
                    </div>
                  </div>
                  {contactError && <p className="text-xs text-red-600">{contactError}</p>}
                  {contactSaved && <p className="text-xs text-emerald-600">{t('bitnobCards.contactSaved')}</p>}
                  <Button type="submit" size="sm" variant="outline" disabled={contactSaving}>
                    {contactSaving ? '...' : t('bitnobCards.saveContact')}
                  </Button>
                </form>
                <div className="flex gap-2 pt-2">
                  {!secureViewOnly && (
                    <Button size="sm" variant={showSensitive ? 'destructive' : 'default'} onClick={() => setShowSensitive(v => !v)}>
                      {showSensitive ? t('bitnobCards.hideDetails') : t('bitnobCards.showDetails')}
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={() => { setDetailsModal(null); setShowSensitive(false); setSecureViewOnly(false); setDetailsDecrypted(false) }}>{t('common.cancel')}</Button>
                </div>
              </div>
            ) : null}
            {!detailsLoading && !secureDetails && !detailsError && (
              <Button type="button" variant="outline" onClick={() => { setDetailsModal(null) }}>{t('common.cancel')}</Button>
            )}
          </div>
        </div>
      )}

      {/* Terminate Modal */}
      {terminateModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="font-semibold mb-1">{t('bitnobCards.terminate')}</h2>
            <p className="text-sm text-zinc-500 mb-4 font-mono">{terminateModal.masked_pan} — ${terminateModal.display_amount} {terminateModal.balance_currency}</p>
            <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs px-3 py-2 mb-4">
              {t('bitnobCards.terminateWarning')}
            </div>
            {terminateError && <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 mb-3">{terminateError}</div>}
            <form onSubmit={submitTerminate} className="space-y-3">
              <div className="space-y-1">
                <Label>{t('bitnobCards.terminateReason')}</Label>
                <Input value={terminateReason} onChange={e => setTerminateReason(e.target.value)} placeholder="provider outage" />
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="submit" variant="destructive" disabled={terminating}>{terminating ? '...' : t('bitnobCards.terminate')}</Button>
                <Button type="button" variant="outline" onClick={() => { setTerminateModal(null); setTerminateError('') }}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Spend Limits Modal */}
      {limitsModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <h2 className="font-semibold mb-1">{t('bitnobCards.spendLimits')}</h2>
            <p className="text-sm text-zinc-500 mb-4 font-mono">{limitsModal.masked_pan}</p>
            <p className="text-xs text-zinc-400 mb-4">{t('bitnobCards.spendLimitsHint')}</p>
            {limitsError && <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 mb-3">{limitsError}</div>}
            <form onSubmit={submitLimits} className="space-y-3">
              {([
                ['daily_limit', t('bitnobCards.limitDaily')],
                ['weekly_limit', t('bitnobCards.limitWeekly')],
                ['monthly_limit', t('bitnobCards.limitMonthly')],
                ['yearly_limit', t('bitnobCards.limitYearly')],
                ['all_time_limit', t('bitnobCards.limitAllTime')],
                ['transaction_limit', t('bitnobCards.limitTransaction')],
              ] as [string, string][]).map(([key, label]) => (
                <div className="space-y-1" key={key}>
                  <Label>{label}</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={limitForm[key] ?? ''}
                    onChange={e => setLimitForm(f => ({ ...f, [key]: e.target.value }))}
                  />
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={savingLimits}>{savingLimits ? '...' : t('common.confirm')}</Button>
                <Button type="button" variant="outline" onClick={() => { setLimitsModal(null); setLimitsError('') }}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl shadow-md py-16 text-center text-zinc-400 text-sm">{t('common.loading')}</div>
      ) : (
        <>
          {activeCards.length === 0 && failedCards.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-md py-16 text-center text-zinc-400 text-sm">{t('cards.noResults')}</div>
          ) : (
            <>
              {activeCards.length > 0 && (
                <>
                  <h2 className="text-sm font-semibold text-zinc-500 mb-3">{t('bitnobCards.activeCards')} ({activeCards.length})</h2>
                  <div className="hidden sm:block bg-white rounded-2xl shadow-md overflow-hidden overflow-x-auto mb-6">
                    <table className="w-full text-sm">
                      <thead className="bg-zinc-50 border-b border-zinc-200">
                        <tr>
                          {[t('cards.cardNumber'), t('cards.cardholder'), t('cards.balance'), t('common.status'), t('cards.owner'), t('common.actions')].map(h => (
                            <th key={h} className="text-left px-4 py-3 text-zinc-500 font-medium text-xs whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {activeCards.map(card => (
                          <tr key={card.id} className="hover:bg-zinc-50">
                            <td className="px-4 py-3 font-mono text-xs">
                              {card.masked_pan || '—'}
                              {card.card_program && card.card_program !== 'prepaid' && (
                                <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-violet-50 text-violet-700 border border-violet-100">
                                  {programLabel(card.card_program)}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-zinc-600 text-xs">{card.name}</td>
                            <td className="px-4 py-3 font-medium text-xs">${card.display_amount} {card.balance_currency}</td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${statusStyle(card.status)}`}>
                                {card.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-zinc-400 text-xs">{card.owner_name || <span className="text-zinc-300">{t('cards.noOwner')}</span>}</td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {card.available_actions?.includes('FUND') && (
                                  <Button size="sm" variant="outline" onClick={() => { setFundModal(card); setFundAction('fund') }}>{t('cards.topup')}</Button>
                                )}
                                <Button size="sm" variant="outline" onClick={() => viewTx(card)}>{t('cards.viewTx')}</Button>
                                <Button size="sm" variant="outline" onClick={() => viewDetails(card)}>{t('bitnobCards.cardDetails')}</Button>
                                {isLive(card) && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setLimitsModal(card)
                                      setLimitForm({})
                                      setLimitsError('')
                                    }}
                                  >
                                    {t('bitnobCards.spendLimits')}
                                  </Button>
                                )}
                                {card.available_actions?.includes('FREEZE') || card.available_actions?.includes('UNFREEZE') || card.status === 'frozen' ? (
                                  <Button size="sm" variant="outline" onClick={() => toggleStatus(card)}>
                                    {card.status === 'active' ? t('cards.freeze') : t('cards.unfreeze')}
                                  </Button>
                                ) : null}
                                {isLive(card) && (
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => {
                                      setTerminateModal(card)
                                      setTerminateReason('')
                                      setTerminateError('')
                                    }}
                                  >
                                    {t('bitnobCards.terminate')}
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="sm:hidden space-y-3 mb-6">
                    {activeCards.map(card => (
                      <div key={card.id} className="bg-white rounded-2xl shadow-md p-5">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <p className="font-mono text-xs">
                              {card.masked_pan || '—'}
                              {card.card_program && card.card_program !== 'prepaid' && (
                                <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-violet-50 text-violet-700 border border-violet-100">
                                  {programLabel(card.card_program)}
                                </span>
                              )}
                            </p>
                            <p className="text-sm font-medium mt-0.5">{card.name}</p>
                          </div>
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${statusStyle(card.status)}`}>{card.status.replace(/_/g, ' ')}</span>
                        </div>
                        <p className="text-lg font-bold mb-2">${card.display_amount} <span className="text-zinc-400 text-xs font-normal">{card.balance_currency}</span></p>
                        <p className="text-xs text-zinc-500 mb-3">{t('cards.owner')}: <span className="text-zinc-700">{card.owner_name || t('cards.noOwner')}</span></p>
                        <div className="flex flex-wrap gap-1">
                          {card.available_actions?.includes('FUND') && <Button size="sm" variant="outline" onClick={() => { setFundModal(card); setFundAction('fund') }}>{t('cards.topup')}</Button>}
                          <Button size="sm" variant="outline" onClick={() => viewTx(card)}>{t('cards.viewTx')}</Button>
                          <Button size="sm" variant="outline" onClick={() => viewDetails(card)}>{t('bitnobCards.cardDetails')}</Button>
                          {isLive(card) && (
                            <Button size="sm" variant="outline" onClick={() => { setLimitsModal(card); setLimitForm({}); setLimitsError('') }}>{t('bitnobCards.spendLimits')}</Button>
                          )}
                          {(card.available_actions?.includes('FREEZE') || card.status === 'frozen') && (
                            <Button size="sm" variant="outline" onClick={() => toggleStatus(card)}>{card.status === 'active' ? t('cards.freeze') : t('cards.unfreeze')}</Button>
                          )}
                          {isLive(card) && (
                            <Button size="sm" variant="destructive" onClick={() => { setTerminateModal(card); setTerminateReason(''); setTerminateError('') }}>{t('bitnobCards.terminate')}</Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {failedCards.length > 0 && (
                <>
                  <h2 className="text-sm font-semibold text-zinc-500 mb-3">{t('bitnobCards.failedCards')} ({failedCards.length})</h2>
                  <div className="bg-white rounded-2xl shadow-md overflow-hidden overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-zinc-50 border-b border-zinc-200">
                        <tr>
                          {[t('cards.cardholder'), t('common.createdAt'), t('bitnobCards.failureReason')].map(h => (
                            <th key={h} className="text-left px-4 py-3 text-zinc-500 font-medium text-xs whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {failedCards.map(card => (
                          <tr key={card.id} className="hover:bg-zinc-50 opacity-60">
                            <td className="px-4 py-3 text-zinc-600 text-xs">{card.name}</td>
                            <td className="px-4 py-3 text-zinc-400 text-xs whitespace-nowrap">{new Date(card.created_at).toLocaleString()}</td>
                            <td className="px-4 py-3 text-red-500 text-xs">{card.failure_reason || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
