import type { GroupConfig } from './group-config'

/**
 * Filter a full tool-registry down to a group's allowlist. Unknown names are
 * silently dropped so the caller can wire in MCP tools or provider tools
 * without breaking if a given group references something the registry hasn't
 * loaded yet. An empty `group.tools` means "return all tools", matching
 * Scira's behavior for the default group.
 */
const isRegistryKey = <Tools extends Record<string, unknown>>(
  registry: Tools,
  name: string
): name is Extract<keyof Tools, string> => name in registry

export function loadConfiguredTools<Tools extends Record<string, unknown>>(
  registry: Tools,
  group: GroupConfig
): Partial<Tools> {
  if (!group.tools || group.tools.length === 0) {
    return registry
  }
  const result: Partial<Tools> = {}
  for (const name of group.tools) {
    if (isRegistryKey(registry, name)) {
      result[name] = registry[name]
    }
  }
  return result
}
