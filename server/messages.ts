import type { Context } from 'hono'
import type { Lang } from '../src/i18n'

/**
 * Messages que le serveur renvoie au navigateur (erreurs JSON, e-mail de connexion), en français et en anglais.
 * La langue vient de l'en-tête `x-lang` que le site envoie, sinon d'Accept-Language ; sans rien, le français.
 */
const FR = {
  tooBig: 'Demande trop grosse.',
  busyDay: 'Le conseiller a beaucoup travaillé aujourd’hui. Il revient demain, le reste du site marche toujours.',
  tooMany: 'Trop de demandes d’affilée. Réessaie dans quelques minutes.',
  noKey: 'Claude n’est pas branché sur ce site : il manque la clé du serveur.',
  claudeDown: 'Claude ne répond pas pour le moment. Réessaie dans un instant.',
  noChat: 'Le chat avec l’IA n’est pas branché ici.',
  shortAsk: 'Écris une demande de quelques phrases au plus.',
  aiDown: 'L’IA ne répond pas pour le moment.',
  noPriceSource: 'Prix du jour indisponibles : aucune source de prix n’est branchée.',
  unknownItem: 'Article ou magasin inconnu.',
  unknownPath: 'Adresse inconnue.',
  badEmail: 'Écris une adresse e-mail valable.',
  typo: 'L’adresse semble mal écrite. Voulais-tu dire {meant} ? Corrige-la puis recommence.',
  codeJustSent: 'Un code vient de partir. Attends une minute avant d’en demander un autre.',
  tooManyLogins: 'Trop de connexions en cours. Réessaie dans quelques minutes.',
  tooManyCodes: 'Trop de codes demandés. Réessaie plus tard.',
  mailSubject: 'Ton code Établi : {code}',
  mailText: "Ton code de connexion à Établi : {code}\n\nIl marche 10 minutes. Si tu n'as rien demandé, ignore ce message : personne ne peut se connecter sans ce code.",
  mailFailed: 'L’e-mail n’a pas pu partir. Réessaie dans un instant.',
  codeLength: 'Le code fait 6 chiffres.',
  codeExpired: 'Ce code a expiré. Demande-en un nouveau.',
  codeLast: 'Code incorrect, et c’était le dernier essai. Demande un nouveau code.',
  codeWrong: 'Code incorrect.',
  loginFailed: 'La connexion n’a pas pu être enregistrée. Réessaie dans un instant.',
  logoutFailed: 'La déconnexion n’a pas pu être enregistrée. Réessaie.',
  maintenance: 'Le site est arrêté le temps de réparer le registre ou les réglages. Rien n’a été perdu ni modifié. Réessaie plus tard.',
  payBusy: 'Trop de demandes de paiement d’affilée. Réessaie dans quelques minutes.',
  payDown: 'Le paiement ne répond pas pour le moment. Réessaie dans un instant.',
  noWallet: 'Portefeuille manquant. Recharge la page.',
  unknownPack: 'Paquet de crédits inconnu.',
  unknownPurchase: 'Achat inconnu.',
  purchaseNotFound: 'Achat introuvable.',
  badUnlock: 'Demande de déblocage invalide.',
  missingCredits: 'Il te manque {n} crédits.',
  badAssembly: 'Demande de montage invalide.',
  assemblyCost: 'Le montage en 3D coûte {price}. Il t’en manque {n}.',
  otherWallet: 'Ce lancement appartient à un autre portefeuille. Relance le montage.',
  eventTooBig: 'Événement trop gros.',
  noWebhookSecret: 'Le secret du webhook Stripe n’est pas donné au serveur.',
  badSignature: 'Signature invalide.',
  referralLogin: 'Connecte-toi pour avoir ton lien de parrainage.',
  referralDown: 'Le parrainage ne répond pas pour le moment. Réessaie dans un instant.',
  adviceFail: 'Je n’ai pas pu répondre à cette demande. Essaie de la formuler autrement.',
  packName: '{credits} Établi',
  packText: 'Des crédits pour débloquer tes configs. 1 000 crédits, c’est un setup complet.',
}

export type MessageKey = keyof typeof FR

