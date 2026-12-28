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
extension/            extension Chrome (remplissage Vinted, vues et favoris du dressing, Temu, suivi du stock en arrière-plan)
public/sw.js          service worker : alertes sur le téléphone (Web Push)
supabase/
  migrations/         schéma, fonctions, règles de sécurité, tâches, catégories par défaut
  tests/              vérification des migrations sur un PostgreSQL ordinaire
```

## Suivi du stock Temu

Un produit « Gardé » dans *Trouver des produits* est suivi (page *Suivi du stock*). Temu n’a pas d’API : c’est l’extension, dans le Chrome de la personne, qui relit la page produit toutes les quelques heures (6 h par défaut, au plus une page toutes les 8 minutes et 40 par jour) et lit `window.rawData` (variantes, `isOnsale`, `stockQuantity`). Vendia compare avec le relevé précédent (`src/lib/stock/evaluate.ts`, même règle dans `extension/temu-parse.js`) et crée une alerte seulement quand l’état change : taille épuisée, produit épuisé ou retiré, presque épuisé, retour en stock, prix ±20 %. Les alertes s’affichent dans Vendia, sur le PC (notification de l’extension) et sur le téléphone (Web Push ; clés VAPID créées au premier usage, rangées dans `push_keys`). Si Temu demande une vérification ou une connexion, le suivi se met en pause et prévient : jamais de contournement.

## Du produit Temu à l’annonce

Sur un produit « Gardé » ou « Acheté » : 1) les captures Temu se rangent sur le produit et l’IA y lit matière, dimensions et tailles (points de contrôle, jamais utilisées dans l’annonce) ; 2) une fois l’article reçu et utilisé, la personne ajoute ses propres photos : Vendia crée l’article, écrit l’annonce d’après ces photos seulement, met la vue d’ensemble en premier et propose un prix. Règles de Vinted appliquées : photos prises par le vendeur, montrant l’article réel, pas de neuf acheté pour être revendu. Une capture (même empreinte) est refusée, une image de boutique est retirée. Rien n’est publié sans un clic. Code : `src/lib/sourcing/listing.ts`, `src/app/api/recherche/{pieces,annonce}`.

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
