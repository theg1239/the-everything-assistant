const KEY = Symbol.for('vinext.navigationRuntime')

type Runtime = {
  functions?: { clearNavigationCaches?: (options: { pingVisibleLinks: boolean }) => void }
}

function clearer() {
  if (typeof window === 'undefined') return undefined
  const runtime: Runtime | undefined = Reflect.get(window, KEY)
  return runtime?.functions?.clearNavigationCaches
}

export const canSavePages = () => !!clearer()

export const forgetSavedPages = () => clearer()?.({ pingVisibleLinks: false })