const EN: Record<MessageKey, string> = {
  tooBig: 'Request too large.',
  busyDay: 'The advisor has worked a lot today. It will be back tomorrow; the rest of the site still works.',
  tooMany: 'Too many requests in a row. Try again in a few minutes.',
  noKey: 'Claude is not connected on this site: the server key is missing.',
  claudeDown: 'Claude is not answering right now. Try again in a moment.',
  noChat: 'The AI chat is not connected here.',
  shortAsk: 'Write a request of a few sentences at most.',
  aiDown: 'The AI is not answering right now.',
  noPriceSource: 'Today’s prices unavailable: no price source is connected.',
  unknownItem: 'Unknown item or store.',
  unknownPath: 'Unknown address.',
  badEmail: 'Enter a valid email address.',
  typo: 'The address looks misspelled. Did you mean {meant}? Fix it and try again.',
  codeJustSent: 'A code was just sent. Wait a minute before asking for another one.',
  tooManyLogins: 'Too many sign-ins in progress. Try again in a few minutes.',
  tooManyCodes: 'Too many codes requested. Try again later.',
  mailSubject: 'Your Établi code: {code}',
  mailText: 'Your Établi sign-in code: {code}\n\nIt works for 10 minutes. If you did not ask for it, ignore this message: nobody can sign in without this code.',
  mailFailed: 'The email could not be sent. Try again in a moment.',
  codeLength: 'The code has 6 digits.',
  codeExpired: 'This code has expired. Ask for a new one.',
  codeLast: 'Wrong code, and that was the last try. Ask for a new code.',
  codeWrong: 'Wrong code.',
  loginFailed: 'The sign-in could not be saved. Try again in a moment.',
  logoutFailed: 'The sign-out could not be saved. Try again.',
  maintenance: 'The site is stopped while the ledger or the settings are repaired. Nothing was lost or changed. Try again later.',
  payBusy: 'Too many payment requests in a row. Try again in a few minutes.',
  payDown: 'Payment is not answering right now. Try again in a moment.',
  noWallet: 'Wallet missing. Reload the page.',
  unknownPack: 'Unknown credit pack.',
  unknownPurchase: 'Unknown purchase.',
  purchaseNotFound: 'Purchase not found.',
  badUnlock: 'Invalid unlock request.',
  missingCredits: 'You need {n} more credits.',
  badAssembly: 'Invalid assembly request.',
  assemblyCost: 'The 3D assembly costs {price}. You need {n} more.',
  otherWallet: 'This launch belongs to another wallet. Start the assembly again.',
  eventTooBig: 'Event too large.',
  noWebhookSecret: 'The Stripe webhook secret is not set on the server.',
  badSignature: 'Invalid signature.',
  referralLogin: 'Sign in to get your referral link.',
  referralDown: 'Referrals are not answering right now. Try again in a moment.',
  adviceFail: 'I could not answer this request. Try rephrasing it.',
  packName: '{credits} for Établi',
  packText: 'Credits to unlock your builds. 1,000 credits is a full setup.',
}

const MESSAGES: Record<Lang, Record<MessageKey, string>> = { fr: FR, en: EN }

/** `x-lang` d'abord (le site l'envoie toujours), puis la langue préférée d'Accept-Language. Sans en-tête : français. */
export function langFrom(header: (name: string) => string | null | undefined): Lang {
  const asked = header('x-lang')?.trim().toLowerCase()
  if (asked === 'fr' || asked === 'en') return asked
  const accept = header('accept-language')
  if (!accept) return 'fr'
  const best = accept
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';')
      const q = Number(params.find((p) => p.trim().startsWith('q='))?.split('=')[1] ?? 1)
      return { tag: tag ?? '', q: Number.isFinite(q) ? q : 0 }
    })
    .filter((x) => x.tag && x.tag !== '*')
    .sort((a, b) => b.q - a.q)[0]
  // Comme le site : français pour toute variante de fr, anglais pour le reste.
  return !best || best.tag.startsWith('fr') ? 'fr' : 'en'
}

export const langOf = (c: Context): Lang => langFrom((name) => c.req.header(name))

export function message(lang: Lang, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return MESSAGES[lang][key].replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole))
}

/** Le message dans la langue de la requête. */
export const say = (c: Context, key: MessageKey, vars?: Record<string, string | number>) => message(langOf(c), key, vars)

export const SERVER_MESSAGES = MESSAGES
