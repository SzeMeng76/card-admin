/**
 * Card programme definitions for the Bitnob card API.
 *
 * Every card belongs to a programme, chosen with `card_program` on both the KYC
 * call and the create-card call. `prepaid` is the default and does not need to
 * be named; `prepaid_platinum` and `prepaid_premium` must always be named.
 * The programme must be enabled on the company, otherwise Bitnob returns 400.
 */

export const CARD_PROGRAM_IDS = [
  'prepaid',
  'prepaid_platinum',
  'prepaid_premium',
  'collateral',
  'collateral_business',
] as const

export type CardProgram = (typeof CARD_PROGRAM_IDS)[number]

/** Programmes this admin UI issues cards on. */
export const ISSUABLE_PROGRAMS = ['prepaid', 'prepaid_platinum', 'prepaid_premium'] as const
export type IssuableProgram = (typeof ISSUABLE_PROGRAMS)[number]

export interface CardProgramSpec {
  id: CardProgram
  label: string
  /** Minimum opening `amount` in USD (the card's total balance at creation). */
  minOpeningUsd: number
  /** Maximum opening `amount` in USD. */
  maxOpeningUsd: number
  /**
   * Amount already on the card that is part of the opening balance and can
   * never be withdrawn — a withdrawal always leaves at least this much.
   */
  nonWithdrawableUsd: number
  /** Card details are only ever returned encrypted; a registered RSA key is required. */
  requiresEncryptionKey: boolean
  /** Card numbers are only shown through a short-lived secure_view_url. */
  usesSecureView: boolean
  /** Only individual customers can hold these cards. */
  individualOnly: boolean
  /** Create card only accepts an approved customer_id, never an inline customer object. */
  requiresApprovedCustomerId: boolean
  /** Document ID types must carry id_front_image. */
  requiresIdFrontImage: boolean
  /** Offline (tap-to-pay) transactions are blocked for cardholders in some countries. */
  supportsOffline: boolean
}

export const CARD_PROGRAMS: Record<CardProgram, CardProgramSpec> = {
  prepaid: {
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
  },
  prepaid_platinum: {
    id: 'prepaid_platinum',
    label: 'Prepaid Platinum',
    minOpeningUsd: 5,
    maxOpeningUsd: 2500,
    // The card ships with $5 preloaded out of the opening amount; it stays put.
    nonWithdrawableUsd: 5,
    requiresEncryptionKey: true,
    usesSecureView: true,
    individualOnly: true,
    requiresApprovedCustomerId: true,
    requiresIdFrontImage: true,
    supportsOffline: false,
  },
  prepaid_premium: {
    id: 'prepaid_premium',
    label: 'Prepaid Premium',
    minOpeningUsd: 5,
    maxOpeningUsd: 2500,
    nonWithdrawableUsd: 5,
    requiresEncryptionKey: true,
    usesSecureView: true,
    individualOnly: true,
    requiresApprovedCustomerId: true,
    requiresIdFrontImage: true,
    supportsOffline: false,
  },
  collateral: {
    id: 'collateral',
    label: 'Collateral',
    minOpeningUsd: 0,
    maxOpeningUsd: 0,
    nonWithdrawableUsd: 0,
    requiresEncryptionKey: false,
    usesSecureView: false,
    individualOnly: true,
    requiresApprovedCustomerId: false,
    requiresIdFrontImage: false,
    supportsOffline: true,
  },
  collateral_business: {
    id: 'collateral_business',
    label: 'Collateral (Business)',
    minOpeningUsd: 0,
    maxOpeningUsd: 0,
    nonWithdrawableUsd: 0,
    requiresEncryptionKey: false,
    usesSecureView: false,
    individualOnly: false,
    requiresApprovedCustomerId: false,
    requiresIdFrontImage: false,
    supportsOffline: true,
  },
}

export function isCardProgram(value: unknown): value is CardProgram {
  return typeof value === 'string' && (CARD_PROGRAM_IDS as readonly string[]).includes(value)
}

/**
 * The programme to use when a request does not name one. Defaults to `prepaid`,
 * and can be flipped globally with BITNOB_DEFAULT_CARD_PROGRAM — useful during a
 * provider incident on the default programme.
 */
export function resolveCardProgram(requested: unknown): CardProgram {
  if (isCardProgram(requested)) return requested
  const configured = process.env.BITNOB_DEFAULT_CARD_PROGRAM
  return isCardProgram(configured) ? configured : 'prepaid'
}

export function programSpec(program: CardProgram): CardProgramSpec {
  return CARD_PROGRAMS[program]
}

/** USD floor below which a withdrawal would breach the programme's locked balance. */
export function withdrawableFloorUsd(program: string | undefined): number {
  return isCardProgram(program) ? CARD_PROGRAMS[program].nonWithdrawableUsd : 0
}
