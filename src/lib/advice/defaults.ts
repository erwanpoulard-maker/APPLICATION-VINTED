import type { AdviceTheme } from "./themes";

/**
 * Fiches de conseils fournies avec l'application, tirées des guides
 * transmis par le vendeur (décembre 2026) et réécrites court.
 * Elles sont copiées dans la base du compte à la première visite de la
 * page Conseils ; le vendeur peut ensuite les modifier librement.
 *
 * Format du texte : paragraphes séparés par une ligne vide, listes en
 * « - », intertitres en « ## », gras en **texte**.
 */
export interface DefaultSheet {
  slug: string;
  theme: AdviceTheme;
  title: string;
  summary: string;
  body: string;
  tags: string[];
  source?: string;
}

const GUIDES = "Vos guides (BabaVintee)";

export const DEFAULT_SHEETS: DefaultSheet[] = [
  // ---------------------------------------------------------------- Photos
  {
    slug: "premiere-photo",
    theme: "photos",
    title: "Réussir la première photo",
    summary: "C’est elle qui décide du clic : vêtement entier, bien posé, sur fond clair.",
    tags: ["photo"],
    source: GUIDES,
    body: `La première photo est la plus importante. C’est elle qui donne envie de cliquer, puis de faire une offre.

## Deux présentations qui marchent
- **À plat** : vêtement bien étalé, symétrique, manches placées proprement, sans pli.
- **Plié** : pliage net et régulier, utile pour les pulls et la maille.

## Les photos suivantes
- L’étiquette de marque, puis l’étiquette de taille et de composition.
- Les détails qui font la valeur : broderie, logo, maille, boutons.
- Chaque défaut, en gros plan, sans le cacher.

Gardez le même fond et le même cadrage d’un article à l’autre : le dressing paraît plus soigné.`,
  },
  {
    slug: "lumiere-et-fond",
    theme: "photos",
    title: "Lumière et fond clair",
    summary: "Fond clair, et luminosité réglée sur l’iPhone avant de déclencher.",
    tags: ["photo"],
    source: GUIDES,
    body: `## Fond clair
Un fond clair fait ressortir le vêtement et donne une photo plus lumineuse.

## Régler la luminosité sur l’iPhone
Avant de prendre la photo, touchez l’écran sur le vêtement. Un carré jaune avec un petit soleil apparaît. Gardez le doigt appuyé et glissez vers le haut ou vers le bas pour éclaircir ou assombrir.

## Lumière
- La lumière du jour près d’une fenêtre, sans soleil direct, donne les couleurs les plus justes.
- Évitez le flash : il écrase les matières et crée des reflets.
- Évitez les lampes jaunes mélangées à la lumière du jour.`,
  },
  {
    slug: "retouche-legere",
    theme: "photos",
    title: "Retouche légère sans abîmer la photo",
    summary: "Corriger la lumière, jamais la couleur du vêtement. Pas de filtre.",
    tags: ["photo"],
    source: "Pratiques courantes des photographes produit",
    body: `Une retouche réussie ne se voit pas. Le but est que l’acheteur reçoive exactement ce qu’il a vu.

## Les réglages utiles (app Photos de l’iPhone)
- **Exposition** : un peu plus si la photo est sombre, par petites touches.
- **Ombres** : légèrement remontées pour déboucher les plis.
- **Hautes lumières** : un peu baissées si le fond blanc « brûle ».
- **Chaleur (balance des blancs)** : à ajuster seulement si le fond paraît jaune ou bleu. Le fond doit redevenir neutre.
- **Recadrer et redresser** : vêtement centré, bords droits.

## À éviter
- Les filtres, la saturation poussée, le « vif » au maximum : les couleurs deviennent fausses.
- Le lissage ou la netteté exagérée : la maille et les matières paraissent artificielles.
- Gommer un défaut : c’est la porte ouverte au litige.

Astuce : réglez une photo, puis copiez les réglages sur les autres photos de la même série (Modifier > … > Copier les modifications).`,
  },

  // ------------------------------------------------------- Préparation
  {
    slug: "lavage-defroissage",
    theme: "preparation",
    title: "Laver et défroisser",
    summary: "Tout laver avant la photo, à froid ou 30 °C, en vérifiant l’étiquette.",
    tags: ["lavage", "pull", "laine", "cachemire", "jean", "polaire", "doudoune", "blouson"],
    source: GUIDES,
    body: `À la réception d’une commande fournisseur, lavez toutes les pièces avant de les photographier.

## Séparer les couleurs
- Clairs d’un côté, foncés de l’autre, et idéalement par couleur.
- Attention aux transferts : un pull rouge avec un pull crème peut le rendre rose.

## Températures
- Pulls en coton : à froid ou 30 °C.
- Laine et cachemire : à froid, programme délicat.
- Polaires : 30 °C.
- Jeans : 30 °C.

Vérifiez toujours l’étiquette d’entretien.

## Sèche-linge
- Polaires : programme synthétique, il défroisse bien.
- Pulls : pas obligatoire, sinon un programme adapté à la matière.
- Jeans : séchage classique ou programme jean.
- Laine et cachemire : jamais, ils rétrécissent.

## Blousons et doudounes
Pas de machine sans lire l’étiquette : un vêtement imperméable peut perdre sa déperlance. Pour enlever les plis, un programme « rafraîchir » au sèche-linge suffit.

## Sans sèche-linge
- Défroisseur vapeur : rapide et sans risque.
- Fer à repasser : avec un linge humide entre le fer et les matières synthétiques.`,
  },

  // ------------------------------------------------------------- Prix
  {
    slug: "grade-b",
    theme: "prix",
    title: "Vendre le Grade B au lieu de le stocker",
    summary: "Un défaut justifie un prix plus bas, pas un carton. L’argent doit tourner.",
    tags: ["defaut", "grade-b", "prix", "jean"],
    source: GUIDES,
    body: `Les pièces avec défaut (tache, trou, décoloration) font partie de toute commande fournisseur. Les garder « pour plus tard », c’est immobiliser de l’argent.

## Adapter le prix
- **Beau Grade A** : prix habituel.
- **Grade A moins recherché** : un peu moins cher.
- **Grade B** : prix réduit, au prix d’achat, voire à perte.

On rentabilise la commande entière, pas chaque pièce.

## Exemple (hypothèses basses)
30 jeans Levi’s homme à 7 €, plus 28 € de transport : 238 € investis.
- 18 beaux Grade A à 20 € = 360 €
- 6 Grade A moins recherchés à 15 € = 90 €
- 6 Grade B à 7 € = 42 €

Ventes : 492 €. Bénéfice brut : 254 €, avant commissions, charges et impôts. Même à 5 € le Grade B, il reste 242 €.

## Présenter un défaut
- Un jean troué peut se vendre en style destroy.
- Un jean taché peut intéresser quelqu’un qui customise.
- Montrez toujours le défaut en photo et dites-le clairement dans la description.`,
  },
  {
    slug: "prix-simples",
    theme: "prix",
    title: "Fixer un prix simple et juste",
    summary: "Regarder les articles similaires, puis un prix rond (15 €) ou psychologique (14 €).",
    tags: ["prix"],
    source: GUIDES,
    body: `Un prix trop haut décourage, un prix trop bas réduit la marge et paraît suspect.

- Regardez d’abord les prix d’articles similaires sur Vinted (même marque, même état, même taille).
- Évitez les prix au hasard comme 8,10 € ou 17,43 €.
- Prix ronds : 10, 15, 20, 25, 30 €.
- Ou prix psychologiques : 9, 14, 19, 24, 29 €.

Pensez à la marge de négociation : sur Vinted, une offre ne peut pas descendre à plus de 40 % sous le prix affiché. L’app calcule votre prix visé et votre prix plancher sur chaque fiche.`,
  },
  {
    slug: "pulls-printed",
    theme: "prix",
    title: "Estimer un pull « printed »",
    summary: "Matière, épaisseur, broderie, pays de fabrication : les quatre indices de valeur.",
    tags: ["pull", "maille", "laine", "printed"],
    source: GUIDES,
    body: `Dans un lot de 50 pulls, certains partent à 5 €, d’autres à 25 € ou 50 € et plus. Le but est de repérer les bonnes pièces et de ne pas les brader.

## 1. La matière
Lisez l’étiquette de composition.
- À privilégier : laine, mohair, cachemire, alpaga, viscose, mélanges nobles.
- Moins de potentiel : 100 % acrylique, coton, coton/acrylique.

## 2. L’épaisseur et la tenue
Un pull épais, avec du volume et une belle maille, vaut plus qu’un pull fin qui ne se tient pas.

## 3. Le design et les broderies
Motifs graphiques, designs originaux, grosses broderies. Une vraie broderie vaut bien plus qu’un simple imprimé.

## 4. Le pays de fabrication
- Pays intéressants : Norway, Iceland, Scotland, UK.
- Mentions à repérer : Handmade, Handknit, Hand knitted.

## Marque sur Vinted
Marque connue (Eddie Bauer, L.L. Bean…) : indiquez-la. Sinon, choisissez « Vintage Dressing ».

## Mots-clés de titre
Selon la pièce : vintage, printed, wool, mohair, handmade, handknit, made in Norway, made in Scotland, knitwear. Plus la taille et la couleur. N’ajoutez jamais un mot qui ne correspond pas.`,
  },

  // --------------------------------------------------------- Annonces
  {
    slug: "titres-descriptions",
    theme: "annonces",
    title: "Titres et descriptions",
    summary: "Titre complet et précis, description courte, honnête et utile.",
    tags: ["titre", "description"],
    source: GUIDES,
    body: `## Le titre
Évitez « Pull vintage ». Indiquez ce que l’acheteur tape dans la recherche : type, marque, modèle, couleur, matière, coupe, taille.

Exemple : « Pull en laine Eddie Bauer bleu marine, taille L ».

N’ajoutez pas de mots-clés sans rapport avec l’article.

## La description
Pas besoin d’un roman.
- Une phrase agréable sur l’article.
- L’état, défauts compris, dit simplement.
- La taille et les mesures si vous les avez prises.
- L’envoi.

L’app écrit le titre et la description selon vos modèles, dans les Réglages.`,
  },

  // ------------------------------------------------------- Visibilité
  {
    slug: "publier-regulierement",
    theme: "visibilite",
    title: "Pourquoi je ne vends pas (encore)",
    summary: "Publier tous les jours, 6 à 10 articles, et attendre plusieurs jours avant de juger.",
    tags: ["publication"],
    source: GUIDES,
    body: `Ne pas vendre dans les premières heures est normal. Ne jugez pas un compte sur une journée.

## Publier régulièrement
- Tous les jours, ou au moins un jour sur deux.
- Au moins 6 articles par jour, puis 8 à 10 sur un compte particulier.
- 2 ou 3 par jour, c’est trop peu pour développer l’activité.

## Compte particulier : pas de seuil garanti
Aucun volume ne protège d’un avertissement « vente commerciale ». Certains comptes en reçoivent à 5 annonces par jour, d’autres non à 20 ou 30. Une petite dizaine par jour reste un repère prudent.

## Avant de chercher plus loin, vérifiez
- Photos : lumière, cadrage, netteté.
- Titres : précis, avec les bons mots-clés.
- Descriptions : claires et courtes.
- Prix : cohérent avec les articles similaires.`,
  },
  {
    slug: "boost-vitrine",
    theme: "visibilite",
    title: "Boosts et dressing vitrine",
    summary: "Booster ce qui intéresse déjà un peu. Une annonce sans vues se corrige d’abord.",
    tags: ["boost", "publication"],
    source: GUIDES,
    body: `## Dressing vitrine
À partir de 15 à 20 articles en ligne. Comptez 7 à 8 € par semaine environ, selon les conditions de Vinted. Une vente de plus peut suffire à le rembourser.

## Boosts : qui booster ?
Le boost multiplie la visibilité, il ne répare pas une annonce faible.
- **Beaucoup de vues et de favoris** : l’article plaît déjà, attendez un peu.
- **Quelques vues, un ou deux favoris** : c’est le bon candidat.
- **Presque rien** : revoyez d’abord photos, titre, prix, catégorie et taille.

Exemple : 100 vues et 30 favoris en 24 h, inutile de booster tout de suite.

Le boost international de 3 jours offre un bon rapport qualité-prix selon vos guides. Comparez sur vos propres articles.

## Favoris qui dorment
Vinted permet d’envoyer une offre aux personnes qui ont mis un article en favori, avec le pourcentage choisi (par exemple -5 %). Cela se fait depuis Vinted.`,
  },
  {
    slug: "chauffer-compte",
    theme: "visibilite",
    title: "Démarrer un compte neuf en douceur",
    summary: "Sécuriser, utiliser l’app normalement, un petit achat, puis publier progressivement.",
    tags: ["compte"],
    source: GUIDES,
    body: `Un compte neuf qui publie 20 annonces le premier jour attire les vérifications. Mieux vaut monter progressivement.

## Étapes
- **Sécuriser** : e-mail et téléphone vérifiés, double authentification, informations complétées.
- **Utiliser Vinted normalement** quelques minutes par jour : recherches, favoris, abonnements, questions.
- **Faire un premier achat** à 1 à 5 € et le mener jusqu’au bout, puis laisser une évaluation.
- **Publier doucement** : 1 annonce le premier jour, 1 à 2 les jours suivants, puis plus.
- **Commencer par des articles simples** et personnels (t-shirt, basique), puis les articles de marque petit à petit.

Ce rythme est un exemple tiré de l’expérience, pas une règle officielle de Vinted.`,
  },

  // --------------------------------------------------------- Activité
  {
    slug: "reinvestir",
    theme: "activite",
    title: "Réinvestir et ne jamais manquer de stock",
    summary: "Repasser commande dès que l’investissement est récupéré, et augmenter peu à peu.",
    tags: ["stock", "fournisseur"],
    source: GUIDES,
    body: `## Réinvestir
Après une première commande (par exemple 300 € pour environ 50 pièces), recommandez dès que l’investissement est revenu.

## Ne jamais être à court
À 7 ou 8 publications par jour, 50 pièces durent une dizaine de jours. Anticipez la commande suivante. En dépannage : vêtements personnels, brocantes, achats sur Vinted.

## Augmenter progressivement
Exemple avec un rendement théorique de x2 : 300 € → 600 € de ventes, puis 500 € → 1 000 €, puis 800 € → 1 600 €.

Si vous retirez tous les bénéfices, le stock ne grossit jamais. Deux voies :
- **Croissance rapide** : presque tout réinvestir.
- **Croissance progressive** : réinvestir la majorité, garder une petite part.

## Rythme de croisière
Trouvez l’équilibre entre stock, publications, trésorerie et temps de travail. Quand le volume dépasse ce que vous gérez seul, pensez à déléguer.`,
  },
  {
    slug: "deleguer",
    theme: "activite",
    title: "Déléguer une partie du travail",
    summary: "Commencer par une personne de confiance, former un mois, payer à l’heure ou à la pièce.",
    tags: ["organisation"],
    source: GUIDES,
    body: `## Qui
Commencez par une personne de confiance : famille, ami, connaissance recommandée.

## Quelles tâches
Lavage et préparation, photos, mise en ligne, gestion du stock, colis. Sur place ou à distance (vous envoyez les vêtements, la personne renvoie les photos).

## Former
Comptez environ un mois pour que la personne travaille comme vous l’attendez. Montrez, expliquez, corrigez.

## Rémunérer (exemples à adapter)
- À l’heure : environ 15 €/h en freelance. Une photo correcte prend 2 à 3 minutes par article.
- À la pièce : 1 € photographiée, 1,50 € photographiée et en ligne, 2 € pour tout (lavage, photos, mise en ligne, colis).`,
  },

  // -------------------------------------------------------- Fiscalité
  {
    slug: "dac7",
    theme: "fiscalite",
    title: "DAC7 : 30 ventes ou 2 000 €",
    summary: "Vinted transmet vos ventes au fisc au-delà de ce seuil. Ce n’est pas un impôt.",
    tags: ["fiscalite"],
    source: GUIDES,
    body: `Depuis 2023, Vinted transmet vos informations à l’administration fiscale si, sur l’année, vous faites **30 ventes ou plus**, ou **plus de 2 000 €** de ventes. Une seule des deux conditions suffit.

DAC7 ne crée pas d’impôt : c’est une transmission d’informations.

## Vente perso ou achat-revente ?
- Vendre vos propres vêtements : vente entre particuliers, en général non imposable.
- Acheter pour revendre : activité commerciale, donc professionnelle, même pour de petites sommes. Il n’existe pas de seuil en dessous duquel la déclaration disparaît.

Source officielle : impots.gouv.fr, rubrique « revenus des plateformes collaboratives ».

Information générale : elle ne remplace pas l’avis d’un comptable.`,
  },
  {
    slug: "micro-entreprise",
    theme: "fiscalite",
    title: "Micro-entreprise : cotisations et impôt",
    summary: "12,3 % de cotisations sur le chiffre d’affaires, abattement de 71 % pour l’impôt.",
    tags: ["fiscalite"],
    source: GUIDES,
    body: `Chiffres 2026 tirés de vos guides, pour la vente de marchandises. Vérifiez-les sur service-public.gouv.fr avant de décider.

## Création
En ligne sur le guichet des formalités des entreprises (formalites.entreprises.gouv.fr). Plafond de chiffre d’affaires : 203 100 € par an.

## Cotisations URSSAF : 12,3 %
Calculées sur ce que vous encaissez, déclarées chaque mois ou chaque trimestre.
Exemple : 3 000 € de ventes → 369 € de cotisations. Le prix d’achat des vêtements n’est pas déduit.

## ACRE
Réduction temporaire des cotisations au démarrage, sur demande à l’URSSAF dans les 60 jours après la création. Pour une création depuis le 1er juillet 2026 : -25 %, soit environ 9,23 %. Elle prend fin au bout du troisième trimestre civil après le début d’activité.

## Impôt sur le revenu
Abattement de 71 % : seuls 29 % du chiffre d’affaires sont imposables, ajoutés aux autres revenus du foyer.
Exemple : 36 000 € par an → 10 440 € imposables.

**Versement libératoire** (sous conditions de revenus) : 1 % du chiffre d’affaires, payé avec les cotisations. Intéressant ou non selon les revenus du foyer.

Information générale : elle ne remplace pas l’avis d’un comptable.`,
  },
  {
    slug: "tva",
    theme: "fiscalite",
    title: "TVA : les seuils à surveiller",
    summary: "85 000 € de ventes par an (seuil de base), 93 500 € (seuil majoré).",
    tags: ["fiscalite"],
    source: GUIDES,
    body: `Ne confondez pas le plafond de la micro-entreprise et les seuils de TVA.

Seuils 2026 de franchise de TVA pour la vente de marchandises, selon vos guides :
- **85 000 €** : seuil de base.
- **93 500 €** : seuil majoré.

En franchise, vous ne facturez pas de TVA et ne récupérez pas celle de vos achats.
- Entre 85 000 et 93 500 € : la franchise reste acquise jusqu’à la fin de l’année, TVA due à partir du 1er janvier suivant.
- Au-delà de 93 500 € : TVA due dès le jour du dépassement.

Source officielle : service-public.gouv.fr, « franchise en base de TVA ».

Information générale : elle ne remplace pas l’avis d’un comptable.`,
  },
  {
    slug: "compte-particulier-pro",
    theme: "fiscalite",
    title: "Compte particulier ou compte pro",
    summary: "Particulier : paiement en 48 h mais volume limité. Pro : volume libre, argent plus lent.",
    tags: ["compte"],
    source: GUIDES,
    body: `## Compte particulier
- Paiement débloqué 48 h après réception par l’acheteur.
- Pas conçu pour un gros volume d’achat-revente.

## Compte professionnel
- Beaucoup plus de volume possible.
- Encaissement plus lent : l’acheteur dispose de 14 jours de rétractation, même si l’article lui convient.
- Retours plus contraignants.
- Prudence avec le « neuf avec étiquette » : Vinted y est très attentif, encore plus sur un compte pro.

Le choix dépend surtout de votre trésorerie et du volume visé.`,
  },

  // ---------------------------------------------------------- Support
  {
    slug: "support-vinted",
    theme: "support",
    title: "Contacter le support Vinted",
    summary: "Profil > Centre d’aide > Compte > « Pourquoi ton compte a-t-il été bloqué ? » > Contacte-nous.",
    tags: ["support"],
    source: GUIDES,
    body: `Vinted ne propose plus de contact direct. Le formulaire se trouve derrière une question précise.

## Le parcours
- Onglet **Profil** (en bas à droite) > **Centre d’aide**.
- **Thèmes généraux** > **Compte**.
- **« Pourquoi ton compte a-t-il été bloqué ? »**, même s’il ne l’est pas : c’est cette page qui mène au bouton.
- Tout en bas, sous « Cela t’a-t-il aidé ? » : **Contacte-nous**.
- Décrivez le problème, joignez des captures, puis **Soumettre**.

## Pour une réponse rapide
- Le vrai problème dès la première phrase.
- Précis : quelle transaction, quel acheteur ou vendeur.
- Des captures d’écran ou des photos en preuve.
- Cochez « J’accepte de recevoir une réponse en anglais ».

## Par e-mail
legal@vinted.fr, avec votre pseudo, l’e-mail du compte et un maximum de détails. Vinted y répond moins souvent ces derniers temps.`,
  },

  // ------------------------------------------------------ Plateformes
  {
    slug: "tiktok-shop",
    theme: "plateformes",
    title: "TikTok Shop",
    summary: "Le contenu fait vendre : vidéos et lives réguliers, et de la patience.",
    tags: ["plateforme"],
    source: GUIDES,
    body: `- **Le contenu d’abord** : vidéos « shoppables » et lives pour être vu.
- **Régularité** : les premiers lives font peu de vues, l’algorithme a besoin de temps pour trouver votre public.
- **Interaction** : présenter les pièces, raconter leur histoire.
- **Stock** : adapter le catalogue et pouvoir absorber une hausse de commandes.
- **Conformité** : chaque article doit avoir une fiche produit assez détaillée.`,
  },
  {
    slug: "whatnot",
    theme: "plateformes",
    title: "Whatnot (ventes en live)",
    summary: "Ventes en direct, surtout aux enchères. Commission d’environ 6,67 % plus frais de paiement.",
    tags: ["plateforme"],
    source: GUIDES,
    body: `Plateforme 100 % live-shopping. Particulier ou professionnel.

## Formats
- Enchères (90 à 95 % des ventes).
- Achat immédiat.
- Ventes flash.

## Frais
Commission habituelle de 6,67 %, plus environ 2,2 % de frais de paiement. Des avantages de démarrage existent parfois pour les nouveaux vendeurs : vérifiez les conditions du moment.

## Conseils
- Planning de lives fixe, annoncé à l’avance.
- Vraies photos en miniature, pas d’images générées.
- Rythme visé en mode : environ 50 articles par heure.
- Commencer par les catégories où vous avez le plus de stock.
- Départ à 1 € : à réserver aux pièces qui s’y prêtent.

## Pratique
Livraison payée par l’acheteur, 14 jours de rétractation, un seul compte vendeur autorisé, paiement débloqué après acheminement.`,
  },
  {
    slug: "outils-du-marche",
    theme: "plateformes",
    title: "Les outils des autres revendeurs",
    summary: "Ce que font Kavis, Vinteer, TakaPilot et V-Tools, et ce que l’app fait ou non.",
    tags: ["outils"],
    source: GUIDES,
    body: `## Kavis : annonces par IA
Regroupe les photos, écrit titres et descriptions, lit étiquettes et mesures, propose un prix, et publie sur Vinted depuis votre ordinateur. 10 à 62,50 € HT par mois selon le volume.
Cette app fait le même travail de préparation, sans la publication automatique : c’est votre compte Vinted qui prendrait le risque.

## Vinteer : gestion et compta
Marge réelle, stock, factures, exports comptables, plusieurs comptes. Gratuit jusqu’à 15 ventes, puis 29 à 49 € par mois. Utile si vous êtes déclaré et voulez des chiffres propres. Ne remplace pas un comptable.

## TakaPilot : achats au Japon
Alertes sur les marketplaces japonaises, agent sur place et réexpédition. Calculez la marge sur le coût final : prix + commission + transport + douane et TVA. Commencez par un petit envoi test.

## V-Tools : à éviter
Achat automatique (« autocop ») et multi-comptes : contraire aux règles de Vinted, avec un vrai risque de fermeture de compte. Un achat déclenché par erreur est payé quand même.`,
  },
];
