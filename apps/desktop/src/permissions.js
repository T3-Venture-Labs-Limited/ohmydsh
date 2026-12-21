'use strict'
// Which browser permissions the window's pages get. Pure function, unit-tested without Electron.
//
// Electron has no permission prompt of its own: whatever the session's request handler answers is final, and a denied
// getUserMedia() shows up in the page as "permission denied" with nothing the user can click to allow it. The window only
// ever shows our own DSH (will-navigate sends other origins to the system browser), but plugins run third-party code in it,
// so a permission is granted only when it is harmless or the user's own action needs it:
//   always      copy to the clipboard, notifications, full screen
//   microphone  DSH's own origin only, audio only: voice input (Dictate) records with getUserMedia({ audio }) after the user
//               clicks the microphone. Camera, screen capture and every other device stay denied.
const { sameOrigin } = require('./app-url')

const ALWAYS = new Set(['clipboard-sanitized-write', 'notifications', 'fullscreen'])

/**
 * @param {{ permission: string, requestingUrl?: string, appUrl?: string, mediaTypes?: string[] }} o
 *   requestingUrl: the page (or frame) that asks; appUrl: the URL of the DSH this window shows (undefined while it starts);
 *   mediaTypes: Electron's details.mediaTypes for a 'media' request ('audio' and/or 'video')
 * @returns {boolean} grant the permission
 */
function allowPermission({ permission, requestingUrl, appUrl, mediaTypes }) {
  if (ALWAYS.has(permission)) return true
  if (permission === 'media') {
    const audioOnly = Array.isArray(mediaTypes) && mediaTypes.length > 0 && mediaTypes.every((t) => t === 'audio')
    return audioOnly && typeof appUrl === 'string' && typeof requestingUrl === 'string' && sameOrigin(requestingUrl, appUrl)
  }
  return false
}

module.exports = { allowPermission }
