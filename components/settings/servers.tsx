import { useState, type FormEvent } from 'react'
import { X } from '@/components/icons'
import { toast } from 'sonner'
import {
  addMCPConfig,
  getMCPConfigs,
  removeMCPConfig,
  updateMCPConfig,
  type MCPClientConfig,
} from '@/lib/mcp-config'
import { checkMCPServerUrl } from '@/lib/mcp-url-policy'
import { Confirm, Entry, field, iconButton, primary, Sheet, Toggle } from './controls'
import { SelectField } from '@/components/ui/select'

export function MCPServers() {
  const [servers, setServers] = useState(getMCPConfigs)
  const [editing, setEditing] = useState<MCPClientConfig | 'new' | null>(null)
  const [headers, setHeaders] = useState<[string, string][]>([])
  const server = editing === 'new' ? null : editing
  function edit(item: MCPClientConfig | 'new') {
    setHeaders(item === 'new' ? [] : Object.entries(item.headers ?? {}))
    setEditing(item)
  }
  function reload(expected: MCPClientConfig | null, removed?: string) {
    const saved = getMCPConfigs()
    setServers(saved)
    if (
      removed
        ? !saved.some(item => item.id === removed)
        : expected &&
          saved.some(item => item.id === expected.id && item.updatedAt === expected.updatedAt)
    ) {
      setEditing(null)
    } else toast.error('could not save servers on this device')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const name = String(data.get('name')).trim()
    if (!name) return void toast.error('enter a server name')
    const url = String(data.get('url')).trim()
    if (!checkMCPServerUrl(url).ok) return void toast.error('use a public https:// address')
    const values = Object.fromEntries(
      headers.map(([k, v]) => [k.trim(), v.trim()]).filter(([k, v]) => k && v)
    )
    const config = {
      name,
      url,
      transportType: data.get('transport') === 'sse' ? ('sse' as const) : ('http' as const),
      headers: Object.keys(values).length ? values : undefined,
    }
    reload(server ? updateMCPConfig(server.id, config) : addMCPConfig({ ...config, enabled: true }))
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">MCP servers</h3>
        <a
          className="py-3 text-sm text-primary"
          href="https://modelcontextprotocol.io/"
          target="_blank"
          rel="noopener noreferrer"
        >
          what is MCP?
        </a>
      </div>
      <p className="text-sm text-muted-foreground">
        {servers.length
          ? servers.filter(s => s.enabled).length + ' of ' + servers.length + ' enabled'
          : 'no servers on this device'}
      </p>
      {servers.map(item => (
        <section key={item.id} className="border-b border-border py-2">
          <Toggle
            label={item.name}
            checked={item.enabled}
            onChange={enabled => reload(updateMCPConfig(item.id, { enabled }))}
          />
          <p className="text-sm">
            {item.transportType.toUpperCase()} · {item.url}
          </p>
          <details className="text-sm">
            <summary className="cursor-pointer py-3 text-muted-foreground">server details</summary>
            <p>added {new Date(item.createdAt).toLocaleDateString()}</p>
            {item.headers && <p>headers · {Object.keys(item.headers).join(', ')}</p>}
            <Entry onClick={() => edit(item)}>edit server</Entry>
            <Confirm
              label="remove server"
              action={() => {
                if (!removeMCPConfig(item.id)) throw new Error()
                reload(null, item.id)
              }}
            >
              remove {item.name} from this device?
            </Confirm>
          </details>
        </section>
      ))}
      <button className={primary + ' mt-4'} onClick={() => edit('new')}>
        add MCP server
      </button>
      {editing && (
        <Sheet title={server ? 'edit server' : 'add MCP server'} close={() => setEditing(null)}>
          <form className="space-y-4 [&_label]:grid [&_label]:gap-1.5" onSubmit={submit}>
            <label>
              name
              <input
                className={field}
                id="mcp-name"
                name="name"
                required
                defaultValue={server?.name}
              />
            </label>
            <label>
              transport
              <SelectField
                className={field}
                label="transport"
                name="transport"
                start={server?.transportType ?? 'http'}
                options={[
                  { value: 'http', label: 'HTTP' },
                  { value: 'sse', label: 'SSE' },
                ]}
              />
            </label>
            <label>
              URL
              <input
                id="mcp-url"
                className={field}
                name="url"
                type="url"
                required
                defaultValue={server?.url}
              />
            </label>
            {headers.map((pair, index) => (
              <div key={index} className="flex flex-wrap items-center gap-2">
                {pair.map((value, i) => (
                  <input
                    key={i}
                    aria-label={i ? 'header value' : 'header name'}
                    type={i ? 'password' : 'text'}
                    placeholder={i ? 'value' : 'name'}
                    className={field + ' flex-[1_1_7rem]'}
                    value={value}
                    onChange={e =>
                      setHeaders(
                        headers.map((h, j) =>
                          j !== index ? h : i ? [h[0], e.target.value] : [e.target.value, h[1]]
                        )
                      )
                    }
                  />
                ))}
                <button
                  type="button"
                  className={iconButton}
                  aria-label="remove header"
                  onClick={() => setHeaders(headers.filter((_, i) => i !== index))}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="min-h-[2.75rem] text-primary"
              onClick={() => setHeaders([...headers, ['', '']])}
            >
              add header
            </button>
            <p className="text-sm text-muted-foreground">
              headers are saved on this device. only add servers you trust.
            </p>
            <button className={primary}>{server ? 'save' : 'add server'}</button>
          </form>
        </Sheet>
      )}
    </>
  )
}
