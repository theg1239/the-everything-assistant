import { createHmac } from 'node:crypto'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { hexEquals } from '../code-hash'
import { escapeHtml } from '../email/send'
import type { Letter } from './check'

type Action = 'up' | 'down' | 'unsubscribe'
type Node = { type: string; value?: string; children?: Node[]; ordered?: boolean | null }

function render(node: Node, html: boolean): string {
  const children = node.children?.map(child => render(child, html)).join('') ?? ''
  const text = html ? escapeHtml(node.value ?? '') : (node.value ?? '')
  switch (node.type) {
    case 'text':
      return text
    case 'inlineCode':
      return html ? '<code>' + text + '</code>' : text
    case 'code':
      return html ? '<pre style="white-space:pre-wrap">' + text + '</pre>' : text + '\n\n'
    case 'break':
      return html ? '<br>' : '\n'
    case 'heading':
      return html
        ? '<h2 style="font-size:21px;line-height:1.35;margin:0 0 14px">' + children + '</h2>'
        : children + '\n\n'
    case 'paragraph':
      return html ? '<p style="margin:0 0 18px">' + children + '</p>' : children + '\n\n'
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
        ? '<' + tag + ' style="padding-left:24px">' + children + '</' + tag + '>'
        : children + '\n'
    }
    case 'listItem':
      return html ? '<li>' + children + '</li>' : '- ' + children.trim() + '\n'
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
  const body = fromMarkdown(mail.body)
  const text =
    render(body, false).trim() +
    '\n\nopen your hub: ' +
    hub +
    '\n\nhelpful: ' +
    up +
    '\nnot helpful: ' +
    down +
    '\nunsubscribe: ' +
    stop
  const html = `<!doctype html><html lang="en"><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>:root{color-scheme:light dark}a{color:inherit}
@media(prefers-color-scheme:dark){body,.paper{background:#191a19!important;color:#f4f3ed!important}.small,.small a{color:#bbbdb8!important}.hub{color:#97d6bf!important}}
</style></head><body style="margin:0;background:#fafaf7;color:#262824">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" class="paper" style="background:#fafaf7;padding:36px 24px">
<!--[if mso]><table role="presentation" width="540"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;text-align:left;font-family:Arial,sans-serif">
<tr><td class="small" style="font-size:14px;line-height:22px;color:#626761;padding-bottom:30px">the everything assistant</td></tr>
<tr><td style="font-size:18px;line-height:28px;overflow-wrap:anywhere">${render(body, true)}</td></tr>
<tr><td style="padding:6px 0 36px"><a class="hub" href="${escapeHtml(hub)}" style="font-size:16px;color:#24654e;text-decoration:underline">open your hub &rarr;</a></td></tr>
<tr><td class="small" style="border-top:1px solid #858883;padding-top:16px;font-size:14px;line-height:44px;color:#626761">useful?
<a href="${escapeHtml(up)}" aria-label="helpful" style="display:inline-block;width:44px;text-align:center;font-size:18px;text-decoration:none">👍</a><a href="${escapeHtml(down)}" aria-label="not helpful" style="display:inline-block;width:44px;text-align:center;font-size:18px;text-decoration:none">👎</a>
&nbsp; <a href="${escapeHtml(stop)}" style="color:#626761;text-decoration:underline">unsubscribe</a></td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`
  return {
    html,
    text,
    headers: {
      'List-Unsubscribe': '<' + stop + '>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  }
}
