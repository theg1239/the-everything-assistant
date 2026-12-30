/** The paper our emails are written on. The street drawing is coloured to stand on it. */
export const paper = { light: '#ebe8f2', dark: '#0f1524' }
const ground = { light: '#d6d1e3', dark: '#1a2338' }
const ink = { light: '#101223', dark: '#f3f5fd' }
const quiet = { light: '#3d3f57', dark: '#b7c1d5' }
const accent = { light: '#4c28a9', dark: '#bda3ff' }

const site = () =>
  process.env.NEXTAUTH_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  'https://www.everything-assistant.com'

export function escapeHtml(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** The line that says the point. Everything after it is set smaller. */
export const lead = (html: string) =>
  `<p style="margin:0 0 20px;font-size:24px;line-height:32px;letter-spacing:-.01em">${html}</p>`

const button =
  'display:inline-block;border:0;border-radius:12px;padding:13px 22px;font-size:16px;line-height:22px;font-weight:500;color:#fff;background:' +
  accent.light

export const linkButton = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px"><tr><td class="button" bgcolor="${accent.light}" style="border-radius:12px"><a class="button" href="${escapeHtml(href)}" style="${button};text-decoration:none">${label}</a></td></tr></table>`

export const formButton = (label: string) =>
  `<form method="post" style="margin:28px 0 0"><button class="button" name="confirm" value="yes" style="${button};font-family:inherit;cursor:pointer">${label}</button></form>`

/** One look for every email, and for the pages its links open. Tables and inline styles, for Outlook and Gmail. */
export function layout({
  title,
  body,
  footer = '',
  base = site(),
}: {
  title: string
  body: string
  footer?: string
  base?: string
}) {
  const street = (theme: 'light' | 'dark') =>
    escapeHtml(new URL(`/previews/street-${theme}.png`, base).href)
  const image = 'width:100%;max-width:560px;height:auto;border:0'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>:root{color-scheme:light dark}
@media(prefers-color-scheme:dark){.paper{background:${paper.dark}!important;color:${ink.dark}!important}.ground{background:${ground.dark}!important}.quiet,.quiet a{color:${quiet.dark}!important}.button{background:${accent.dark}!important;color:${paper.dark}!important}.day{display:none!important}.night{display:block!important}}
</style></head><body class="ground" style="margin:0;padding:0;background:${ground.light}">
<table role="presentation" class="paper" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${paper.light};color:${ink.light};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td align="center" style="padding:44px 24px 0">
<!--[if mso]><table role="presentation" width="560"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;text-align:left">
<tr><td style="font-size:17px;line-height:27px;overflow-wrap:anywhere">${body}</td></tr>
<tr><td style="padding-top:56px;font-size:0;line-height:0"><img class="day" src="${street('light')}" alt="" width="560" style="display:block;${image}"><!--[if !mso]><!--><img class="night" src="${street('dark')}" alt="" width="560" style="display:none;${image}"><!--<![endif]--></td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
<tr><td class="ground" align="center" style="background:${ground.light};padding:20px 24px 28px">
<!--[if mso]><table role="presentation" width="560"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;text-align:left"><tr><td class="quiet" style="font-size:14px;line-height:28px;color:${quiet.light}">${footer}the everything assistant</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`
}

export const quietLink = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;padding:4px 8px;margin:-4px 0;color:${quiet.light};text-decoration:underline;text-underline-offset:3px">${label}</a>`

/** An email that is one six digit code. */
export function codeMail(reason: string, code: string) {
  const rest = 'it works for 10 minutes. if you did not ask for it, ignore this email.'
  return {
    text: `${reason}: ${code}\n\n${rest}`,
    html: layout({
      title: reason,
      body:
        lead(reason) +
        `<p style="margin:0 0 20px;font-size:44px;line-height:52px;letter-spacing:.08em;font-variant-numeric:tabular-nums">${code}</p>` +
        `<p style="margin:0">${rest}</p>`,
    }),
  }
}
