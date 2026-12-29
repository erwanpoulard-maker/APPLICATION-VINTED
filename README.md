# Pli · gestion de revente de vêtements

Application web (Windows d’abord, utilisable sur téléphone et tablette) pour préparer et suivre la revente de vêtements d’occasion sur Vinted : import des photos iPhone triées par date de prise de vue, regroupement par vêtement, tableau des articles, titres et descriptions générés par règles, prix, rappels et tableau de bord.

L’application ne se connecte jamais à Vinted : elle prépare et suit, vous publiez à la main.

## Où en est le projet

**Phase 1 · le socle** (cette version)

- Base de données complète (30 tables) avec sécurité par compte, numéros d’article permanents, historique, journal, rappels quotidiens sans doublon.
- Charte visuelle de la maquette et squelette des écrans : tableau de bord, import, regroupement, articles, fiche, rappels, réglages, guide de style.
- Écran d’import déjà utilisable : il lit les dates de vos photos HEIC dans le navigateur, détecte les doublons et propose les groupes par vêtement avec un indice de confiance. Rien n’est encore envoyé en ligne.
- Création d’article et fiche article reliées à la base.

**Prochaines étapes (V1)** : compression WebP et envoi des photos, écran de regroupement avec glisser-déposer, tableau modifiable façon Excel, import Excel avec correspondance des colonnes, saisie des mesures, publication et ventes.

## Choix techniques

| Besoin | Choix |
| --- | --- |
| Application | Next.js 16 + TypeScript, Tailwind CSS 4 |
| Données, connexion, stockage, tâches planifiées | Supabase (PostgreSQL, RLS, Storage, pg_cron) |
| Hébergement | Vercel |
| Lecture EXIF | ExifReader, dans le navigateur |
| Décodage HEIC | heic-to (libheif en WebAssembly), chargé seulement à l’import |
| Reconnaissance des vêtements | Claude Haiku 5.5 (API Anthropic), côté serveur |
| Tests | Vitest (logique) et un vrai PostgreSQL (migrations) |

Pourquoi ExifReader plutôt qu’exifr, prévue au départ : exifr refuse 3 des 5 photos HEIC d’iPhone 17 Pro testées (« Unknown file format »), ExifReader les lit toutes.

Règles d’architecture appliquées :

- La base est la seule source de vérité. Excel ne sert qu’à importer et exporter.
- Chaque vêtement a un identifiant technique permanent (UUID) et un numéro lisible (A-0001) attribué par la base, jamais réutilisé.
- Les photos sont liées aux articles par identifiant, jamais par position ni par nom de fichier.
- Chaque ligne appartient à un compte (`account_id`) : revendre l’application plus tard ne demandera pas de refonte.
- La date de prise de vue vient de l’EXIF `DateTimeOriginal` (avec sous-secondes et fuseau), lue avant toute compression. Sans date fiable, la photo est mise de côté, jamais classée d’office. Règle détaillée dans `src/lib/photos/exif-date.ts`.
- Le regroupement coupe aux N−1 plus grands écarts quand on connaît le nombre N d’articles de la séance, car un seuil fixe ne suffit pas (mesuré : 38 s entre deux articles, jusqu’à 30 s dans un même article). Voir `src/lib/photos/grouping.ts`.
- Montants en centimes, dates en UTC, suppression douce et journal d’audit.
- La clé secrète Supabase ne vit que côté serveur.

## Organisation du code

```
src/
  app/(app)/          écrans de l’application (tableau de bord, importer, articles…)
  app/connexion/      connexion par lien magique
  components/         interface : menu, barre du haut, boutons, cartes, statuts
  lib/photos/         dates EXIF, empreinte anti-doublon, regroupement
  lib/excel/          reconnaissance des colonnes Excel et conversions
  lib/text/           titres et descriptions par modèles (sans IA)
  lib/domain/         statuts, rappels
  lib/supabase/       clients Supabase et types de la base
  lib/stock/          suivi du stock Temu : état de la taille voulue, alertes, notifications
extension/            extension Chrome (remplissage Vinted, Temu, suivi du stock en arrière-plan)
public/sw.js          service worker : alertes sur le téléphone (Web Push)
supabase/
  migrations/         schéma, fonctions, règles de sécurité, tâches, catégories par défaut
  tests/              vérification des migrations sur un PostgreSQL ordinaire
```

## Dropshipping

L’onglet *Dropshipping* (`src/app/(app)/recherche/`) va de l’objet vu sur Temu à la recommande après la vente. Cinq pages : *Objets à mettre en vente*, *Prompt Gemini*, *Mise en vente*, *Suivi du stock*, *Paramétrage*.

