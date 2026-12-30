import { WorkflowEntrypoint } from 'cloudflare:workers'
import { runNight, type Steps } from '../lib/dream/night'
import type { Night } from '../lib/dream/schedule'
import { lifetime, RequestLifetime } from './lifetime'

export class Overnight extends WorkflowEntrypoint {
  override async run(event: { payload: Night }, step: Steps) {
    await runNight(event.payload, {
      sleepUntil: (name, time) => step.sleepUntil(name, time),
      do: (name, options, run) =>
        step.do(name, options, async () => {
          const scope = new RequestLifetime()
          return lifetime.run(scope, async () => {
            try {
              return await run()
            } finally {
              await scope.finish()
            }
          })
        }),
    })
  }
}
