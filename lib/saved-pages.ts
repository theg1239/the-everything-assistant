/** The part of vinext's browser runtime that `router.refresh()` uses to drop its saved pages. */
const KEY = Symbol.for('vinext.navigationRuntime')

type Runtime = {
  functions?: { clearNavigationCaches?: (options: { pingVisibleLinks: boolean }) => void }
}

function clearer() {
  if (typeof window === 'undefined') return undefined
  const runtime: Runtime | undefined = Reflect.get(window, KEY)
  return runtime?.functions?.clearNavigationCaches
}

/** A chat may only be fetched early if the copy can be thrown away once the chat changes. */
export const canSavePages = () => !!clearer()

/** Call after a chat changed, so going back to it shows what it says now. */
export const forgetSavedPages = () => clearer()?.({ pingVisibleLinks: false })
