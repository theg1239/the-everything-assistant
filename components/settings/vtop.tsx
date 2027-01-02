import { Bones, Busy } from '@/components/ui/pending'
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Eye, EyeClosed } from '@/components/icons'
import { toast } from 'sonner'
import { savedLoginStatus } from '@/lib/campus/login-status'
import { VTOP_PASSWORD_MAX_LENGTH, vtopCredentialInputSchema } from '@/lib/vtop-credential-schema'
import {
  linkVTOPCredentials,
  unlinkVTOPCredentials,
  refreshVTOPCredentialStatus,
  useVTOPCredentialStatus,
  VTOPCredentialsRequestError,
} from '@/lib/vtop-credentials'
import { cn } from '@/lib/utils'
import { Confirm, Entry, field, iconButton, primary, Sheet } from './controls'

function LinkForm({ done }: { done: () => void }) {
  const status = useVTOPCredentialStatus()
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function link(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const input = vtopCredentialInputSchema.safeParse(
      Object.fromEntries(new FormData(e.currentTarget))
    )
    if (!input.success) {
      const [issue] = input.error.issues
      const wrong = e.currentTarget.elements.namedItem(String(issue?.path[0]))
      if (wrong instanceof HTMLElement) wrong.focus()
      return setError(issue?.message ?? 'check your login.')
    }
    setBusy(true)
    setError('')
    try {
      const linked = await linkVTOPCredentials(input.data.username, input.data.password)
      window.dispatchEvent(
        new CustomEvent('vtopCredentialsLinked', {
          detail: { username: linked.username ?? input.data.username },
        })
      )
      toast.success('login saved')
      done()
    } catch (err) {
      setError(
        err instanceof VTOPCredentialsRequestError ? err.message : 'couldn’t link VTOP. try again.'
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="space-y-4" noValidate onSubmit={link}>
      <label className="grid gap-1.5">
        VTOP username
        <input
          className={field}
          required
          name="username"
          defaultValue={status?.linked ? status.username : ''}
          autoComplete="username"
          autoCapitalize="characters"
          spellCheck={false}
        />
      </label>
      <div>
        <label htmlFor="link-password">VTOP password</label>
        <div className="relative mt-1.5">
          <input
            className={field + ' w-full pr-12'}
            id="link-password"
            name="password"
            required
            autoComplete="current-password"
            type={visible ? 'text' : 'password'}
            maxLength={VTOP_PASSWORD_MAX_LENGTH}
          />
          <button
            className={iconButton + ' absolute inset-y-0 right-0 my-auto'}
            type="button"
            aria-label={visible ? 'hide password' : 'show password'}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeClosed size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
      <div className="grid text-sm [&>*]:[grid-area:1/1]">
        <p className={cn('text-muted-foreground', error && 'invisible')}>
          your password is stored encrypted on our server. unlink VTOP in settings to remove it.
        </p>
        <p role="alert" className="text-destructive">
          {error}
        </p>
      </div>
      <button className={cn(primary, 'w-full sm:w-auto')} disabled={busy}>
        <Busy on={busy}>link VTOP</Busy>
      </button>
    </form>
  )
}

export function LinkDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: () => void }) {
  return (
    <Sheet title="link VTOP" close={onClose}>
      <LinkForm
        done={() => {
          onClose()
          onSubmit()
        }}
      />
    </Sheet>
  )
}

export function Vtop() {
  const link = useVTOPCredentialStatus()
  const check = useQuery({
    queryKey: ['vtop', 'link-check'],
    queryFn: async () => {
      const status = await refreshVTOPCredentialStatus()
      return status.linked ? savedLoginStatus() : null
    },
    retry: false,
    gcTime: 0,
  })
  if (!link)
    return check.isError ? (
      <Entry onClick={() => check.refetch()}>couldn’t check saved login. retry</Entry>
    ) : (
      <Bones of="VTOP link" widths={[38, 22, 54]} className="py-4" />
    )
  if (!link.linked) return <LinkForm done={() => void check.refetch()} />
  return (
    <div className="divide-y divide-border">
      <div className="py-4">
        {link.username}
        <small className="block text-muted-foreground">
          {check.isPending ? '\u00a0' : (check.data ?? 'login saved')}
        </small>
      </div>
      <Confirm
        label="unlink VTOP"
        action={async () => {
          await unlinkVTOPCredentials()
          window.dispatchEvent(new CustomEvent('vtopCredentialsUnlinked'))
          toast.success('VTOP unlinked')
        }}
      >
        attendance, timetable and marks will stop syncing.
      </Confirm>
    </div>
  )
}
