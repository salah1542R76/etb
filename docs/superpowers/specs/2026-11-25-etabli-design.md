# Établi, cahier des charges

Date : 25/11/2026. Décisions prises en autonomie, à la demande de la personne qui a commandé l'app (« prends des décisions tout seul, je reviens, je veux que ce soit fait »).

## Intention

Une personne qui n'y connaît rien en PC ouvre le site, donne un budget et ses goûts, coche les magasins où elle accepte d'acheter, et repart avec une liste d'achat qui fonctionne. Elle voit son setup en 3D, clique sur le PC, l'ouvre, et comprend à quoi sert chaque pièce.

## Ce qui a été demandé

1. Budget + caractéristiques (blanc, Nvidia, etc.) donnent une config PC complète.
2. Magasins au choix : Amazon, Leboncoin, AliExpress, un seul, deux ou les trois.
3. Config personnalisable pièce par pièce, avec les prix.
4. Claude utilisable depuis le site une fois en ligne.
5. Même logique pour tout le setup : clavier, souris, casque, micro, écran, bureau, chaise, etc., « le meilleur pour tel budget ».
6. Modélisation 3D du setup, zooms, clic sur le PC qui montre les composants, rôle de chaque composant.
7. Minimaliste, propre, beau.
8. Doit être mis en ligne par la personne ensuite.

## Approches étudiées

| Approche | Pour | Contre |
|---|---|---|
| A. Tout demander à Claude (choix des pièces compris) | peu de code | coûteux, lent, peut proposer des pièces incompatibles, rien ne marche sans clé |
| B. Catalogue + règles seulement | gratuit, instantané, testable | pas d'annonces en direct, pas de langage naturel |
| **C. Règles pour composer, Claude pour comprendre et chercher (retenue)** | toujours compatible, marche sans clé, Claude ajoute le langage naturel et les annonces du jour | deux chemins à maintenir |

## Faits qui ont orienté la conception

- **Prix** : relevés le 25/11/2026 sur un comparateur français multi-marchands. La mémoire et les cartes graphiques ont fortement augmenté (32 Go de DDR5 vers 610 à 700 €, RTX 5060 vers 500 €). Un PC neuf de jeu commence donc près de 900 €, l'occasion est le seul moyen de descendre plus bas.
- **Leboncoin** n'a pas d'API publique et protège son site contre les robots. Pas de scraping. Les annonces viennent de la recherche web de Claude limitée au domaine, plus un lien de recherche prérempli.
- **Amazon et AliExpress** : API réservées aux affiliés validés. Même solution : recherche web de Claude + liens préremplis.
- La recherche web a été essayée sur les trois domaines pendant le cadrage : elle renvoie des pages de chacun.

## Objectifs

- Sans clé Claude : composition, personnalisation, setup, 3D, liste d'achat, liens de recherche préremplis fonctionnent. L'assistant comprend les phrases simples par mots-clés et le dit.
- Avec clé : l'assistant comprend le langage libre, et « Chercher les annonces » renvoie des liens réels.
- Une config proposée est toujours compatible (socket, type de mémoire, format, puissance, longueur de carte, hauteur de ventirad, radiateur).
- Aucune pièce ne vient d'un magasin décoché.
- Le budget n'est jamais dépassé sans que ce soit écrit, avec le montant manquant et une piste.

## Non-objectifs

Compte utilisateur, paiement, scraping, promesse de stock ou de prix exact, FPS chiffrés.

## À éviter à tout prix

- Présenter une estimation comme un prix en direct. Chaque prix dit « relevé » ou « estimé ».
- Afficher un lien d'annonce que Claude aurait inventé. Seules les adresses présentes dans les résultats de recherche passent.
- Du jargon sans explication.

## Structure de l'app

Une seule scène 3D, toujours montée, et un panneau à gauche qui change selon l'étape :

1. **Besoin** : budget, usage, goûts, magasins.
2. **PC** : les huit pièces, pourquoi, remplacer, assistant.
3. **Setup** : les catégories, budget par catégorie, trois propositions.
4. **3D** : plein écran, clic sur un objet, PC ouvert, vue éclatée, jour et nuit.
5. **Achat** : liste par magasin, liens, recherche d'annonces, copie et partage.

L'état vit dans l'URL (partage) et dans le navigateur (retour).

## Direction visuelle (Hallmark)

Thème Dose, tiré au sort (3/3) : papier clair et chaud, lumière de fenêtre, objets moulés, un seul vert. Écran d'app, pas page marketing. Signature : le setup en 3D éclairé par la même lumière de fenêtre que le papier, et le PC qui s'ouvre en pièces.

## Technique

Vite, React, TypeScript, Three.js (React Three Fiber). Serveur Hono (Node, déployé sur Render). SDK Anthropic officiel, modèle `claude-opus-5-5` (réglable), recherche web limitée aux domaines choisis. Limite par IP et plafond quotidien pour protéger la facture.
