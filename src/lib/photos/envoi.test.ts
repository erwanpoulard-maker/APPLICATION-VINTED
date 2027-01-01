import { describe, expect, it } from "vitest";
import { plusProches, preparerEnvoi } from "./envoi";

describe("envoyer des photos vers un autre article", () => {
  it("les range à la suite, dans l'ordre de l'article de départ", () => {
    const r = preparerEnvoi({ depart: ["a", "b", "c", "d"], cible: ["x", "y"], photos: ["d", "b"] });
    expect(r).toEqual({ partent: ["b", "d"], restent: ["a", "c"], arrivee: ["x", "y", "b", "d"] });
  });

  it("laisse la deuxième photo passer devant quand la principale s'en va", () => {
    expect(preparerEnvoi({ depart: ["a", "b"], cible: ["x"], photos: ["a"] }).restent[0]).toBe("b");
  });

  it("donne une première photo à un article qui n'en avait pas", () => {
    const r = preparerEnvoi({ depart: ["a", "b"], cible: [], photos: ["a", "b"] });
    expect(r.restent).toEqual([]);
    expect(r.arrivee[0]).toBe("a");
  });

  it("ignore une photo qui n'est plus dans l'article", () => {
    const r = preparerEnvoi({ depart: ["a"], cible: ["x"], photos: ["partie"] });
    expect(r.partent).toEqual([]);
    expect(r.arrivee).toEqual(["x"]);
  });

  it("annuler rend à chaque photo sa place, et range à la fin celle ajoutée entre-temps", () => {
    const avant = ["a", "b", "c", "d"];
    const aller = preparerEnvoi({ depart: avant, cible: ["x"], photos: ["a", "c"] });
    const retour = preparerEnvoi({ depart: aller.arrivee, cible: [...aller.restent, "neuve"], photos: aller.partent, place: avant });
    expect(retour.arrivee).toEqual(["a", "b", "c", "d", "neuve"]);
    expect(retour.restent).toEqual(["x"]);
  });

  it("propose d'abord les vêtements d'à côté", () => {
    expect(plusProches([{ n: 1 }, { n: 9 }, { n: 4 }, { n: 6 }], 5).map((a) => a.n)).toEqual([6, 4, 9, 1]);
  });
});
