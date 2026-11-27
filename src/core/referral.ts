/**
 * Règle du parrainage, lue par le serveur (seul à créditer) et par l'affichage.
 * Le parrain gagne 500 crédits et le filleul 200, seulement au premier achat payé du filleul, jamais à l'inscription.
 * Se parrainer soi-même avec une deuxième adresse ne rapporte pas : 1 000 + 700 crédits pour 2,99 €, c'est moins
 * que le paquet de 10 000 crédits à 10 €.
 */
export const REFERRAL = {
  referrer: 500,
  referee: 200,
  /** Récompenses de parrain au plus sur `windowMs` glissants. */
  perMonth: 20,
  windowMs: 30 * 24 * 3600_000,
} as const

/** Huit caractères sans 0, 1, i, l ni o : un code qu'on peut dicter sans se tromper. */
export const REFERRAL_CODE = /^[a-hjkmnp-z2-9]{8}$/
export const REFERRAL_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

/** En attente du premier achat, gagné, repris (achat remboursé ou contesté), refusé (plafond du parrain atteint : le filleul a son bonus, pas le parrain). */
export type ReferralState = 'pending' | 'earned' | 'revoked' | 'refused'

/** Le parrainage d'un compte, tel que le navigateur a le droit de le voir (aucune adresse de filleul). */
export interface ReferralView {
  code: string
  invited: number
  rewards: { at: number; state: ReferralState; credits: number }[]
  /** L'état du parrainage de ce compte, s'il a lui-même été invité. */
  mine?: ReferralState | undefined
}
