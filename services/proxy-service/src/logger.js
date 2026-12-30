'use strict'

function createLogger(config, sink = console) {
  const quiet = config.nodeEnv === 'test' && process.env.PROXY_TEST_LOGS !== '1'
  const noop = () => {}
  return {
    info: quiet ? noop : (...args) => sink.log(...args),
    warn: quiet ? noop : (...args) => sink.warn(...args),
    error: quiet ? noop : (...args) => sink.error(...args),
    debug: config.verboseLogs && !config.isProduction ? (...args) => sink.log(...args) : noop,
  }
}

module.exports = { createLogger }
