import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

/**
 * Bitnob seals card credentials (PAN, CVV, expiry) to an RSA public key that the
 * company registers with them, so no readable PAN ever crosses the wire.
 *
 * Envelope: a one-time AES-256 key wrapped with RSA-OAEP(SHA-256), and the
 * payload encrypted with AES-256-GCM laid out as `nonce(12) | ciphertext | tag(16)`.
 *
 * Verified against Bitnob's published test vector.
 */

const ALGORITHM = 'RSA-OAEP-256+AES-256-GCM'

export interface EncryptedCardDetails {
  encrypted_data: string
  encrypted_key: string
  algorithm: string
}

export class CardDecryptionError extends Error {}

function loadPrivateKey(): string {
  const inline = process.env.BITNOB_CARDS_PRIVATE_KEY
  if (inline && inline.trim()) {
    // Support PEM pasted into an env var, where newlines arrive escaped.
    return inline.includes('\\n') ? inline.replace(/\\n/g, '\n') : inline
  }
  const keyPath = process.env.BITNOB_CARDS_PRIVATE_KEY_PATH
  if (keyPath) {
    const resolved = path.isAbsolute(keyPath) ? keyPath : path.join(process.cwd(), keyPath)
    if (!fs.existsSync(resolved)) {
      throw new CardDecryptionError(`Card private key not found at ${resolved}`)
    }
    return fs.readFileSync(resolved, 'utf8')
  }
  throw new CardDecryptionError(
    'No card decryption key configured. Set BITNOB_CARDS_PRIVATE_KEY or BITNOB_CARDS_PRIVATE_KEY_PATH.',
  )
}

export function decryptCardDetails(envelope: EncryptedCardDetails): Record<string, unknown> {
  const { encrypted_data, encrypted_key, algorithm } = envelope
  if (algorithm !== ALGORITHM) {
    throw new CardDecryptionError(`Unexpected encryption algorithm "${algorithm}"; expected ${ALGORITHM}`)
  }

  const privateKeyPem = loadPrivateKey()

  let aesKey: Buffer
  try {
    aesKey = crypto.privateDecrypt(
      {
        key: privateKeyPem,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        // Node defaults to SHA-1 here; Bitnob wraps with SHA-256 and will fail otherwise.
        oaepHash: 'sha256',
      },
      Buffer.from(encrypted_key, 'base64'),
    )
  } catch (err) {
    // Only a genuinely undecryptable key belongs in the "wrong key" bucket; surface
    // anything else (bad PEM, missing module) with its own message.
    const code = String((err as NodeJS.ErrnoException)?.code ?? '')
    if (code.includes('OAEP_DECODING')) {
      throw new CardDecryptionError(
        'Failed to unwrap the card encryption key. The private key does not match the public key registered with Bitnob.',
      )
    }
    const detail = err instanceof Error ? err.message : String(err)
    throw new CardDecryptionError(`Could not decrypt the card payload: ${detail}`)
  }

  const raw = Buffer.from(encrypted_data, 'base64')
  if (raw.length <= 28) throw new CardDecryptionError('Encrypted card payload is malformed')

  const nonce = raw.subarray(0, 12)
  const tag = raw.subarray(raw.length - 16)
  const ciphertext = raw.subarray(12, raw.length - 16)

  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, nonce)
    decipher.setAuthTag(tag)
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    return JSON.parse(plaintext.toString('utf8')) as Record<string, unknown>
  } catch {
    throw new CardDecryptionError('Failed to decrypt the card payload — the data may have been altered in transit.')
  }
}
