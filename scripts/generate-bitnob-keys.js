#!/usr/bin/env node
/**
 * Generates the RSA key pair used for Bitnob card details encryption.
 *
 * Run this ONCE, on the server that hosts the app (not your laptop, unless you
 * move the private key afterwards):
 *
 *     node scripts/generate-bitnob-keys.js
 *
 * It writes two files into the current directory:
 *
 *   bitnob-cards-public.pem   -> paste the WHOLE file into Bitnob:
 *                                Settings -> Controls -> Card encryption key
 *   bitnob-cards-private.pem  -> keep server-side only, mode 0600.
 *                                Point BITNOB_CARDS_PRIVATE_KEY_PATH at it.
 *
 * Never commit the private key, never send it to Bitnob, never paste it into a
 * chat window. They only ever need the public key.
 */
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const PRIVATE_FILE = 'bitnob-cards-private.pem'
const PUBLIC_FILE = 'bitnob-cards-public.pem'

for (const file of [PRIVATE_FILE, PUBLIC_FILE]) {
  if (fs.existsSync(file)) {
    console.error(`\nRefusing to overwrite existing ${file}.`)
    console.error('Move or delete it first if you really mean to rotate the key pair.\n')
    process.exit(1)
  }
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  // Bitnob requires 2048 bits or more.
  modulusLength: 2048,
  publicKeyEncoding: {
    type: 'spki',
    format: 'pem',
  },
  privateKeyEncoding: {
    type: 'pkcs8',
    format: 'pem',
  },
})

// Create the private key with 0600 from the outset so it is never world-readable.
fs.writeFileSync(PRIVATE_FILE, privateKey, { mode: 0o600 })
fs.writeFileSync(PUBLIC_FILE, publicKey)

// Sanity check: a 2048-bit SPKI public key is always 9 lines (2 armor + 7 base64)
// and its body always ends with IDAQAB (the 65537 public exponent).
const publicLines = publicKey.trim().split('\n')
const publicBody = publicLines.slice(1, -1).join('')
const looksComplete = publicLines.length === 9 && publicBody.endsWith('IDAQAB')

function separator(title) {
  const line = '='.repeat(64)
  console.log(`\n${line}\n${title}\n${line}`)
}

separator('1. PUBLIC KEY — paste ALL of this into Bitnob')
console.log('   Dashboard -> Settings -> Controls -> Card encryption key')
console.log('   Include the BEGIN and END lines. Copy the file, do not retype it.\n')
console.log(publicKey)

separator('2. PRIVATE KEY — DO NOT SHARE')
console.log(`   Saved to: ${path.resolve(PRIVATE_FILE)}`)
console.log(`   ${publicLines.length} lines in the public key, body ends "IDAQAB": ${looksComplete ? 'OK' : 'SUSPICIOUS'}`)
console.log('\n   Move it out of the app directory and set in .env:')
console.log(`     BITNOB_CARDS_PRIVATE_KEY_PATH=/etc/card-admin/${PRIVATE_FILE}`)
console.log('\n   Restrict permissions and give the app user read access:')
console.log(`     chmod 600 ${PRIVATE_FILE}`)
console.log(`     chown <app-user> ${PRIVATE_FILE}`)
console.log('\n   Then restart the app.')
console.log(`\n   Delete ${PUBLIC_FILE} from the server once it is registered — it is not needed at runtime.\n`)

if (!looksComplete) {
  console.error('WARNING: the public key does not look like a complete 2048-bit SPKI key.')
  console.error('Check that the output was not truncated before pasting it into Bitnob.\n')
}
