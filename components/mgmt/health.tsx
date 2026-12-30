import { Alert, Check } from '@/components/icons'
import { readHealth } from '@/lib/mgmt/overview'
import { Fact } from './parts'

export async function Health() {
  const checks = await readHealth()
  return checks.map(({ name, ok, detail }) => (
    <Fact key={name} name={name}>
      <span className={'flex items-center justify-end gap-2' + (ok ? '' : ' text-destructive')}>
        {detail}
        {ok ? <Check size={16} className="text-primary" /> : <Alert size={16} />}
      </span>
    </Fact>
  ))
}
