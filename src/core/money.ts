import { lang, locale, t, type Lang } from '../i18n'

// Les prix restent en euros dans les deux langues ; seule l'écriture change (« 1 234 € », « €1,234 »).
const formats = new Map<Lang, Intl.NumberFormat>()
const whole = () => {
  const l = lang()
  let f = formats.get(l)
  if (!f) formats.set(l, (f = new Intl.NumberFormat(locale(l), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })))
  return f
}

export const euros = (n: number): string => whole().format(Math.round(n))

export const signedEuros = (n: number): string => {
  const r = Math.round(n)
  if (r === 0) return t('money.same')
  return r > 0 ? t('money.more', { amount: euros(r) }) : t('money.less', { amount: euros(-r) })
}
