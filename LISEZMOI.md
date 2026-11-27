# Établi

Compose un PC et un setup selon un budget, des goûts et des magasins, et le montre en 3D.

## Lancer chez toi

Il faut Node 22.9 ou plus récent (déjà sur ce PC).

```powershell
npm install
npm run dev
```

Puis ouvre http://localhost:5173

## Ce que tu peux faire dans le site

- **Clair, sombre ou automatique** : le bouton lune ou soleil en haut à droite, ou Réglages. Le sombre allume aussi la nuit dans la pièce.
- **Sons** : un petit son à chaque geste (touche, choix, interrupteur, ouverture d'une pièce). Ils sont synthétisés dans la page, rien à télécharger. Coupe-les avec le bouton haut-parleur ou dans Réglages.
- **Configs prêtes** sous le premier écran : Premier PC, Tout neuf, Équilibré, Blanc, Calme, Stream, Création, Bureau. Un clic remplit le budget et les goûts.
- **Annuler et rétablir** (Ctrl+Z, Ctrl+Maj+Z) pour revenir sur un changement de budget, de pièce ou de style.
- **La pièce** : fenêtre sur la ville (jour et nuit), rideaux qui bougent, poussière dans le soleil, horloge à l'heure, vinyle qui tourne, tasse qui fume, robot aspirateur qui fait sa ronde, chat que tu peux caresser. Clique le lampadaire pour allumer ou éteindre. Murs : Clairs, Forêt ou Minuit (Réglages).
- **Visite guidée** (bouton lecture) : la caméra passe d'une pièce du PC à l'autre toute seule. **Photo** (bouton appareil) : enregistre l'image de la pièce en PNG.
- **Configurations par usage** : Petit prix malin, Meilleur rapport (neuf), Esport, Jeux en 4K, Rendu 3D. Les budgets viennent d'un balayage du catalogue, là où la puissance par euro est la meilleure.
- **Images par seconde** (étape « Ton PC ») : choisis la netteté (1080p, 1440p, 4K) et la qualité (bas, moyen, élevé, ultra), puis un jeu. La caméra zoome sur l'écran et une mini-simulation tourne au rythme annoncé, compteur compris. Les chiffres partent de mesures publiées (Notebookcheck, TechSpot), ajustées à la carte, à la résolution et à la qualité de ton PC, avec une fourchette. Les sources sont listées sous « D'où viennent ces chiffres ». Quand une carte est trop loin de toute mesure publiée (plus de 3 fois plus puissante, par exemple pour Red Dead Redemption 2, mesuré seulement sur une carte de 2019), la ligne dit « Trop loin des mesures » au lieu de deviner. Fortnite s’appuie sur 40 mesures de ComputerBase (2024). Valorant, Apex, Rocket League, Warzone et Minecraft n’ont que des mesures minces ou anciennes : leur chiffre est une estimation large, avec un « À savoir » qui dit ce qui est déduit (plafond du processeur posé par Établi, réglages extrapolés). GTA VI n’a aucun chiffre : pas de version PC. Les mesures sont dans `src/core/games.ts` : ajoute une ligne `rows(...)` avec sa source pour compléter un jeu.
- **Budget total** (écran « Besoin ») : tape un budget global, Établi le sépare entre le PC et le reste (écran, bureau, chaise), la part du reste grandissant avec le budget. On ne paie plus 64 Go de mémoire pour jouer.
- **Stockage** : clique sur le SSD pour voir une jauge. Ajoute des jeux (tailles lues sur Steam, sinon marquées « environ ») pour sentir ce que représentent 500 Go, 1 To ou 2 To.
- **Crédits et déblocage** (quand Stripe est branché, voir plus bas) : la config est gratuite à regarder, le détail se débloque avec des crédits. Le PC montre d’abord le processeur et la carte graphique, chaque partie du setup un article, le reste est verrouillé. 1 000 crédits paient un setup complet, 500 le PC seul.
- **Électricité** : la fiche du PC estime la consommation par an et ce que ça coûte.

## Brancher Claude

Sans clé, tout marche sauf deux choses : la conversation libre et la recherche d'annonces.

1. Crée une clé sur https://platform.claude.com (rubrique API keys).
2. Copie `.env.example` en `.env` et colle la clé après `ANTHROPIC_API_KEY=`.
3. Relance `npm run dev`.

La clé reste sur le serveur, jamais dans la page. Ne mets jamais `.env` en ligne : il est déjà dans `.gitignore`.

### Ce que ça coûte

Tu paies Anthropic à l'usage. Le site limite les appels : 25 par visiteur et par heure, 200 par jour en tout. Change `AI_CALLS_PER_DAY` et `AI_CALLS_PER_VISITOR_HOUR` pour régler. Pose aussi un plafond de dépense dans la console Anthropic avant d'ouvrir le site au public. Une recherche d'annonces coûte plus qu'une question : jusqu'à trois appels à Claude et quatre recherches web (0,01 $ chacune), plus le texte lu. Elle compte pour un seul appel dans les plafonds. Mets `AI_CALLS_PER_DAY=0` pour couper Claude.

## Se faire payer avec des crédits (Stripe)

Sans clé Stripe, le site reste entièrement ouvert, comme avant. Avec une clé, la config se regarde gratuitement mais son détail (les pièces et où les acheter) se débloque avec des crédits.

### Les tarifs

| Paquet | Prix | Setups complets |
| --- | --- | --- |
| 1 000 crédits | 2,99 € | 1 |
| 2 000 crédits | 5 € | 2 |
| 5 000 crédits | 7 € | 5 |
| 10 000 crédits | 10 € | 10 |

| Ce qu’on débloque | Crédits |
| --- | --- |
| Le PC | 500 |
| Écran et périphériques (écran, clavier, souris, tapis, casque, micro, webcam, enceintes) | 400 |
| Bureau et confort (bureau, chaise, bras, lampe) | 300 |
| Le setup complet | 1 000 |

À l’unité, les trois font 1 200 : le setup complet fait économiser 200 crédits. Prendre deux sections ensemble coûte aussi moins que de les prendre l’une après l’autre (cinq sixièmes de leur somme, arrondis aux 50 au-dessus), et acheter en plusieurs fois ne coûte jamais moins que tout d’un coup. Tout est dans `src/core/credits.ts` : change un nombre, relance, le site et le serveur suivent.

Avant de lancer, fais le compte des frais : Stripe prend 1,5 % + 0,25 € sur une carte européenne standard (page [tarifs Stripe France](https://stripe.com/fr/pricing)), un peu plus sur les cartes premium ou hors Europe. Sur le paquet à 2,99 €, il reste environ 2,70 €.

### Ce qui est gratuit, ce qui est verrouillé

- Gratuit : l’étape Besoin, le total, la 3D de la pièce, les images par seconde.
- Aperçu : le processeur et la carte graphique du PC, l’écran des périphériques, la chaise du confort. Le reste montre le nom de la catégorie et une barre grise.
- Verrouillé : le détail des autres pièces, leurs prix, les liens d’achat, la liste « À acheter » pour ces pièces.
- Un déblocage vaut pour une config : mêmes usage, budget, netteté, magasins et goûts. Changer une pièce à la main reste gratuit. Changer le budget du PC verrouille de nouveau le PC (le setup reste débloqué), changer le budget du setup verrouille de nouveau le setup.

### Le brancher, pas à pas

Fais d’abord tout en **mode test** : l’interrupteur « Mode test » en haut du tableau de bord Stripe. Aucun vrai argent ne bouge.

1. Sur https://dashboard.stripe.com, ouvre Développeurs, puis Clés API. Copie la **clé secrète** (`sk_test_…`, bouton Révéler). Pas la clé publiable `pk_…` : le serveur la refuse. Une clé restreinte `rk_test_…` marche aussi, avec le droit d’écriture sur « Checkout Sessions ».
2. Dans `.env` (copié de `.env.example`) : `STRIPE_SECRET_KEY=sk_test_…`. Relance `npm run dev`. Le bouton des crédits apparaît en haut à droite. Le site n’affiche rien de particulier en mode test : pour savoir dans quel mode il est, ouvre `/api/wallet` (`"payments":"test"` ou `"live"`).
3. Ouvre le panneau, choisis un paquet, paie avec la carte `4242 4242 4242 4242`, une date à venir et un code au choix. Tu reviens sur le site avec les crédits ajoutés.
4. Facultatif en local, mais c’est le filet de sécurité si la personne ferme l’onglet avant de revenir : installe la [Stripe CLI](https://docs.stripe.com/stripe-cli), lance `stripe listen --forward-to localhost:8787/api/stripe/webhook`, copie le `whsec_…` qu’elle affiche dans `.env` sous `STRIPE_WEBHOOK_SECRET=`, relance.

### Passer en ligne et en réel

1. Active ton compte Stripe pour de vrai (identité, compte bancaire), puis désactive « Mode test ».
2. Récupère la clé `sk_live_…`.
3. Développeurs, Webhooks, Ajouter un endpoint : l’adresse est `https://TON-SITE/api/stripe/webhook`, les événements sont `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded` et `charge.dispute.created`. Copie le secret de signature `whsec_…`. Les webhooks du mode test et du mode réel sont séparés : refais l’étape en mode réel.
4. Chez l’hébergeur, donne ces variables : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PUBLIC_URL` (l’adresse du site avec https, sans barre à la fin) et `DATA_DIR` (le dossier du disque durable, voir plus bas).
5. Refais un achat de test avec une vraie carte à 2,99 € et rembourse-le depuis Stripe : les crédits de l’achat sont repris.

Les plafonds d’appels (par visiteur et par jour) se basent sur l’adresse du visiteur lue dans les en-têtes de l’hébergeur : héberge-toi derrière un proxy qui les écrase (Render et Cloudflare le font), sinon un visiteur peut les falsifier. Le plafond du jour borne les dégâts, et un achat payé est de toute façon crédité par le webhook, qui n’a pas de plafond.

Au démarrage, le serveur refuse une clé qui n’est pas une clé Stripe ou qui est publique. Avec une clé réelle, il refuse aussi de démarrer sans `STRIPE_WEBHOOK_SECRET` et sans `PUBLIC_URL` (un client qui paie puis ferme la page ne doit jamais perdre ses crédits). Il prévient s’il manque le dossier des données.

### Où sont les crédits

Dans un fichier, `ledger.json`, dans le dossier `DATA_DIR` (`./data` par défaut). Il est écrit à chaque mouvement (achat, déblocage, remboursement), avec un journal de tous les mouvements. **Ce dossier doit être sur un disque durable** : sur un hébergeur qui efface les fichiers à chaque redémarrage, les clients perdraient leurs crédits. Si le fichier est abîmé, le serveur refuse de démarrer plutôt que de repartir de zéro. Un seul serveur à la fois. Chaque écriture force le fichier sur le disque et garde l’état d’avant dans `ledger.json.bak`. Copie le fichier de temps en temps. Chaque achat est aussi chez Stripe, avec l’identifiant du portefeuille dans ses métadonnées.

### Comment une personne retrouve ses crédits

Pas de compte : le navigateur garde un code secret, et le serveur n’en connaît que l’empreinte. Le panneau des crédits l’affiche (« Code de récupération ») pour le copier et le coller sur un autre appareil. **Effacer les données du navigateur sans l’avoir copié fait perdre l’accès aux crédits.** Dis-le dans ta page de vente. Restaurer un code demande une confirmation et garde le code de l’ancien portefeuille, pour qu’on ne puisse pas t’inciter à remplacer le tien sans le voir. On ne peut pas acheter dans un cadre (aperçu intégré) ni en navigation privée, où le code serait perdu au retour de la page de paiement.

### Ce que le cadenas protège, et ce qu’il ne protège pas

Le catalogue et le calcul des configs tournent dans le navigateur. Le cadenas est donc dans l’interface : quelqu’un qui sait ouvrir les outils du navigateur peut lire les pièces d’une config verrouillée, et la 3D montre déjà les marques sur les pièces. Pour un public de débutants à 2,99 €, c’est le bon compromis. Le rendre étanche demande de calculer les configs sur le serveur et de ne renvoyer que ce qui est payé, ce qui est un autre chantier. Le conseiller Claude ne reçoit que la partie de la config que la personne a payée (le reste est retiré côté serveur) et il a la consigne de ne rien deviner ; il connaît pourtant le catalogue public, comme tout le monde. Ce qui est protégé pour de bon : l’argent. Les prix, les crédits et les déblocages sont décidés et comptés par le serveur, jamais par la page. Avant que le serveur ait répondu (une fraction de seconde au chargement), tout est ouvert : c’est voulu, pour ne pas faire clignoter un site sans paiement. Si le serveur ne répond pas du tout, le site s’ouvre aussi.

### Remboursements et litiges

Un remboursement **complet** d’un achat depuis Stripe, ou une contestation de paiement (litige) sur cet achat, reprend ses crédits, jusqu’à ce qu’il en reste : ce qui a déjà été dépensé en déblocages reste débloqué. Si le remboursement arrive avant que l’achat ait été crédité, l’achat ne donne rien. Un remboursement partiel ne reprend rien. Le serveur ne gère ni la perte du litige ni les frais : regarde dans Stripe, et corrige `ledger.json` à la main si besoin.

## Mettre en ligne gratuitement (Cloudflare)

Le chemin gratuit, avec paiements : tout est expliqué pas à pas dans `GUIDE-HEBERGEMENT-GRATUIT.pdf`. En bref :

1. `npm install`, puis `npx wrangler login`, puis `npm run deploy`. Le site est public à `https://etabli.TON-COMPTE.workers.dev`.
2. Les clés se donnent à Cloudflare, jamais dans un fichier : `npx wrangler secret put STRIPE_SECRET_KEY` (puis `STRIPE_WEBHOOK_SECRET`, `PUBLIC_URL`, `ADMIN_TOKEN`, et `ANTHROPIC_API_KEY` si tu veux Claude).
3. Webhook Stripe : `https://TON-SITE/api/stripe/webhook`, avec les quatre événements listés plus haut.

Comment ça marche : `wrangler.jsonc` sert les pages depuis `dist/` et envoie toutes les adresses `/api/` à `server/cloudflare.ts`. Elles arrivent toutes dans UN SEUL Durable Object (`Etabli`), qui garde le registre des crédits en mémoire et l'écrit dans son stockage durable (découpé en morceaux de 100 000 caractères, écrits d'un seul coup). C'est l'équivalent de `ledger.json` : un seul exemplaire, les mouvements passent un par un. Ne supprime ni ne renomme jamais cette classe ni la ligne `migrations` : ce serait effacer les crédits.

Limites à connaître : le registre est réécrit en entier à chaque mouvement et son journal garde les 5 000 derniers (`JOURNAL_MAX` dans `server/ledger-core.ts`) ; au-delà de 8 millions de caractères un avertissement apparaît dans les journaux, et à 12 millions (`MAX_CHUNKS` dans `server/chunkstore.ts`) l'écriture est refusée : il faudrait alors écrire un portefeuille par clé. Le compteur du jour des appels à Claude et aux paiements est conservé quand l'objet se rendort ; le plafond par visiteur et par heure, lui, repart de zéro. Si un réglage est faux ou le registre illisible, le site répond 503 au lieu de travailler à vide, et retente à chaque requête.

Sauvegarde : `GET /api/admin/ledger` avec l'en-tête `Authorization: Bearer <ADMIN_TOKEN>` renvoie le registre complet (JSON). Sans `ADMIN_TOKEN` d'au moins 24 caractères, la route reste fermée.

Essai local : copie `.dev.vars.example` en `.dev.vars`, remplis-le avec des clés de test, puis `npm run cf:dev`. Sous Windows, si wrangler dit `SQLITE_CANTOPEN`, le chemin du dossier est trop long : ajoute `--persist-to C:/wrtmp` à `wrangler dev`.

## Connexion par e-mail et accès admin

Avec `RESEND_API_KEY` (clé de https://resend.com), le site propose « Se connecter » : l'e-mail reçoit un code à 6 chiffres (10 minutes, 5 essais, un code par minute et par adresse, 5 par visiteur et par heure, 70 par jour pour tout le site). Connecté, le portefeuille suit l'e-mail sur tous les appareils ; les crédits de l'appareil le rejoignent à la première connexion, et un paiement lancé avant la connexion qui arrive après y est versé aussi. Sans `RESEND_API_KEY`, rien ne change : chaque appareil garde son portefeuille et son code de récupération.

- `MAIL_FROM` : l'expéditeur, par exemple `Établi <code@tondomaine.fr>`, une fois le domaine vérifié chez Resend. Sans lui, `onboarding@resend.dev`, qui n'écrit qu'à l'adresse du compte Resend.
- `ADMIN_EMAILS` : e-mails séparés par des virgules. Connectés, ils voient tout débloqué et le compteur affiche ∞, sans dépenser de crédits. Le serveur le vérifie aussi pour le conseiller Claude.
- `CONTACT_EMAIL` : adresse de contact **publique**. Avec `RESEND_API_KEY`, elle ouvre la fonction « Renoncer au contrat » (page `/retractation.html`, obligatoire pour vendre) : les déclarations y arrivent, et le client reçoit un accusé de réception. Pour chaque demande, rembourse le paiement dans Stripe sous 14 jours. Sans elle, le formulaire ne marche pas.

Le code est dans `server/auth.ts` (routes), `server/mail.ts` (Resend) et `server/ledger-core.ts` (comptes, sessions, fusion des portefeuilles). Les codes en attente ne sont gardés qu'en mémoire : un redémarrage les efface, il suffit d'en redemander un.

## Mettre en ligne (Render, payant à cause du disque)

1. Mets ce dossier dans un dépôt GitHub.
2. Sur https://render.com, choisis New puis Blueprint, et sélectionne le dépôt. Le fichier `render.yaml` règle tout.
3. Render demande `ANTHROPIC_API_KEY` (colle ta clé, ou laisse vide pour un site sans Claude), puis `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` et `PUBLIC_URL` si tu fais payer (laisse vides pour un site ouvert).

N'importe quel hébergeur Node convient aussi : `npm install --include=dev && npm run build`, puis `npm start`.

Le fichier `render.yaml` choisit l'offre **Starter** avec un disque de 1 Go monté sur `/var/data`, parce que les crédits doivent survivre aux redémarrages et que Render ne donne pas de disque à l'offre gratuite. Au tarif affiché sur [render.com/pricing](https://render.com/pricing) (à vérifier avant de t'engager), cela fait environ 7 $ par mois pour l'instance et 0,25 $ par Go de disque et par mois. Trois paquets à 2,99 € par mois couvrent ça. Sans paiement, tu peux garder l'offre gratuite : retire les lignes `plan`, `disk` et `DATA_DIR` de `render.yaml` (le site s'endort alors et met un moment à se réveiller). Les compteurs d'appels à Claude repartent à zéro à chaque réveil : le plafond de dépense Anthropic est la vraie protection.

## D'où viennent les prix

- Neuf : plus bas prix relevé le 25/11/2026 sur un comparateur français, tous marchands confondus. Il peut différer d'Amazon.
- Occasion et AliExpress : estimations, annoncées comme telles.
- Tout est dans `src/core/parts.ts` (PC) et `src/core/gear.ts` (setup). Change un prix, relance, c'est à jour. La date est dans `src/core/model.ts`.

Le catalogue a été complété le 25/11/2026 avec une cinquantaine de références vues chez plusieurs marchands (cartes graphiques blanches, cartes mères AM5, alimentations, écrans, claviers, souris, casques, chaises).

Les longueurs, hauteurs et puissances du catalogue sont prudentes mais arrondies. Vérifie la fiche avant d'acheter.

## Prix du jour

Le bouton « Vérifier les prix du jour » (sur chaque pièce ouverte, sur chaque ligne de l'étape Achat, et une fois pour toute la liste) demande au serveur les prix actuels chez les magasins cochés. Il montre pour chaque offre le prix, le magasin, le lien, la disponibilité quand la source la donne, et la date et l'heure de la vérification. La moins chère qui n'est pas en rupture est marquée « Meilleur prix ». Ce qui manque s'affiche « non disponible », jamais deviné. Les prix du catalogue restent affichés avec leur date.

Les sources sont dans `server/prices/` : chacune n'est branchée que si ses clés sont là, et le serveur les interroge en même temps (une source en panne ou trop lente n'empêche pas les autres). Une réponse complète est gardée 4 heures en mémoire par article et magasins ; chaque vérification non gardée compte dans les plafonds d'appels de Claude (`AI_CALLS_PER_VISITOR_HOUR`, `AI_CALLS_PER_DAY`).

| Source | À donner | État |
| --- | --- | --- |
| Recherche web de Claude (`server/prices/claude.ts`) | `ANTHROPIC_API_KEY` | Marche dès que la clé est là. Claude cherche sur les sites des magasins et recopie le prix écrit dans le résultat ; un lien que la recherche n'a pas renvoyé n'est jamais affiché. Le prix vient d'un résultat de recherche : le site demande de le confirmer sur la page. |
| API officielle Amazon (`server/prices/amazon.ts`) | `AMAZON_CREATORS_CLIENT_ID`, `AMAZON_CREATORS_CLIENT_SECRET`, `AMAZON_PARTNER_TAG` | Modèle seulement. L'ancienne Product Advertising API a été retirée par Amazon en mai 2026 au profit de la Creators API, réservée aux affiliés validés. Le connecteur reste à écrire avec de vrais identifiants : en attendant, la source reste débranchée même si les clés sont données, et le démarrage le signale. |

Sans aucune source, le site l'écrit : « Prix du jour indisponibles : aucune source de prix n'est branchée. » Workers AI (le chat gratuit) n'est pas une source : il ne navigue pas, il ne pourrait qu'inventer un prix. Leboncoin n'a pas d'accès officiel et bloque les robots ; le site ne contourne rien.

Pour ajouter une source : un fichier dans `server/prices/` qui rend un `PriceProvider` (voir `registry.ts`), branché dans `priceProvidersFrom` (`server/assemble.ts`), avec ses tests dans `tests/prices.test.ts`.

## Organisation

- `src/core` : catalogue, compatibilité, composition, liens. Sans interface, testé.
- `src/scene` : la 3D, entièrement dessinée en code. `living.tsx`, `decor.ts` et `creature.tsx` font la pièce ; `merge.ts` regroupe les formes fixes pour que la carte graphique les dessine d'un coup ; `roomplan.ts` dit où sont les meubles (le robot les évite).
- `src/ui`, `src/state`, `src/styles` : l'interface.
- `server` : les routes qui parlent à Claude, et celles du portefeuille et de Stripe (`payments.ts`, `stripe.ts`, `ledger.ts`).
- `tests` : `npm test`.
