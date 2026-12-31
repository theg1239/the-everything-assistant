import { createHmac } from 'node:crypto'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { hexEquals } from '../code-hash'
import { escapeHtml, layout, lead, linkButton, quietLink } from '../email/layout'
import type { Letter } from './check'

type Action = 'up' | 'down' | 'unsubscribe'
type Node = { type: string; value?: string; children?: Node[]; ordered?: boolean | null }

function render(node: Node, html: boolean): string {
  const children = node.children?.map(child => render(child, html)).join('') ?? ''
  const text = html ? escapeHtml(node.value ?? '') : (node.value ?? '')
  switch (node.type) {
    case 'text':
      return html ? text.replaceAll('\n', '<br>') : text
    case 'inlineCode':
      return html ? '<code>' + text + '</code>' : text
    case 'code':
      return html ? '<pre style="white-space:pre-wrap">' + text + '</pre>' : text + '\n\n'
    case 'break':
      return html ? '<br>' : '\n'
    case 'heading':
      return html
        ? '<h2 style="font-size:17px;line-height:27px;font-weight:600;margin:24px 0 6px">' +
            children +
            '</h2>'
        : children + '\n\n'
    case 'paragraph':
      return html ? '<p style="margin:0 0 16px">' + children + '</p>' : children + '\n\n'
    case 'emphasis':
      return html ? '<em>' + children + '</em>' : children
    case 'strong':
      return html ? '<strong>' + children + '</strong>' : children
    case 'blockquote':
      return html
        ? '<blockquote style="border-left:2px solid #999;padding-left:14px;margin:12px 0">' +
            children +
            '</blockquote>'
        : children
    case 'list': {
      const tag = node.ordered ? 'ol' : 'ul'
      return html
        ? '<' + tag + ' style="margin:0 0 16px;padding-left:22px">' + children + '</' + tag + '>'
        : children + '\n'
    }
    case 'listItem':
      return html
        ? '<li style="margin:0 0 6px">' +
            (node.children ?? [])
              .map(child =>
                child.type === 'paragraph'
                  ? (child.children ?? []).map(part => render(part, true)).join('')
                  : render(child, true)
              )
              .join('') +
            '</li>'
        : '- ' + children.trim() + '\n'
    case 'thematicBreak':
      return html ? '<hr>' : '\n'
    default:
      return children
  }
}

function sign(id: string, action: Action, secret: string) {
  if (!secret) throw new Error('missing signing key')
  return createHmac('sha256', secret)
    .update(JSON.stringify(['hub-mail', id, action]))
    .digest('hex')
}

export function readLink(url: URL, secret = process.env.NEXTAUTH_SECRET) {
  const id = url.searchParams.get('id')
  const action = url.searchParams.get('action')
  const token = url.searchParams.get('token') ?? ''
  if (!id || id.length > 160 || !/^[a-f0-9]{64}$/.test(token)) return null
  if (action !== 'up' && action !== 'down' && action !== 'unsubscribe') return null
  return hexEquals(sign(id, action, secret), token) ? ({ id, action } as const) : null
}

export function renderMail(
  mail: Letter,
  id: string,
  base = process.env.NEXTAUTH_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    'https://www.everything-assistant.com',
  secret = process.env.NEXTAUTH_SECRET
) {
  function link(action: Action) {
    const url = new URL('/api/hub/mail', base)
    url.search = new URLSearchParams({ id, action, token: sign(id, action, secret) }).toString()
    return url.href
  }
  const hub = new URL('/hub', base).href
  const up = link('up'),
    down = link('down'),
    stop = link('unsubscribe')
  const letter = fromMarkdown(mail.body)
  const [first, ...rest] = letter.children
  const opens = first?.type === 'paragraph' && render(first, false).trim().length <= 140
  const body = opens
    ? lead(first.children.map(child => render(child, true)).join('')) +
      render({ type: 'root', children: rest }, true)
    : render(letter, true)
  return {
    html: layout({
      title: mail.subject,
      body: body + linkButton(hub, 'open your hub'),
      footer: `was this useful?${quietLink(up, 'yes')}${quietLink(down, 'no')}${quietLink(stop, 'unsubscribe')}<br>`,
      base,
    }),
    text: `${render(letter, false).trim()}

open your hub: ${hub}

useful: ${up}
not useful: ${down}
unsubscribe: ${stop}`,
    headers: {
      'List-Unsubscribe': '<' + stop + '>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  }
}
