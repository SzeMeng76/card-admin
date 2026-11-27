import crypto from 'crypto'
import { decryptCardDetails, EncryptedCardDetails, CardDecryptionError } from './bitnob-crypto'
import type { CardProgram } from './card-program'

const BASE_URL = process.env.BITNOB_BASE_URL || 'https://api.bitnob.com'

/** Card amounts are micro-units: 1 USD = 1,000,000. */
export const MICRO_UNITS = 1_000_000

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * A Bitnob API failure.
 *
 * Bitnob reports errors in two shapes, and since 2026-11-05 a company may get
 * either until its cutoff date:
 *
 *   envelope: { success: false, error: { code, message, details } }
 *   problem:  { code, detail, title, status, extensions, request_id }
 *
 * `code` is the stable identifier to branch on — never the message text.
 * `errorCode` carries `extensions.error_code` (e.g. COMPANY_INSUFFICIENT_BALANCE).
 */
export class BitnobApiError extends Error {
  status: number
  code?: string
  errorCode?: string
  requestId?: string
  details?: unknown
  extensions?: Record<string, unknown>

  constructor(message: string, status: number, init: Partial<BitnobApiError> = {}) {
    super(message)
    this.name = 'BitnobApiError'
    this.status = status
    this.code = init.code
    this.errorCode = init.errorCode
    this.requestId = init.requestId
    this.details = init.details
    this.extensions = init.extensions
  }
}

function str(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value
  }
  return undefined
}