- **Chercher.** L’extension ouvre Temu devant la personne, passe ses recherches l’une après l’autre et note les objets affichés, avec leur photo (`extension/chasse.js`, `temu-chasse.js`, `temu-scan.js`). Un modèle rapide met de côté ce qui n’a rien à voir. *Recherche approfondie* ajoute une équipe d’agents avec recherche web : le chasseur, puis sourceur, analyste prix, contrôleur et contre-expert (`src/lib/sourcing/agents.ts`). Ils rapportent des faits avec leur page ; les calculs et le verdict sont faits par `src/lib/sourcing/equipe.ts`, jamais par l’IA.
- **Gemini.** Un seul prompt, celui de la personne, envoyé mot pour mot avec la vraie photo dans son propre Gemini, sans API (`extension/envoi.js`, `gemini-envoi.js`). L’image faite à partir d’une photo Temu est un **aperçu** : elle ne peut pas entrer dans une annonce (empreintes refusées).
- **Mettre en vente.** L’annonce est écrite d’après les photos prises par la personne, de l’objet reçu et utilisé ([règles de Vinted](https://www.vinted.fr/help/48)). Gemini peut refaire le fond de ces photos-là ; Claude compare avant et après, et l’image est refusée si l’objet a changé. L’envoi vers Vinted passe par le remplissage habituel, et rien n’est publié sans un clic.
- **Prix et stock.** Prix d’achat = prix Temu + port + douane, puis le vrai total payé. Une vente enlève un exemplaire et demande de recommander (déclencheur `dropshipping_vente`).

### Surveillance de Temu

Temu n’a pas d’API et rend une page vide aux serveurs : c’est l’extension, dans le Chrome de la personne, qui relit la page de chaque objet pris et lit `window.rawData` (variantes, `isOnsale`, `stockQuantity`). Chaque objet une fois par heure par défaut, une page à la fois, au plus une toutes les 3 minutes (`extension/stock-plan.js`), même fenêtre de Chrome fermée. Vendia compare avec le relevé précédent (`src/lib/stock/evaluate.ts`, même règle dans `extension/temu-parse.js`) et crée une alerte seulement quand l’état change, pour la taille écrite sur l’annonce. Alertes dans Vendia, sur le PC et sur le téléphone (Web Push ; clés VAPID dans `push_keys`).

Toutes les 5 minutes, l’horloge de la base (`private.surveiller()`, pg_cron) prévient si la surveillance s’est arrêtée et rappelle une annonce restée en ligne alors que Temu n’a plus l’objet. *Retirer de Vinted* ouvre l’annonce et l’entoure : c’est la personne qui la supprime. Si Temu demande une vérification ou une connexion, tout s’arrête et la personne est prévenue : jamais de contournement.

### Fond des photos avec Gemini (facultatif)

Sur la fiche article, « Fond avec Gemini » refait le fond d’une photo prise par la personne. Son prompt est enregistré une fois et transmis **mot pour mot** (`src/lib/photos/gemini-format.ts`) : ne rien y ajouter. Claude compare ensuite l’article avant et après ; s’il a changé, l’image ne peut pas être gardée. L’original reste toujours. Il faut `GEMINI_API_KEY` (API Google facturée à part, environ 0,03 $ par image).

## Démarrer en local

Prérequis : Node.js 22 ou plus.

```bash
npm install
npm run dev
```

L’application s’ouvre sur http://localhost:3000. Sans base branchée, les écrans s’affichent vides et l’import de photos fonctionne déjà (tout se passe dans le navigateur).

### Brancher Supabase

1. Créer un projet sur supabase.com (le plan gratuit suffit pendant la construction).
2. Appliquer les migrations : `npx supabase link` puis `npx supabase db push`.
3. Copier `.env.example` en `.env.local` et remplir l’URL et les clés du projet.
4. Dans Supabase, Authentication > URL Configuration : ajouter `http://localhost:3000/auth/callback` (et l’adresse Vercel une fois déployé).

### Reconnaissance visuelle des vêtements

Facultative mais recommandée : ajouter `ANTHROPIC_API_KEY` (clé créée sur console.anthropic.com) dans `.env.local` et dans les variables d’environnement Vercel. Les photos sont réduites à 768 px dans le navigateur, sans EXIF ni GPS, puis analysées par Claude Haiku 5.5 (environ un centime pour 100 photos). Sans clé, le regroupement se fait par date seulement. Code : `src/lib/vision/` et `src/app/api/vision/regrouper/route.ts`.

Après une modification du schéma : `npm run db:types` régénère les types TypeScript.

## Vérifications

```bash
npm run check                 # lint, types, tests
npm run build                 # build de production
DATABASE_URL=postgresql://… scripts/test-migrations.sh   # migrations sur un PostgreSQL vide
```

Les mêmes vérifications tournent automatiquement sur GitHub à chaque pull request.
