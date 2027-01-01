export interface BitnobCard {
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

export interface CardProgramSpec {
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

export interface CardSecureDetails {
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

export interface SecureDetailsResponse {
  details: CardSecureDetails
  decrypted: boolean
  secureViewOnly: boolean
}

export interface CardTx {
  id: string
  type: string
  status: string
  display_amount: number
  currency: string
  description: string
  created_at: string
}

export interface User {
  id: number
  username: string
}

export interface CustomerOption {
  id: string
  first_name: string
  last_name: string
  email: string
  kyc_status: string
  customer_type: string
}

export const ISSUE_FORM_DEFAULT = {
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

export const ID_TYPES_NO_IMAGE = new Set(['bvn', 'nin'])

export const PROGRAM_FALLBACK: CardProgramSpec = {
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
