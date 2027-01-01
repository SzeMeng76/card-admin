'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { compressImageToBase64 } from '@/lib/image'
import DataTable from '@/components/data-table'
import Modal from '@/components/modal'
import PageHeader from '@/components/page-header'

const selectFullClass =
  'flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring'
import { CARD_PROGRAMS, ISSUABLE_PROGRAMS, programSpec } from '@/lib/card-program'

interface BitnobCustomer {
  id: string
  customer_type: string
  first_name: string
  last_name: string
  email: string
  phone_number: string
  dial_code: string
  id_type: string
  id_number: string
  city: string
  country: string
  is_active: boolean
  kyc_status: string
  created_at: string
}

interface User {
  id: number
  username: string
}

const ISSUE_FORM_DEFAULT = {
  ownerId: '', name: '', amount: '', contactlessPayment: true, cardProgram: 'prepaid',
}

const ADD_CUSTOMER_FORM_DEFAULT = {
  customerType: 'individual',
  firstName: '', lastName: '', email: '', phoneNumber: '', dialCode: '',
  dateOfBirth: '', idType: 'passport', idNumber: '',
  line1: '', city: '', state: '', postalCode: '', country: '',
  occupation: '', employmentStatus: 'employed', accountPurpose: '',
  annualSalary: '', expectedMonthlyVolume: '', placeOfBirth: '',
  idFrontImage: '',
}

const ID_TYPES_NO_IMAGE = new Set(['bvn', 'nin'])

const KYC_STATUS_LABEL_KEYS: Record<string, string> = {
  none: 'bitnobCustomers.kycNone',
  initiated: 'bitnobCustomers.kycInitiated',
  pending: 'bitnobCustomers.kycPending',
  approved: 'bitnobCustomers.kycApproved',
  rejected: 'bitnobCustomers.kycRejected',
}

