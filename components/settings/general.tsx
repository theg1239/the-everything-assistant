'use client'

import { useState } from 'react'
import { signOut } from 'next-auth/react'
import { Loader2, Trash2 } from 'lucide-react'
import { usePreferenceEditor } from '@/hooks/use-preferences'
import { useMemorySettings } from '@/hooks/use-memories'
import { errorMessage } from '@/components/narrow'
import { readApiMessage } from '@/lib/http'
import { useMFA } from '@/contexts/mfa-context'
import { clearLegacyVTOPClientState } from '@/lib/vtop-credentials'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { deleteAccountAction } from '@/app/actions/account'

export default function GeneralSettings() {
  const { requestStepUp } = useMFA()
  const { preferences, save, disabled, error } = usePreferenceEditor()
  const memory = useMemorySettings()
  const dailyBriefingSettings = preferences?.dailyBriefing ?? {}
  const [sendingTestBriefing, setSendingTestBriefing] = useState(false)
  const handleSendTestBriefing = async () => {
    setSendingTestBriefing(true)
    try {
      const response = await fetch('/api/hub/daily-briefing-email/test', {
        method: 'POST',
      })
      if (!response.ok) {
        const { error } = await readApiMessage(response)
        throw new Error(error || 'Failed to send test briefing')
      }
      toast.success('daily briefing sent to your inbox')
    } catch (error) {
      console.error('Error sending test briefing:', error)
      toast.error(errorMessage(error) || 'failed to send daily briefing email')
    } finally {
      setSendingTestBriefing(false)
    }
  }

  const [deletingAccount, setDeletingAccount] = useState(false)
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false)

  const handleDeleteAccount = async () => {
    if (!confirmDeleteAccount) {
      setConfirmDeleteAccount(true)
      setTimeout(() => setConfirmDeleteAccount(false), 3000)
      return
    }
    setDeletingAccount(true)
    setConfirmDeleteAccount(false)
    try {
      let result = await deleteAccountAction()
      if (!result.ok) {
        // Deleting the account needs a recent MFA verification; prompt once and retry.
        if (!(await requestStepUp())) return
        result = await deleteAccountAction()
      }
      if (!result.ok) throw new Error('please verify your identity to delete your account')
      toast.success('account deleted — signing you out')
      clearLegacyVTOPClientState()
      await signOut({ callbackUrl: '/login' })
    } catch (error) {
      console.error('failed to delete account', error)
      toast.error(errorMessage(error) || 'failed to delete account')
    } finally {
      setDeletingAccount(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg md:text-xl font-semibold mb-4">general settings</h3>
        {error && <p role="alert">{error.message}</p>}
        {memory.error && <p role="alert">{memory.error.message}</p>}

        <div className="space-y-4">
          <div className="space-y-4 p-4 rounded-lg border border-border bg-muted/10">
            <h4 className="font-semibold text-base">chat features</h4>

            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
              <div className="space-y-0.5">
                <Label htmlFor="follow-up-suggestions" className="text-sm md:text-base">
                  follow-up suggestions
                </Label>
                <p className="text-xs md:text-sm text-muted-foreground">
                  get AI-suggested follow-up questions
                </p>
              </div>
              <Switch
                id="follow-up-suggestions"
                checked={preferences?.followUpSuggestions ?? true}
                disabled={disabled}
                onCheckedChange={followUpSuggestions => save({ followUpSuggestions })}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
              <div className="space-y-0.5">
                <Label htmlFor="memory-enabled" className="text-sm md:text-base">
                  memory & context
                </Label>
                <p className="text-xs md:text-sm text-muted-foreground">
                  remember conversation details for better context
                </p>
              </div>
              <Switch
                id="memory-enabled"
                checked={memory.enabled}
                disabled={memory.disabled}
                onCheckedChange={memory.toggle}
              />
            </div>
          </div>

          <div className="space-y-4 p-4 rounded-lg border border-border bg-muted/10">
            <h4 className="font-semibold text-base">daily briefing</h4>
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="briefing-time" className="text-sm md:text-base">
                    auto end time
                  </Label>
                  <p className="text-xs md:text-sm text-muted-foreground">
                    briefing closes automatically after this time every morning
                  </p>
                </div>
                <input
                  id="briefing-time"
                  type="time"
                  value={dailyBriefingSettings.dismissTime ?? '07:30'}
                  onChange={e => save({ dailyBriefing: { dismissTime: e.target.value } })}
                  disabled={disabled}
                  className="h-10 rounded-md border border-border bg-muted/40 px-3 text-sm text-foreground"
                />
              </div>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
              <div className="space-y-0.5">
                <Label htmlFor="briefing-email" className="text-sm md:text-base">
                  email summary
                </Label>
                <p className="text-xs md:text-sm text-muted-foreground">
                  send the briefing to your inbox when it ends
                </p>
              </div>
              <Switch
                id="briefing-email"
                checked={dailyBriefingSettings.emailEnabled ?? false}
                disabled={disabled}
                onCheckedChange={checked => save({ dailyBriefing: { emailEnabled: checked } })}
              />
            </div>
            {dailyBriefingSettings.emailEnabled && (
              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
                <div className="space-y-0.5">
                  <Label htmlFor="briefing-email-time" className="text-sm md:text-base">
                    email send time
                  </Label>
                  <p className="text-xs md:text-sm text-muted-foreground">
                    usually the same as dismiss time, customize if needed
                  </p>
                </div>
                <input
                  id="briefing-email-time"
                  type="time"
                  value={dailyBriefingSettings.emailTime ?? '07:30'}
                  onChange={e => save({ dailyBriefing: { emailTime: e.target.value } })}
                  disabled={disabled}
                  className="h-10 rounded-md border border-border bg-muted/40 px-3 text-sm text-foreground"
                />
              </div>
            )}
            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                disabled={!dailyBriefingSettings.emailEnabled || sendingTestBriefing}
                onClick={handleSendTestBriefing}
                className="rounded-full"
              >
                {sendingTestBriefing && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
                send test briefing
              </Button>
            </div>
          </div>
          <div className="space-y-4 p-4 rounded-lg border border-border bg-muted/10">
            <h4 className="font-semibold text-base">account</h4>
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-destructive/10 text-destructive p-3">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <p className="font-semibold text-sm md:text-base">delete account</p>
                  <p className="text-xs md:text-sm text-muted-foreground">
                    permanently delete your account and all data
                  </p>
                </div>
              </div>
              <Button
                variant="destructive"
                size="sm"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
                className={cn(
                  'w-full sm:w-auto',
                  confirmDeleteAccount ? 'bg-red-600 hover:bg-red-700' : ''
                )}
              >
                {deletingAccount ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> deleting…
                  </>
                ) : confirmDeleteAccount ? (
                  'confirm delete?'
                ) : (
                  'delete my account'
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>{' '}
    </div>
  )
}
