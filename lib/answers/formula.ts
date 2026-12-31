const binary: Record<string, [number, (a: number, b: number) => number]> = {
  '==': [1, (a, b) => +(a === b)],
  '!=': [1, (a, b) => +(a !== b)],
  '<': [2, (a, b) => +(a < b)],
  '>': [2, (a, b) => +(a > b)],
  '<=': [2, (a, b) => +(a <= b)],
  '>=': [2, (a, b) => +(a >= b)],
  '+': [3, (a, b) => a + b],
  '-': [3, (a, b) => a - b],
  '*': [4, (a, b) => a * b],
  '/': [4, (a, b) => a / b],
  '%': [4, (a, b) => a % b],
}
const functions: Record<string, (...args: number[]) => number> = {
  min: Math.min,
  max: Math.max,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
}

export function evaluate(source: string, inputs: ReadonlyMap<string, number>): number | undefined {
  if (source.length > 256) return
  const tokens = source.match(/\d+(?:\.\d+)?|\.\d+|[a-zA-Z_]\w*|[!<>=]=|\S/g) ?? []
  let at = 0
  function take(token: string) {
    if (tokens[at] !== token) return false
    at++
    return true
  }
  function requireToken(token: string) {
    if (!take(token)) throw Error('invalid expression')
  }
  function parse(level = 0, depth = 0): number {
    if (depth > 16) throw Error('expression too deep')
    const next = (priority = 0) => parse(priority, depth + 1)
    const token = tokens[at++]
    if (!token) throw Error('missing operand')
    let value: number
    if (token === '(') {
      value = next()
      requireToken(')')
    } else if (token === '-' || token === '+') {
      value = (token === '-' ? -1 : 1) * next(5)
    } else if (/^[.\d]/.test(token)) {
      value = Number(token)
    } else if (Object.hasOwn(functions, token) && take('(')) {
      const args = [next()]
      while (take(',')) args.push(next())
      requireToken(')')
      if (args.length > 1 && token !== 'min' && token !== 'max') throw Error('wrong arity')
      value = args.every(Number.isFinite) ? functions[token]!(...args) : NaN
    } else {
      if (!/^[a-zA-Z]\w*$/.test(token) || token === 'constructor' || !inputs.has(token))
        throw Error('unknown name')
      value = inputs.get(token)!
    }
    while (Object.hasOwn(binary, tokens[at] ?? '')) {
      const [priority, apply] = binary[tokens[at]!]!
      if (priority < level) break
      at++
      const right = next(priority + 1)
      value = Number.isFinite(value) && Number.isFinite(right) ? apply(value, right) : NaN
    }
    if (level === 0 && take('?')) {
      const yes = next()
      requireToken(':')
      const no = next()
      return !Number.isFinite(value) ? NaN : value ? yes : no
    }
    return value
  }
  try {
    const result = parse()
    return at === tokens.length && Number.isFinite(result) ? result : undefined
  } catch {
    return undefined
  }
}

export function figure(value: string | number | undefined, unit = '') {
  if (value === undefined) return 'not available'
  const gap = /^[\p{L}\d]/u.test(unit) ? ' ' : ''
  return (typeof value === 'number' ? Number(value.toFixed(2)) : value) + gap + unit
}
