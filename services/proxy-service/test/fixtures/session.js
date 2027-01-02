#!/usr/bin/env node
'use strict'
const main = require('./fake-cli-top')
async function serve() {
  console.log('cli-top-session-v1')
  let credentials
  for await (const line of require('readline').createInterface({ input: process.stdin })) {
    const request = JSON.parse(line)
    const loggedIn = !!credentials
    if (loggedIn && (request.username || request.password)) process.exit(2)
    credentials ??= [request.username, request.password]
    console.log('step {"page":"/vtop/init/page","ms":5,"status":200}')
    await main(['proxy', ...credentials, request.command, ...request.args], loggedIn)
  }
}
serve().catch(() => process.exit(1))
