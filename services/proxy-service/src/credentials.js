'use strict'

const CryptoJS = require('crypto-js')
const { ProxyError } = require('./cli/errors')

let warnedLegacy = false

function decryptLegacy(cipher, key) {
  try {
    const plain = CryptoJS.AES.decrypt(cipher, key).toString(CryptoJS.enc.Utf8)
    return plain || null
  } catch {
    return null
  }
}

function resolvePassword({ password, encryptedPassword, sessionKey }, { logger } = {}) {
  if (typeof password === 'string' && password) return password
  if (typeof encryptedPassword === 'string' && encryptedPassword) {
    let cipher = encryptedPassword
    let key = sessionKey
    if (!key && cipher.includes(':::')) [cipher, key] = cipher.split(':::')
    if (typeof key === 'string' && key) {
      if (!warnedLegacy && logger) {
        warnedLegacy = true
        logger.warn('[credentials] DEPRECATED encryptedPassword/sessionKey payload received; send { username, password } instead')
      }
      const plain = decryptLegacy(cipher, key)
      if (plain) return plain
      throw new ProxyError('missing_credentials', 'Could not decrypt the supplied VTOP credentials.')
    }
  }
  throw new ProxyError('missing_credentials', 'Missing credentials: provide username and password.')
}

module.exports = { resolvePassword, decryptLegacy }