export default function BitnobCustomersPage() {
  const t = useTranslations()
  const [customers, setCustomers] = useState<BitnobCustomer[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const pageSize = 50

  const [issueTarget, setIssueTarget] = useState<BitnobCustomer | null>(null)
  const [issuing, setIssuing] = useState(false)
  const [issueError, setIssueError] = useState('')
  const [issueForm, setIssueForm] = useState(ISSUE_FORM_DEFAULT)

  const [showAddCustomer, setShowAddCustomer] = useState(false)
  const [addingCustomer, setAddingCustomer] = useState(false)
  const [addCustomerError, setAddCustomerError] = useState('')
  const [addCustomerForm, setAddCustomerForm] = useState(ADD_CUSTOMER_FORM_DEFAULT)
  const [compressingImage, setCompressingImage] = useState(false)
  const [occupations, setOccupations] = useState<{ code: string; description?: string }[]>([])

  async function load(page = 1) {
    setLoading(true)
    setError('')
    try {
      const qs = new URLSearchParams()
      const offset = (page - 1) * pageSize
      qs.set('offset', String(offset))
      qs.set('limit', String(pageSize))

      const [customersRes, usersRes] = await Promise.all([
        fetch(`/api/bitnob/customers?${qs.toString()}`),
        fetch('/api/users'),
      ])
      if (!customersRes.ok) {
        const d = await customersRes.json().catch(() => ({}))
        setError(d.error || t('bitnobCustomers.loadFailed'))
        return
      }
      const data = await customersRes.json()
      setCustomers(data.customers)
      setCurrentPage(page)
      setHasMore(data.has_more || false)

      setUsers(await usersRes.json())

      // occupation is a SOC code from Bitnob's list, not free text.
      try {
        const metaRes = await fetch('/api/bitnob/kyc/metadata')
        if (metaRes.ok) {
          const meta = await metaRes.json()
          const options = (meta.occupations ?? [])
            .map((o: any) => ({ code: o.code || o.value || o.name, description: o.description || o.label }))
            .filter((o: { code: unknown }) => typeof o.code === 'string' && o.code.length > 0)
          setOccupations(options)
        }
      } catch {
        // Optional — the form falls back to manual code entry.
      }
    } catch {
      setError(t('bitnobCustomers.loadFailed'))
    } finally {
      setLoading(false)
    }
  }

  function nextPage() {
    if (!hasMore) return
    load(currentPage + 1)
  }

  function prevPage() {
    if (currentPage <= 1) return
    load(currentPage - 1)
  }

  useEffect(() => { load() }, [])

  function openIssue(customer: BitnobCustomer) {
    setIssueTarget(customer)
    setIssueForm({ ...ISSUE_FORM_DEFAULT, name: `${customer.first_name} ${customer.last_name}`.trim() })
    setIssueError('')
  }

  async function issueCard(e: React.FormEvent) {
    e.preventDefault()
    if (!issueTarget) return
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
          customerId: issueTarget.id,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setIssueError(d.error || t('cards.issueFailed'))
        return
      }
      setIssueTarget(null)
      setIssueForm(ISSUE_FORM_DEFAULT)
    } catch {
      setIssueError(t('cards.issueFailed'))
    } finally {
      setIssuing(false)
    }
  }

  async function addCustomer(e: React.FormEvent) {
    e.preventDefault()
    setAddingCustomer(true)
    setAddCustomerError('')
    try {
      const res = await fetch('/api/bitnob/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: {
            customer_type: addCustomerForm.customerType,
            first_name: addCustomerForm.firstName,
            last_name: addCustomerForm.lastName,
            email: addCustomerForm.email,
            phone_number: addCustomerForm.phoneNumber,
            dial_code: addCustomerForm.dialCode,
            date_of_birth: addCustomerForm.dateOfBirth,
            id_type: addCustomerForm.idType,
            id_number: addCustomerForm.idNumber,
            line1: addCustomerForm.line1,
            city: addCustomerForm.city,
            state: addCustomerForm.state,
            postal_code: addCustomerForm.postalCode,
            country: addCustomerForm.country,
          },
          occupation: addCustomerForm.occupation,
          employmentStatus: addCustomerForm.employmentStatus,
          accountPurpose: addCustomerForm.accountPurpose,
          annualSalary: addCustomerForm.annualSalary,
          expectedMonthlyVolume: addCustomerForm.expectedMonthlyVolume,
          placeOfBirth: addCustomerForm.placeOfBirth || undefined,
          idFrontImage: ID_TYPES_NO_IMAGE.has(addCustomerForm.idType) ? undefined : (addCustomerForm.idFrontImage || undefined),
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setAddCustomerError(d.error || t('bitnobCustomers.addFailed'))
        return
      }
      setShowAddCustomer(false)
      setAddCustomerForm(ADD_CUSTOMER_FORM_DEFAULT)
      load()
    } catch {
      setAddCustomerError(t('bitnobCustomers.addFailed'))
    } finally {
      setAddingCustomer(false)
    }
  }

  const kycBadgeClass = (customer: BitnobCustomer) =>
    customer.kyc_status === 'approved'
      ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400'
      : customer.kyc_status === 'rejected'
        ? 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400'
        : 'bg-muted text-muted-foreground border-border'

  const activeBadgeClass = (customer: BitnobCustomer) =>
    customer.is_active
      ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400'
      : 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400'

  function kycStatusLabel(status: string) {
    const key = KYC_STATUS_LABEL_KEYS[status]
    return key ? t(key) : (status || t('bitnobCustomers.kycUnknown'))
  }

  const filtered = customers.filter(c => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      `${c.first_name} ${c.last_name}`.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q)
    )
  })

  return (
    <div>
      <PageHeader
        title={t('bitnobCustomers.title')}
        actions={
          <>
            <Input
              placeholder={t('bitnobCustomers.searchPlaceholder')}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full sm:w-64"
            />
            <Button onClick={() => setShowAddCustomer(true)} className="w-full sm:w-auto">{t('bitnobCustomers.addCustomer')}</Button>
          </>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400">{error}</div>}

      {/* Issue Card Modal */}
      {issueTarget && (
        <Modal
          open
          onOpenChange={(open) => { if (!open) { setIssueTarget(null); setIssueError('') } }}
          title={t('cards.issueCard')}
          description={`${issueTarget.first_name} ${issueTarget.last_name} — ${issueTarget.email}`}
        >
            <form onSubmit={issueCard} className="space-y-3">
              {issueError && <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400">{issueError}</div>}
              <div className="space-y-1">
                <Label>{t('cards.owner')}</Label>
                <select className={selectFullClass} value={issueForm.ownerId} onChange={e => setIssueForm(f => ({ ...f, ownerId: e.target.value }))}>
                  <option value="">{t('cards.noOwner')}</option>
                  {users.filter((u: any) => u.role !== 'admin').map((u: any) => <option key={u.id} value={u.id}>{u.username}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cardProgram')}</Label>
                <select className={selectFullClass} value={issueForm.cardProgram} onChange={e => setIssueForm(f => ({ ...f, cardProgram: e.target.value }))}>
                  {ISSUABLE_PROGRAMS.map(id => <option key={id} value={id}>{programSpec(id).label}</option>)}
                </select>
                {issueTarget.kyc_status !== 'approved' && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">{t('bitnobCustomers.kycNotApprovedHint')}</p>
                )}
                {CARD_PROGRAMS[issueForm.cardProgram as keyof typeof CARD_PROGRAMS]?.individualOnly && issueTarget.customer_type !== 'individual' && (
                  <p className="text-xs text-red-600 dark:text-red-400">{t('bitnobCustomers.individualOnlyHint', { program: programSpec(issueForm.cardProgram as keyof typeof CARD_PROGRAMS).label })}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cardholderName')}</Label>
                <Input value={issueForm.name} onChange={e => setIssueForm(f => ({ ...f, name: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.fundingAmount')}</Label>
                <Input
                  type="number"
                  min={programSpec(issueForm.cardProgram as keyof typeof CARD_PROGRAMS).minOpeningUsd}
                  max={programSpec(issueForm.cardProgram as keyof typeof CARD_PROGRAMS).maxOpeningUsd}
                  step="0.01"
                  value={issueForm.amount}
                  onChange={e => setIssueForm(f => ({ ...f, amount: e.target.value }))}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  {t('cards.fundingAmountHintDynamic', {
                    min: programSpec(issueForm.cardProgram as keyof typeof CARD_PROGRAMS).minOpeningUsd,
                    max: programSpec(issueForm.cardProgram as keyof typeof CARD_PROGRAMS).maxOpeningUsd.toLocaleString(),
                  })}
                </p>
              </div>
              <div className="flex items-center gap-2 py-2">
                <input
                  type="checkbox"
                  id="contactlessPaymentExisting"
                  checked={issueForm.contactlessPayment}
                  onChange={e => setIssueForm(f => ({ ...f, contactlessPayment: e.target.checked }))}
                  className="h-4 w-4 rounded border-input text-primary focus:ring-ring"
                />
                <Label htmlFor="contactlessPaymentExisting" className="cursor-pointer font-normal">{t('cards.contactlessPayment')}</Label>
              </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={issuing}>{issuing ? t('cards.issuing') : t('cards.issueCard')}</Button>
            <Button type="button" variant="outline" onClick={() => { setIssueTarget(null); setIssueError('') }}>{t('common.cancel')}</Button>
          </div>
        </form>
        </Modal>
      )}

      {/* Add Customer Modal */}
      <Modal open={showAddCustomer} onOpenChange={setShowAddCustomer} title={t('bitnobCustomers.addCustomer')} className="max-w-lg">
            <form onSubmit={addCustomer} className="space-y-3">
              {addCustomerError && <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400">{addCustomerError}</div>}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>{t('cards.customerType')}</Label>
                  <select className={selectFullClass} value={addCustomerForm.customerType} onChange={e => setAddCustomerForm(f => ({ ...f, customerType: e.target.value }))}>
                    <option value="individual">{t('cards.individual')}</option>
                    <option value="business">{t('cards.business')}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>{t('cards.idType')}</Label>
                  <select className={selectFullClass} value={addCustomerForm.idType} onChange={e => setAddCustomerForm(f => ({ ...f, idType: e.target.value }))}>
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
                <div className="space-y-1"><Label>{t('cards.firstName')}</Label><Input value={addCustomerForm.firstName} onChange={e => setAddCustomerForm(f => ({ ...f, firstName: e.target.value }))} required /></div>
                <div className="space-y-1"><Label>{t('cards.lastName')}</Label><Input value={addCustomerForm.lastName} onChange={e => setAddCustomerForm(f => ({ ...f, lastName: e.target.value }))} required /></div>
              </div>
              <div className="space-y-1"><Label>{t('cards.email')}</Label><Input type="email" value={addCustomerForm.email} onChange={e => setAddCustomerForm(f => ({ ...f, email: e.target.value }))} required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label>{t('cards.dialCode')}</Label><Input placeholder="+60" value={addCustomerForm.dialCode} onChange={e => setAddCustomerForm(f => ({ ...f, dialCode: e.target.value }))} required /></div>
                <div className="space-y-1"><Label>{t('cards.phoneNumber')}</Label><Input value={addCustomerForm.phoneNumber} onChange={e => setAddCustomerForm(f => ({ ...f, phoneNumber: e.target.value }))} required /></div>
              </div>
              <div className="space-y-1"><Label>{t('cards.dateOfBirth')}</Label><Input type="date" value={addCustomerForm.dateOfBirth} onChange={e => setAddCustomerForm(f => ({ ...f, dateOfBirth: e.target.value }))} required /></div>
              <div className="space-y-1"><Label>{t('cards.idNumber')}</Label><Input value={addCustomerForm.idNumber} onChange={e => setAddCustomerForm(f => ({ ...f, idNumber: e.target.value }))} required /></div>
              {!ID_TYPES_NO_IMAGE.has(addCustomerForm.idType) && (
                <div className="space-y-1">
                  <Label>{t('cards.idFrontImage')}</Label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1 file:text-foreground"
                    onChange={async e => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setCompressingImage(true)
                      try {
                        const base64 = await compressImageToBase64(file)
                        setAddCustomerForm(f => ({ ...f, idFrontImage: base64 }))
                      } finally {
                        setCompressingImage(false)
                      }
                    }}
                    required
                  />
                  {compressingImage && <p className="text-xs text-muted-foreground">{t('cards.compressingImage')}</p>}
                </div>
              )}
              <div className="space-y-1"><Label>{t('cards.addressLine1')}</Label><Input value={addCustomerForm.line1} onChange={e => setAddCustomerForm(f => ({ ...f, line1: e.target.value }))} required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label>{t('cards.city')}</Label><Input value={addCustomerForm.city} onChange={e => setAddCustomerForm(f => ({ ...f, city: e.target.value }))} required /></div>
                <div className="space-y-1"><Label>{t('cards.state')}</Label><Input value={addCustomerForm.state} onChange={e => setAddCustomerForm(f => ({ ...f, state: e.target.value }))} required /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label>{t('cards.postalCode')}</Label><Input value={addCustomerForm.postalCode} onChange={e => setAddCustomerForm(f => ({ ...f, postalCode: e.target.value }))} required /></div>
                <div className="space-y-1"><Label>{t('cards.country')}</Label><Input placeholder="MYS" maxLength={3} value={addCustomerForm.country} onChange={e => setAddCustomerForm(f => ({ ...f, country: e.target.value.toUpperCase() }))} required /></div>
              </div>
              <div className="pt-2 border-t border-border" />
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>{t('cards.occupation')}</Label>
                  {occupations.length > 0 ? (
                    <select
                      className={selectFullClass}
                      value={addCustomerForm.occupation}
                      onChange={e => setAddCustomerForm(f => ({ ...f, occupation: e.target.value }))}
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
                      <Input placeholder="e.g. 15-1132" value={addCustomerForm.occupation} onChange={e => setAddCustomerForm(f => ({ ...f, occupation: e.target.value }))} required />
                      <p className="text-xs text-amber-600 dark:text-amber-400">{t('cards.occupationCodeHint')}</p>
                    </>
                  )}
                </div>
                <div className="space-y-1">
                  <Label>{t('cards.employmentStatus')}</Label>
                  <select className={selectFullClass} value={addCustomerForm.employmentStatus} onChange={e => setAddCustomerForm(f => ({ ...f, employmentStatus: e.target.value }))}>
                    <option value="employed">{t('cards.employed')}</option>
                    <option value="self_employed">{t('cards.selfEmployed')}</option>
                    <option value="unemployed">{t('cards.unemployed')}</option>
                    <option value="retired">{t('cards.retired')}</option>
                    <option value="student">{t('cards.student')}</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1"><Label>{t('cards.accountPurpose')}</Label><Input value={addCustomerForm.accountPurpose} onChange={e => setAddCustomerForm(f => ({ ...f, accountPurpose: e.target.value }))} required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label>{t('cards.annualSalary')}</Label><Input type="number" min="0" value={addCustomerForm.annualSalary} onChange={e => setAddCustomerForm(f => ({ ...f, annualSalary: e.target.value }))} required /></div>
                <div className="space-y-1"><Label>{t('cards.expectedMonthlyVolume')}</Label><Input type="number" min="0" value={addCustomerForm.expectedMonthlyVolume} onChange={e => setAddCustomerForm(f => ({ ...f, expectedMonthlyVolume: e.target.value }))} required /></div>
              </div>
              <div className="space-y-1"><Label>{t('cards.placeOfBirth')}</Label><Input value={addCustomerForm.placeOfBirth} onChange={e => setAddCustomerForm(f => ({ ...f, placeOfBirth: e.target.value }))} /></div>
          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={addingCustomer || compressingImage}>{addingCustomer ? t('bitnobCustomers.adding') : t('bitnobCustomers.addCustomer')}</Button>
            <Button type="button" variant="outline" onClick={() => { setShowAddCustomer(false); setAddCustomerError('') }}>{t('common.cancel')}</Button>
          </div>
        </form>
      </Modal>

      {loading ? (
        <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">{t('common.loading')}</div>
      ) : filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">{t('cards.noResults')}</div>
      ) : (
        <>
          <div className="hidden sm:block">
            <DataTable
              columns={[
                { key: 'id', label: t('bitnobCustomers.customerId'), render: (c) => <span className="font-mono text-xs text-muted-foreground">{c.id}</span> },
                { key: 'name', label: t('bitnobCustomers.name'), render: (c) => <span className="text-xs">{c.first_name} {c.last_name}</span> },
                { key: 'email', label: t('cards.email'), render: (c) => <span className="text-xs text-muted-foreground">{c.email}</span> },
                { key: 'idInfo', label: t('bitnobCustomers.idInfo'), render: (c) => <span className="text-xs uppercase text-muted-foreground">{c.id_type} · {c.country}</span> },
                {
                  key: 'kyc',
                  label: t('bitnobCustomers.kycStatus'),
                  render: (c) => (
                    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium border ${kycBadgeClass(c)}`}>
                      {kycStatusLabel(c.kyc_status)}
                    </span>
                  ),
                },
                {
                  key: 'active',
                  label: t('bitnobCustomers.activeStatus'),
                  render: (c) => (
                    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium border ${activeBadgeClass(c)}`}>
                      {c.is_active ? t('common.active') : t('bitnobCustomers.inactive')}
                    </span>
                  ),
                },
                {
                  key: 'createdAt',
                  label: t('common.createdAt'),
                  render: (c) => <span className="whitespace-nowrap text-xs text-muted-foreground">{new Date(c.created_at).toLocaleString()}</span>,
                },
                {
                  key: 'actions',
                  label: t('common.actions'),
                  render: (c) => (
                    <Button size="sm" variant="outline" onClick={() => openIssue(c)}>
                      {t('bitnobCustomers.issueForCustomer')}
                    </Button>
                  ),
                },
              ]}
              rows={filtered}
              rowKey={(c) => c.id}
            />
          </div>
          <div className="space-y-3 sm:hidden">
            {filtered.map(customer => (
              <div key={customer.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <div className="mb-2 flex items-start justify-between">
                  <div>
                    <p className="mb-1 font-mono text-xs text-muted-foreground">{customer.id}</p>
                    <p className="text-sm font-medium">{customer.first_name} {customer.last_name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{customer.email}</p>
                  </div>
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${kycBadgeClass(customer)}`}>
                    {kycStatusLabel(customer.kyc_status)}
                  </span>
                </div>
                <div className="mb-3 flex items-center gap-2">
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${activeBadgeClass(customer)}`}>
                    {customer.is_active ? t('common.active') : t('bitnobCustomers.inactive')}
                  </span>
                  <p className="text-xs uppercase text-muted-foreground">{customer.id_type} · {customer.country}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => openIssue(customer)}>{t('bitnobCustomers.issueForCustomer')}</Button>
              </div>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between mt-4 px-2">
            <div className="text-sm text-zinc-500">
              第 {currentPage} 页 · 当前 {customers.length} 条
              {hasMore && <span className="ml-2 text-orange-600">(有更多数据)</span>}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={prevPage}
                disabled={currentPage <= 1 || loading}
              >
                {t('common.previous')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={nextPage}
                disabled={!hasMore || loading}
              >
                {t('common.next')}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
