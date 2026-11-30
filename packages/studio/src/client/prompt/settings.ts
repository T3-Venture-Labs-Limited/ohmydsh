// Reaching Studio's settings from the prompt box ("Add key"). The top bar's gear carries `data-studio-settings`; it is disabled when the
// host has no plugin navigation, in which case clicking it is a no-op (and so is this).
export function openStudioSettings(): boolean {
  const gear = typeof document === 'undefined' ? null : document.querySelector<HTMLButtonElement>('[data-studio-settings]')
  if (gear === null || gear.disabled) return false
  gear.click()
  return true
}
