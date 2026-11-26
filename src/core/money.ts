const whole = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

export const euros = (n: number): string => whole.format(Math.round(n))

export const signedEuros = (n: number): string => {
  const r = Math.round(n)
  if (r === 0) return 'même prix'
  return r > 0 ? `${euros(r)} de plus` : `${euros(-r)} de moins`
}
