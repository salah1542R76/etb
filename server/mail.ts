/** Un e-mail en texte simple : le code de connexion n'a besoin de rien d'autre. */
export interface Mail {
  to: string
  subject: string
  text: string
}

export interface Mailer {
  send(mail: Mail): Promise<void>
}

export interface ResendOptions {
  /** Clé de l'API Resend (`re_…`). */
  apiKey: string
  /** Expéditeur, par exemple `Établi <code@tondomaine.fr>`. `onboarding@resend.dev` n'écrit qu'à l'adresse du compte Resend. */
  from: string
  fetch?: typeof globalThis.fetch
}

/** Envoi par Resend (https://resend.com), le même code sur Node et sur Cloudflare. */
export function resendMailer({ apiKey, from, fetch = globalThis.fetch }: ResendOptions): Mailer {
  return {
    async send({ to, subject, text }) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject, text }),
        signal: AbortSignal.timeout(10_000),
      })
      // Le détail de l'erreur (domaine non vérifié, clé fausse) est dans le corps : il aide à réparer, il reste dans les journaux.
      if (!res.ok) throw new Error(`Resend a refusé l’envoi (${res.status}) : ${(await res.text().catch(() => '')).slice(0, 300)}`)
    },
  }
}
