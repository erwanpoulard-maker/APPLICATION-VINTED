import { describe, expect, it } from "vitest";
import { applyTone, combineReplies, detectIntents, extractOffer, guessItems, NO_TONE, toVous } from "./buyer-message";

const first = (t: string) => detectIntents(t)[0]?.intent;
const all = (t: string) => detectIntents(t).map((d) => d.intent);

describe("reconnaître le message d'un acheteur", () => {
  it.each([
    ["Bonjour, il est toujours dispo ?", "dispo"],
    ["Toujours disponible ?", "dispo"],
    ["Vous pouvez me donner les mesures svp", "mesures"],
    ["Quelle est la longueur des manches ?", "mesures"],
    ["Il taille comment ? Je fais du M d'habitude", "taille"],
    ["Ça taille grand ?", "taille"],
    ["Il y a des défauts ?", "defauts"],
    ["Il est en quel état ?", "defauts"],
    ["Vous auriez une photo portée ?", "porte"],
    ["C'est un vrai ou un fake ?", "authentique"],
    ["Vous l'envoyez quand ?", "envoi"],
    ["Quel délai de livraison ?", "envoi"],
    ["Vous pouvez me le réserver jusqu'à vendredi ?", "reserver"],
    ["Je peux faire un échange contre un pull ?", "echange"],
    ["Tu l'as en taille au-dessus ?", "trop_petit"],
    ["Dommage, trop petit pour moi. Vous l'avez en L ?", "trop_petit"],
    ["Tu me le fais à 15€ ?", "prix"],
    ["C'est quoi ton dernier prix ?", "prix"],
    ["Tu peux baisser un peu ?", "prix"],
    ["Je prends les deux, tu me fais un prix pour le lot ?", "lot"],
    ["Je n'ai toujours pas reçu mon colis", "litige"],
    ["Le pull reçu a un trou, ce n'est pas conforme à l'annonce", "litige"],
    ["Je voudrais le retourner et être remboursé", "litige"],
  ])("« %s » → %s", (msg, intent) => {
    expect(first(msg)).toBe(intent);
  });

  it("reconnaît plusieurs questions dans un message", () => {
    const found = all("Bonjour ! Toujours dispo ? Et tu peux me donner les mesures ?");
    expect(found).toContain("dispo");
    expect(found).toContain("mesures");
  });

  it("un litige passe avant tout le reste", () => {
    expect(all("Colis perdu, je veux être remboursé, tu me l'as envoyé quand ?")).toEqual(["litige"]);
  });

  it("rien de reconnu → liste vide", () => {
    expect(detectIntents("Merci beaucoup, bonne journée")).toEqual([]);
    expect(detectIntents("")).toEqual([]);
  });
});

describe("montant proposé", () => {
  it.each([
    ["Tu me le fais à 15€ ?", 1500],
    ["12,50 € ça te va ?", 1250],
    ["je te propose 20 euros", 2000],
    ["tu le laisses à 18 ?", 1800],
    ["Ok pour 25 balles", 2500],
  ])("« %s » → %i centimes", (msg, cents) => {
    expect(extractOffer(msg)).toBe(cents);
  });

  it("ne confond pas avec des mesures, des jours ou une taille", () => {
    expect(extractOffer("Il fait 55 cm de long ?")).toBeNull();
    expect(extractOffer("Je le veux pour dans 3 jours")).toBeNull();
    expect(extractOffer("Toujours dispo ?")).toBeNull();
  });
});

describe("trouver l'article", () => {
  const items = [
    { code: "A-0003", title: "Pull col V Tommy Hilfiger bleu marine", brand: "Tommy Hilfiger", size: "M" },
    { code: "A-0012", title: "Jean Levi's 501 coupe droite bleu", brand: "Levi's", size: "W32/L32" },
    { code: "A-0020", title: "Veste en jean Levi's", brand: "Levi's", size: "L" },
  ];

  it("le numéro d'article gagne", () => {
    expect(guessItems("C'est pour l'article A-0012", items)[0].code).toBe("A-0012");
    expect(guessItems("a0003 toujours dispo ?", items)[0].code).toBe("A-0003");
  });

  it("sinon la marque et les mots du titre", () => {
    expect(guessItems("Le pull Tommy est dispo ?", items)[0].code).toBe("A-0003");
    expect(guessItems("Le jean 501 Levi's taille comment ?", items)[0].code).toBe("A-0012");
  });

  it("rien de parlant → aucune proposition", () => {
    expect(guessItems("Toujours dispo ?", items)).toEqual([]);
  });
});

describe("assembler et ajuster la réponse", () => {
  it("un seul bonjour quand on combine", () => {
    expect(combineReplies(["Bonjour, oui il est toujours disponible 🙂", "Bonjour, voici les mesures à plat :\nLargeur -> 50 cm"])).toBe(
      "Bonjour, oui il est toujours disponible 🙂\nVoici les mesures à plat :\nLargeur -> 50 cm",
    );
  });

  it("passe du tutoiement au vouvoiement", () => {
    expect(toVous("Bonjour, merci pour ton offre. Je peux te le faire à 15 €, je t’envoie l’offre.")).toBe(
      "Bonjour, merci pour votre offre. Je peux vous le faire à 15 €, je vous envoie l’offre.",
    );
    expect(toVous("N’hésite pas si tu veux une photo d’un détail.")).toBe("N’hésitez pas si vous voulez une photo d’un détail.");
    expect(toVous("Ajoute les articles au lot, et fais-moi une offre si tu veux.")).toBe("Ajoutez les articles au lot, et faites-moi une offre si vous voulez.");
    expect(toVous("pour comparer avec un de tes vêtements")).toBe("pour comparer avec un de vos vêtements");
    expect(toVous("si l’article t’intéresse")).toBe("si l’article vous intéresse");
  });

  it("ajoute un merci, retire le bonjour ou les émojis", () => {
    expect(applyTone("Bonjour, oui il est toujours disponible 🙂", { ...NO_TONE, merci: true })).toBe(
      "Bonjour, merci pour ton message ! Oui il est toujours disponible 🙂",
    );
    expect(applyTone("Bonjour, oui il est toujours disponible 🙂", { ...NO_TONE, sansBonjour: true, sansEmoji: true })).toBe("Oui il est toujours disponible");
    expect(applyTone("Bonjour, je l’envoie demain, emballé avec soin 📦", { ...NO_TONE, vous: true, merci: true })).toBe(
      "Bonjour, merci pour ton message ! Je l’envoie demain, emballé avec soin 📦".replace("ton", "votre"),
    );
  });
});
