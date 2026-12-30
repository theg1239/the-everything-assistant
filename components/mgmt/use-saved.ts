import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { saveSettings, type SettingsChange } from '@/app/actions/mgmt'

type Values = { [Change in SettingsChange as Change['section']]: Change['value'] }

export function useSaved<Name extends keyof Values>(section: Name, initial: Values[Name]) {
  const [value, setValue] = useState(initial)
  const [saving, setSaving] = useState(false)
  const router = useRouter()
  async function save(next: Values[Name]) {
    const before = value
    setValue(next)
    setSaving(true)
    const change = { section, value: next } as SettingsChange
    const result = await saveSettings(change).catch(() => null)
    setSaving(false)
    if (!result?.ok) {
      setValue(before)
      toast.error('could not save. try again.')
      return false
    }
    router.refresh()
    return true
  }
  return { value, save, saving }
}
