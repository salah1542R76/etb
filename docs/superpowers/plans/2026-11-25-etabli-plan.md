# Établi Implementation Plan

> **For agentic workers:** exécution native dans la session (superpowers:executing-plans), une relecture à contexte neuf à la fin. Étapes suivies dans la liste de tâches de l'app.

**Goal:** une web-app qui compose un PC et un setup selon budget, goûts et magasins, avec Claude et une scène 3D explorable.

**Architecture:** un cœur TypeScript pur (catalogue, compatibilité, composition, liens) partagé par le navigateur et le serveur. Une interface React avec une seule scène React Three Fiber. Un serveur Hono qui garde la clé Claude et expose trois routes.

**Tech Stack:** Vite, React, TypeScript, three, @react-three/fiber, @react-three/drei, zustand, Hono, @anthropic-ai/sdk, zod, vitest.

**Spec:** `docs/superpowers/specs/2026-11-25-etabli-design.md`

## Global Constraints

- Textes en français, sans tiret cadratin, sans jargon non expliqué.
- Magasins : `amazon`, `leboncoin`, `aliexpress`.
- Chaque prix porte `basis: "releve" | "estime"`.
- Modèle par défaut `claude-opus-5-5`, variable `CLAUDE_MODEL` pour le changer.
- La clé ne quitte jamais le serveur.
- Couleurs et polices uniquement par variables CSS.

## Review Focus

- Budget impossible (100 €) ou absurde (NaN, négatif) : résultat lisible, jamais un écran vide.
- Un seul magasin coché avec une catégorie qu'il ne vend pas : la pièce manquante est nommée.
- URL de partage abîmée ou ancienne : retour aux valeurs par défaut.
- Claude renvoie un lien hors magasins cochés, ou jamais vu dans ses résultats : rejeté.
- WebGL absent ou perdu : l'app reste utilisable sans la 3D.

## Tasks

### Task 1: Modèle, catalogue, compatibilité
Files: `src/core/model.ts`, `src/core/parts.ts`, `src/core/gear.ts`, `src/core/compat.ts`, `tests/catalog.test.ts`, `tests/compat.test.ts`
Produces: `Part`, `Gear`, `Prefs`, `Store`, `Build`, `PARTS`, `GEAR`, `issues(parts): Issue[]`, `neededWatts(cpu, gpu): number`
Tests: identifiants uniques, prix positifs, chaque pièce a une offre ; AM4 refuse la DDR5 ; GPU trop longue refusée ; alimentation trop faible refusée ; radiateur 360 refusé dans un boîtier 240.

### Task 2: Composition du PC
Files: `src/core/composer.ts`, `tests/composer.test.ts`
Produces: `compose(prefs): Build`, `alternatives(build, prefs, kind): Alternative[]`, `swap(build, prefs, id): Build`, `cheapestOffer(part, stores)`
Tests: total sous le budget à 900, 1200, 1800, 3000 ; respect de Nvidia et de blanc ; magasins décochés jamais utilisés ; toujours compatible sur une grille de budgets, goûts et magasins ; budget trop bas signalé ; plus de budget ne baisse jamais la puissance.

### Task 3: Composition du setup
Files: `src/core/gearpicker.ts`, `tests/gearpicker.test.ts`
Produces: `pickGear(category, budget, prefs): GearPick[]`, `splitBudget(total, categories): Record<Category, number>`

### Task 4: Liens, souhaits, partage
Files: `src/core/stores.ts`, `src/core/wishes.ts`, `src/core/share.ts`, `src/core/money.ts`, tests associés
Produces: `searchUrl(store, query, maxPrice)`, `isStoreUrl(store, url)`, `parseWishes(text): Partial<Prefs>`, `encodeState/decodeState`

### Task 5: Serveur
Files: `server/guard.ts`, `server/advisor.ts`, `server/finder.ts`, `server/api.ts`, `server/listen.ts`, `tests/guard.test.ts`, `tests/finder.test.ts`, `tests/api.test.ts`
Produces: `GET /api/status`, `POST /api/advisor`, `POST /api/offers`

### Task 6: Interface
Files: `src/ui/*`, `src/state/workspace.ts`, `src/styles/*`

### Task 7: Scène 3D
Files: `src/scene/*`

### Task 8: Vérification, relecture, guide de mise en ligne
Files: `LISEZMOI.md`, `render.yaml`, `.env.example`
