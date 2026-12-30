import { useId, useState, type Dispatch, type SetStateAction } from 'react'

type TextField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

const findTextField = (id: string): TextField | null => {
  if (typeof document === 'undefined') return null
  const el = document.getElementById(id)
  return el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
    ? el
    : null
}

export function readPreHydrationValue(id: string): string | undefined {
  const value = findTextField(id)?.value
  return value ? value : undefined
}

export function useHydrationSafeField(fallback = ''): {
  id: string
  value: string
  setValue: Dispatch<SetStateAction<string>>
} {
  const id = useId()
  const [value, setValue] = useState(() => readPreHydrationValue(id) ?? fallback)
  return { id, value, setValue }
}
