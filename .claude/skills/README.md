# Skills Claude du projet Vendia

Ces dossiers sont des skills (savoir-faire) que Claude charge tout seul quand il travaille dans ce dépôt.
Ils viennent de skills.sh, ont été copiés tels quels (sans leurs dossiers de tests `evals/`) et relus le 2026-12-18.

## Technique
| Skill | Source | Licence | À quoi ça sert |
|---|---|---|---|
| supabase-postgres-best-practices | supabase/agent-skills | MIT | Base de données, règles d'accès par boutique / par client, performances |
| vercel-react-best-practices | vercel-labs/agent-skills | MIT | Appli Next.js rapide et propre |
| playwright-best-practices | currents-dev/playwright-best-practices-skill | MIT | Tests automatiques du parcours complet |

## Lancer Vendia comme service (coreyhaines31/marketingskills, MIT)
- Offre et prix : customer-research, offers, pricing, competitor-profiling, competitors, product-marketing
- Site et inscription : copywriting, cro, signup, onboarding, paywalls
- Trouver des clients : social, video, influencer-marketing, community-marketing, referrals, launch, directory-submissions, seo-audit, ai-seo
- Garder les clients : emails, churn-prevention, analytics
- Décider : marketing-council (plusieurs experts débattent)

## Laissés de côté (alerte à l'audit de sécurité sur skills.sh)
supabase, deploy-to-vercel, webapp-testing, sleek-design-mobile-apps, stripe-best-practices, chrome-extension.

## Mettre à jour
`npx skills add https://github.com/<dépôt> --skill <nom>` puis relire le changement avant de le fusionner.
