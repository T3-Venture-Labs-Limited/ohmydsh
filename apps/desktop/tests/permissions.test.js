'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { allowPermission } = require('../src/permissions')

const appUrl = 'http://127.0.0.1:43080/?token=abc_DEF-123'
const page = 'http://127.0.0.1:43080/sessions/1'

test('harmless permissions are always granted', () => {
  for (const permission of ['clipboard-sanitized-write', 'notifications', 'fullscreen']) {
    assert.equal(allowPermission({ permission }), true)
  }
})
test('microphone: granted to our own DSH so voice input (Dictate) can record', () => {
  assert.equal(allowPermission({ permission: 'media', requestingUrl: page, appUrl, mediaTypes: ['audio'] }), true)
  assert.equal(allowPermission({ permission: 'media', requestingUrl: 'http://127.0.0.1:43080/', appUrl, mediaTypes: ['audio', 'audio'] }), true)
  // a tailnet DSH works the same way
  const remote = 'https://box.tail1234.ts.net:8443/?token=x'
  assert.equal(allowPermission({ permission: 'media', requestingUrl: 'https://box.tail1234.ts.net:8443/', appUrl: remote, mediaTypes: ['audio'] }), true)
})
test('camera and audio+video stay denied, also for our own DSH', () => {
  assert.equal(allowPermission({ permission: 'media', requestingUrl: page, appUrl, mediaTypes: ['video'] }), false)
  assert.equal(allowPermission({ permission: 'media', requestingUrl: page, appUrl, mediaTypes: ['audio', 'video'] }), false)
  assert.equal(allowPermission({ permission: 'media', requestingUrl: page, appUrl, mediaTypes: [] }), false)
  assert.equal(allowPermission({ permission: 'media', requestingUrl: page, appUrl }), false)
})
test('microphone denied to any other origin and while DSH has not started', () => {
  for (const requestingUrl of ['http://127.0.0.1:43081/', 'https://evil.example/', 'file:///app/loading.html', 'about:blank', '', undefined]) {
    assert.equal(allowPermission({ permission: 'media', requestingUrl, appUrl, mediaTypes: ['audio'] }), false, String(requestingUrl))
  }
  assert.equal(allowPermission({ permission: 'media', requestingUrl: page, appUrl: undefined, mediaTypes: ['audio'] }), false)
})
test('every other permission is denied', () => {
  for (const permission of ['geolocation', 'display-capture', 'midi', 'midiSysex', 'pointerLock', 'keyboardLock', 'openExternal', 'clipboard-read', 'speaker-selection', 'unknown']) {
    assert.equal(allowPermission({ permission, requestingUrl: page, appUrl, mediaTypes: ['audio'] }), false, permission)
  }
})