function obj(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

export function toBitnobError(status: number, json: unknown, fallbackBody?: string): BitnobApiError {
  const root = obj(json)
  const envelopeError = obj(root?.error)
  const problem = obj(root)
  const extensions = obj(problem?.extensions)

  const message =
    str(
      envelopeError?.message,
      envelopeError?.detail,
      root?.message,
      problem?.detail,
      problem?.title,
      fallbackBody,
    ) ?? `Bitnob API error (${status})`

  return new BitnobApiError(message, status, {
    code: str(envelopeError?.code, problem?.code),
    errorCode: str(envelopeError?.error_code, extensions?.error_code),
    requestId: str(problem?.request_id, problem?.correlation_id, root?.request_id),
    details: envelopeError?.details ?? problem?.details,
    extensions,
  })
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

function authHeaders(body: unknown): Record<string, string> {
  const clientId = process.env.BITNOB_CLIENT_ID
  const clientSecret = process.env.BITNOB_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    throw new Error('BITNOB_CLIENT_ID / BITNOB_CLIENT_SECRET not configured')
  }

  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = crypto.randomBytes(16).toString('hex')
  const payload = body ? JSON.stringify(body) : ''
  const stringToSign = `${clientId}:${timestamp}:${nonce}:${payload}`
  const signature = crypto.createHmac('sha256', clientSecret).update(stringToSign).digest('hex')

  return {
    'Content-Type': 'application/json',
    'X-Auth-Client': clientId,
    'X-Auth-Timestamp': timestamp.toString(),
    'X-Auth-Nonce': nonce,
    'X-Auth-Signature': signature,
  }
}

export type QueryValue = string | number | boolean | undefined | null

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, QueryValue>
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Sends a signed request and returns the response envelope's `data`.
 *
 * A 429 carries a `Retry-After` header and is retried once — Bitnob rate limits
 * at 500 requests per minute per IP.
 */
async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`)
  for (const [key, value] of Object.entries(opts.query ?? {})) {
    if (value === undefined || value === null || value === '') continue
    url.searchParams.set(key, String(value))
  }

  const method = opts.method ?? 'GET'
  const bodyText = opts.body === undefined ? undefined : JSON.stringify(opts.body)

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url.toString(), {
      method,
      headers: authHeaders(opts.body ?? null),
      body: bodyText,
    })

    if (res.status === 429 && attempt === 0) {
      const retryAfter = Number(res.headers.get('retry-after'))
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 5) * 1000 : 1000)
      continue
    }

    const text = await res.text().catch(() => '')
    let json: any = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = null
    }

    if (!res.ok || json?.success === false) {
      throw toBitnobError(res.status, json, text && text.length < 300 ? text : undefined)
    }
    return (json?.data ?? json) as T
  }
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

/**
 * Verifies the `x-bitnob-signature` header: hex HMAC-SHA512 of the **raw**
 * request body keyed with your webhook secret. Compare in constant time, and
 * de-duplicate deliveries on `event_id`.
 */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature.trim().toLowerCase(), 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export interface BitnobCardCustomer {
  customer_type: 'individual' | 'business'
  first_name: string
  last_name: string
  email: string
  phone_number: string
  dial_code: string
  date_of_birth: string
  id_type: 'passport' | 'nin' | 'bvn' | 'national_id' | 'vnin' | 'drivers_license' | 'voters_card' | 'ghana_card'
  id_number: string
  line1: string
  line2?: string
  city: string
  state: string
  postal_code: string
  country: string
  business_name?: string
  registration_number?: string
}

export interface BitnobCustomer {
  id: string
  company_id: string
  customer_type: 'individual' | 'business'
  first_name: string
  last_name: string
  email: string
  phone_number: string
  dial_code: string
  date_of_birth: string
  id_type: string
  id_number: string
  line1: string
  city: string
  state: string
  postal_code: string
  country: string
  is_active: boolean
  kyc_status: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface ListCustomersParams {
  cursor?: string
  offset?: number
  limit?: number
}

export interface CustomersPage {
  customers: BitnobCustomer[]
  has_more: boolean
  next_cursor: string
  prev_cursor: string
  page_size: number
  total: number
}

export async function getCustomers(params: ListCustomersParams = {}): Promise<CustomersPage> {
  return request<CustomersPage>('/api/customers', {
    query: {
      offset: params.offset,
      cursor: params.offset === undefined ? params.cursor : undefined,
      limit: params.limit,
    },
  })
}

/** Looks up one of your customers by email — the reconciliation key for card KYC. */
export async function findKycCustomerByEmail(email: string): Promise<BitnobCustomer> {
  return request<BitnobCustomer>('/api/cards/kyc/customer', { query: { email } })
}

// ---------------------------------------------------------------------------
// Card KYC
// ---------------------------------------------------------------------------

export interface CardKycParams {
  customer?: BitnobCardCustomer
  /** Verify an existing customer instead of sending `customer` inline. */
  customer_id?: string
  occupation: string
  employment_status: 'employed' | 'self_employed' | 'unemployed' | 'retired' | 'student'
  account_purpose: string
  annual_salary: string | number
  expected_monthly_volume: string | number
  place_of_birth?: string
  terms_of_service_accepted: true
  webhook_url?: string
  id_front_image?: string
  id_back_image?: string
  redirect_url?: string
  /** Programme to verify for. Omit for the default (`prepaid`). */
  card_program?: CardProgram
}

export interface CardKycResult {
  customer_id: string
  status: string
  normalized_status: 'initiated' | 'pending' | 'approved' | 'rejected'
  completion_link: string
  /** Sent only when the customer has a page to finish — hosted verification or a retry after rejection. */
  verification_link?: string
  verification_link_expires_at?: string
  email: string
  first_name: string
  last_name: string
  /** Present on some rejections, explaining what to fix. */
  rejection?: { reason?: string; detail?: string }
}

export async function submitCardKyc(params: CardKycParams): Promise<CardKycResult> {
  return request<CardKycResult>('/api/cards/kyc', { method: 'POST', body: params })
}

/** Re-read a customer's KYC outcome after it was submitted (verification is asynchronous for most ID types). */
export async function getCardKycStatus(customerId: string, cardProgram?: CardProgram): Promise<CardKycResult> {
  return request<CardKycResult>(`/api/cards/kyc/${encodeURIComponent(customerId)}`, {
    query: { card_program: cardProgram },
  })
}

export interface KycOccupation {
  /** SOC code, e.g. "15-1132". This is what card KYC expects — not free text. */
  code?: string
  description?: string
  name?: string
  label?: string
  value?: string
  [key: string]: unknown
}

export interface KycIndustry {
  /** NAICS code, e.g. "484110". This is what corporate KYB expects. */
  code?: string
  description?: string
  name?: string
  label?: string
  value?: string
  [key: string]: unknown
}

/** Occupation values accepted by card KYC. */
export async function listKycOccupations(): Promise<KycOccupation[]> {
  const data = await request<{ occupations?: KycOccupation[] }>('/api/cards/kyc/occupations')
  return data.occupations ?? []
}

/** NAICS industry codes accepted by `entity.industry` in corporate KYB. */
export async function listKycIndustries(): Promise<KycIndustry[]> {
  const data = await request<{ industries?: KycIndustry[] }>('/api/cards/kyc/industries')
  return data.industries ?? []
}

// ---------------------------------------------------------------------------
// Corporate KYB (collateral_business)
// ---------------------------------------------------------------------------

export interface CorporateAddress {
  line1: string
  line2?: string
  city: string
  region: string
  postal_code: string
  country: string
  country_code: string
}

export interface CorporateEntity {
  name: string
  /** NAICS code from listKycIndustries(). */
  industry: string
  registration_number: string
  tax_id: string
  type: string
  expected_spend: string
  description?: string
  website?: string
}

export interface CorporatePerson {
  first_name: string
  last_name: string
  birth_date: string
  email: string
  national_id: string
  country_of_issue: string
  phone_number: string
  phone_country_code: string
  address: CorporateAddress
  is_terms_of_service_accepted: true
  ownership_percentage?: number
}

export interface StartCorporateKybParams {
  customer_id?: string
  admin: CorporatePerson
  entity: CorporateEntity
  company_address: CorporateAddress
  ubos?: CorporatePerson[]
  redirect_url?: string
}

export interface CorporateKybResult {
  customer_id: string
  status: string
  completion_link: string
  /** Present when action is required or the application was denied. */
  reason?: string
}

export async function startCorporateKyb(params: StartCorporateKybParams): Promise<CorporateKybResult> {
  return request<CorporateKybResult>('/api/cards/kyc/corporate', { method: 'POST', body: params })
}

export async function getCorporateKybStatus(customerId: string): Promise<CorporateKybResult> {
  return request<CorporateKybResult>(`/api/cards/kyc/corporate/${encodeURIComponent(customerId)}`)
}

export async function addCorporateCardholder(
  customerId: string,
  params: Omit<CorporatePerson, 'ownership_percentage'>,
): Promise<CorporateKybResult> {
  return request<CorporateKybResult>(
    `/api/cards/kyc/corporate/${encodeURIComponent(customerId)}/cardholders`,
    { method: 'POST', body: params },
  )
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export interface BitnobCard {
  id: string
  company_id: string
  customer_id: string
  card_type: 'virtual' | 'physical' | 'lite'
  card_program?: CardProgram
  card_brand?: string
  status: 'pending' | 'active' | 'frozen' | 'blocked' | 'pending_termination' | 'terminated' | 'failed' | string
  created_status: 'processing' | 'completed' | 'failed' | string
  name: string
  preferred_name?: string
  nickname?: string
  masked_pan: string
  first_six_digit?: string
  last_four_digit?: string
  balance_amount: string
  balance_currency: string
  display_amount: number
  /** NOTE: the API field is `card_limits`, not `spending_limits`. */
  card_limits?: CardLimits
  spending_limits?: Record<string, number>
  balance_breakdown?: unknown
  business_spend?: unknown
  spent_current_month?: string
  topup_current_month?: string
  display_spent_current_month?: number
  display_topup_current_month?: number
  contactless_payment: boolean
  available_actions?: string[]
  reference: string
  webhook_url?: string | null
  user_metadata?: string
  billing_address?: Record<string, string>
  stablecoin_address?: string
  stablecoin_network?: string
  failure_reason?: string
  terminated_at?: string
  termination_reason?: string
  created_by?: string | null
  created_at: string
  updated_at: string
}

export interface CardLimits {
  daily_limit?: number
  weekly_limit?: number
  monthly_limit?: number
  yearly_limit?: number
  all_time_limit?: number
  transaction_limit?: number
}

export interface CreateCardParams {
  amount?: number
  card_type: 'virtual' | 'physical'
  currency?: string
  name?: string
  reference?: string
  contactless_payment?: boolean
  card_brand?: 'visa' | 'mastercard'
  customer_id: string
  /** Programme to issue on. Omit for the default (`prepaid`); Platinum/Premium must be named. */
  card_program?: CardProgram
  card_limits?: CardLimits
  user_metadata?: string
  webhook_url?: string
}

export async function createCard(params: CreateCardParams): Promise<BitnobCard> {
  const data = await request<{ card: BitnobCard }>('/api/cards', { method: 'POST', body: params })
  return data.card
}

export async function getCard(cardId: string): Promise<BitnobCard> {
  const data = await request<{ card: BitnobCard }>(`/api/cards/${encodeURIComponent(cardId)}`)
  return data.card
}

export interface ListCardsParams {
  cursor?: string
  limit?: number
  customer_id?: string
  status?: string
  card_type?: string
  currency?: string
  reference?: string
  card_program?: string
  search?: string
  email?: string
  cardholder_name?: string
  created_status?: string
  card_brand?: string
  last_four_digit?: string
}

export interface CardsPageInfo {
  has_next_page: boolean
  has_previous_page: boolean
  next_cursor: string
  previous_cursor: string
  total: number
}

export interface CardsPage {
  cards: BitnobCard[]
  page_info: CardsPageInfo
}

export async function listCards(params: ListCardsParams = {}): Promise<CardsPage> {
  const data = await request<CardsPage>('/api/cards', { query: { ...params } })
  return { cards: data.cards ?? [], page_info: data.page_info }
}

export async function listTeamMemberCards(params: Omit<ListCardsParams, 'card_program'> = {}): Promise<CardsPage> {
  const data = await request<CardsPage>('/api/cards/team-members', { query: { ...params } })
  return { cards: data.cards ?? [], page_info: data.page_info }
}

const MAX_PAGES = 50

/**
 * Every card, following `page_info.next_cursor`. The previous implementation
 * took the first 100 and silently dropped the rest.
 */
export async function listAllCards(params: ListCardsParams = {}): Promise<BitnobCard[]> {
  const all: BitnobCard[] = []
  let cursor = params.cursor
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await listCards({ ...params, cursor, limit: params.limit ?? 100 })
    all.push(...res.cards)
    if (!res.page_info?.has_next_page || !res.page_info.next_cursor) break
    cursor = res.page_info.next_cursor
  }
  return all
}

/** Terminates a card. Final — a terminated card cannot be reactivated. */
export async function terminateCard(cardId: string, reason: string): Promise<BitnobCard | undefined> {
  const data = await request<{ card?: BitnobCard }>(`/api/cards/${encodeURIComponent(cardId)}`, {
    method: 'DELETE',
    body: { reason },
  })
  return data?.card
}

export async function updateCardStatus(
  cardId: string,
  status: 'active' | 'frozen',
): Promise<BitnobCard> {
  const data = await request<{ card: BitnobCard }>(`/api/cards/${encodeURIComponent(cardId)}/status`, {
    method: 'POST',
    body: { status },
  })
  return data.card
}

export async function updateSpendLimits(cardId: string, limits: CardLimits): Promise<BitnobCard | undefined> {
  const data = await request<{ card?: BitnobCard }>(`/api/cards/${encodeURIComponent(cardId)}/spend-limits`, {
    method: 'PUT',
    body: { spending_limits: limits },
  })
  return data?.card
}

export async function updateCardContact(
  cardId: string,
  contact: { email?: string; mobile?: string },
): Promise<BitnobCard | undefined> {
  const data = await request<{ card?: BitnobCard }>(`/api/cards/${encodeURIComponent(cardId)}/contact`, {
    method: 'PATCH',
    body: contact,
  })
  return data?.card
}

// ---------------------------------------------------------------------------
// Card balance
// ---------------------------------------------------------------------------

export interface AdjustCardBalanceParams {
  amount: number
  type: 'fund' | 'withdraw'
  reference: string
}

export interface CardBalanceTransaction {
  id: string
  status: string
  type: string
  amount: string
  balance_before: string
  balance_after: string
  reference: string
}

export async function adjustCardBalance(
  cardId: string,
  params: AdjustCardBalanceParams,
): Promise<CardBalanceTransaction> {
  const data = await request<{ transaction: CardBalanceTransaction }>(
    `/api/cards/${encodeURIComponent(cardId)}/balance`,
    { method: 'POST', body: params },
  )
  return data.transaction
}

// ---------------------------------------------------------------------------
// Card transactions
// ---------------------------------------------------------------------------

export interface CardTransaction {
  id: string
  card_id: string
  company_id: string
  type: 'fee' | 'funding' | 'purchase' | 'refund' | 'withdrawal' | string
  status: 'pending' | 'completed' | 'failed' | string
  amount: string
  currency: string
  display_amount: number
  balance_before: string
  balance_after: string
  fee_amount: string
  fee_type: string
  reference: string
  description: string
  metadata: string
  cardholder_name: string
  last_four_digit?: string
  provider_transaction_id?: string
  merchant_name?: string
  merchant_category?: string
  merchant_country?: string
  failure_code?: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface CardTransactionFilters {
  card_id?: string
  limit?: number
  cursor?: string
  type?: string
  status?: string
  currency?: string
  start_date?: string
  end_date?: string
  cardholder_name?: string
  last_four_digit?: string
  search?: string
}

export interface CardTransactionsPage {
  transactions: CardTransaction[]
  page_info: CardsPageInfo
}

export async function getCardTransactions(
  cardId: string,
  params: Omit<CardTransactionFilters, 'card_id'> = {},
): Promise<CardTransactionsPage> {
  const data = await request<CardTransactionsPage>(
    `/api/cards/${encodeURIComponent(cardId)}/transactions`,
    { query: { ...params } },
  )
  return { transactions: data.transactions ?? [], page_info: data.page_info }
}

/** Card transactions across every card — supports merchant and amount filters. */
export async function listAllCardTransactions(
  params: CardTransactionFilters = {},
): Promise<CardTransactionsPage> {
  const data = await request<CardTransactionsPage>('/api/cards/transactions', { query: { ...params } })
  return { transactions: data.transactions ?? [], page_info: data.page_info }
}

export async function getCardTransaction(cardId: string, transactionId: string): Promise<CardTransaction> {
  const data = await request<{ transaction: CardTransaction }>(
    `/api/cards/${encodeURIComponent(cardId)}/transactions/${encodeURIComponent(transactionId)}`,
  )
  return data.transaction
}

// ---------------------------------------------------------------------------
// Collateral funding
// ---------------------------------------------------------------------------

export interface CardDepositAddress {
  network: string
  address: string
}

export async function getCardDepositAddresses(cardId: string): Promise<CardDepositAddress[]> {
  const data = await request<{ addresses?: CardDepositAddress[] }>(
    `/api/cards/${encodeURIComponent(cardId)}/deposit-addresses`,
  )
  return data.addresses ?? []
}

export async function addCardDepositAddress(cardId: string, network: string): Promise<CardDepositAddress[]> {
  const data = await request<{ addresses?: CardDepositAddress[] }>(
    `/api/cards/${encodeURIComponent(cardId)}/deposit-addresses`,
    { method: 'POST', body: { network } },
  )
  return data.addresses ?? []
}

export interface CardFundingDetails {
  asset: string
  chain: string
  deposit_address: string
  explorer_url: string
}

/** A customer's collateral deposit address. Their card KYC must be approved. */
export async function getCardFundingDetails(customerId: string): Promise<CardFundingDetails> {
  return request<CardFundingDetails>(`/api/cards/funding-details/${encodeURIComponent(customerId)}`)
}

// ---------------------------------------------------------------------------
// Card details (secure reveal)
// ---------------------------------------------------------------------------

export interface CardSecureDetails {
  card_id: string
  card_number: string
  cvv: string
  expiry_month: string
  expiry_year: string
  name: string
  /** Present when the card is shown through a short-lived link instead of a PAN. */
  secure_view_url?: string
  secure_view_expires_at?: string
  balance_amount?: number
  balance_currency?: string
}

export interface SecureDetailsResult {
  details: CardSecureDetails
  /** True when `details` came out of an `encrypted_details` envelope. */
  decrypted: boolean
  /** True when the PAN/CVV are served through `secure_view_url` rather than inline. */
  secureViewOnly: boolean
}

/**
 * Reveal a card's credentials.
 *
 * Bitnob returns either plaintext `details` or an `encrypted_details` envelope
 * sealed to your registered RSA key. Platinum/Premium cards only ever come back
 * encrypted, and serve the PAN and CVV through `secure_view_url` instead of
 * inline — so an empty card_number is normal, not an error.
 */
export async function getCardSecureDetails(cardId: string): Promise<SecureDetailsResult> {
  let data: any
  try {
    data = await request<any>(`/api/cards/${encodeURIComponent(cardId)}/secure`)
  } catch (err) {
    if (err instanceof BitnobApiError && err.status === 422) {
      throw new BitnobApiError(
        'Card details are encrypted and no card encryption key is registered. Add your RSA public key in Bitnob (Settings → Controls → Card encryption key).',
        422,
        { code: err.code, errorCode: err.errorCode },
      )
    }
    throw err
  }

  const envelope = data?.encrypted_details as EncryptedCardDetails | undefined

  let details: CardSecureDetails
  let decrypted = false
  if (envelope) {
    try {
      details = decryptCardDetails(envelope) as unknown as CardSecureDetails
    } catch (err) {
      if (err instanceof CardDecryptionError) throw new BitnobApiError(err.message, 502)
      throw err
    }
    decrypted = true
    if (details.balance_currency == null) details.balance_currency = data?.balance_currency
  } else if (data?.details) {
    details = data.details as CardSecureDetails
  } else {
    throw new BitnobApiError('Bitnob returned no card details', 502)
  }

  return {
    details,
    decrypted,
    secureViewOnly: Boolean(details.secure_view_url && !details.card_number),
  }
}

/** Register (or rotate) the RSA public key that card details are sealed to. Required for Platinum/Premium. */
export async function registerCardEncryptionKey(publicKeyPem: string): Promise<void> {
  await request<unknown>('/api/cards/encryption-key', {
    method: 'POST',
    body: { public_key_pem: publicKeyPem },
  })
}

// ---------------------------------------------------------------------------
// Wallet
// ---------------------------------------------------------------------------

export interface BitnobAccount {
  account_id: string
  account_number: string
  currency: string
  ledger_balance: string
  available_balance: string
  ledger_balance_formatted: string
  available_balance_formatted: string
  created_at: string
}

export async function getBalances(): Promise<BitnobAccount[]> {
  const data = await request<{ accounts: BitnobAccount[] }>('/api/balances')
  return data.accounts ?? []
}

export interface BitnobAddress {
  id: string
  chain: string
  company_id: string
  address: string
  status: string
  label: string | null
  reference: string | null
  created_at?: string
}

export async function getAddresses(): Promise<BitnobAddress[]> {
  const data = await request<{ addresses: BitnobAddress[] }>('/api/addresses')
  return data.addresses ?? []
}

export interface CreateAddressParams {
  chain: string
  label?: string
  reference?: string
  customer_email?: string
}

export async function createAddress(params: CreateAddressParams): Promise<BitnobAddress> {
  return request<BitnobAddress>('/api/addresses', { method: 'POST', body: params })
}

export interface BitnobTransaction {
  transaction_id: string
  account_number: string
  currency: string
  type: string
  state: string
  amount: string
  fee: string
  reference: string
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  value_date: string
  amount_formatted: string
  fee_formatted: string
  side: 'Credit' | 'Debit'
}

export interface ListTransactionsParams {
  cursor?: string
  limit?: number
  type?: string
  status?: string
  currency?: string
}

export interface TransactionsPage {
  transactions: BitnobTransaction[]
  next_cursor: string
  previous_cursor: string
  total_count: number
  has_more: boolean
}

export async function getTransactions(params: ListTransactionsParams = {}): Promise<TransactionsPage> {
  return request<TransactionsPage>('/api/transactions', { query: { ...params } })
}
