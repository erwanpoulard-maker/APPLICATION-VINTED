import { describe, expect, it } from "vitest";
import {
  comparerNumeros, designer, direNumero, direSuite, listeNumeros, normaliserNumero, numerosEnDouble, numeroVoisin, proposerNumero, proposerSuite,
} from "./numero";

/** Articles créés dans l'ordre donné, avec leur numéro (ou rien). */
const seance = (...numeros: (string | null)[]) => numeros.map((numero, i) => ({ id: `i${i}`, n: i + 1, numero }));

describe("normaliserNumero", () => {
  it("garde ce qui est écrit sur le papier", () => {
    for (const n of ["1.1", "1.15", "12", "A09", "2-7", "Nord 3", "non trié"]) expect(normaliserNumero(n)).toBe(n);
  });

  it("nettoie ce que la main ajoute", () => {
    expect(normaliserNumero("  1.15 ")).toBe("1.15");
    expect(normaliserNumero("1,15")).toBe("1.15");
    expect(normaliserNumero("1 , 15")).toBe("1.15");
    expect(normaliserNumero("n°1.15")).toBe("1.15");
    expect(normaliserNumero("N° 1.15")).toBe("1.15");
    expect(normaliserNumero("no 12")).toBe("12");
    expect(normaliserNumero("numéro 7")).toBe("7");
    expect(normaliserNumero("#7")).toBe("7");
    expect(normaliserNumero("1.15.")).toBe("1.15");
    expect(normaliserNumero("A   12")).toBe("A 12");
  });

  it("vide = pas de numéro, et jamais plus de 20 signes", () => {
    for (const n of ["", "   ", null, undefined, "n°", "."]) expect(normaliserNumero(n)).toBeNull();
    expect(normaliserNumero("x".repeat(50))).toHaveLength(20);
  });
});

describe("numeroVoisin", () => {
  it("compte le dernier nombre", () => {
    expect(numeroVoisin("1.15")).toBe("1.16");
    expect(numeroVoisin("1.9")).toBe("1.10");
    expect(numeroVoisin("12")).toBe("13");
    expect(numeroVoisin("A09")).toBe("A10");
    expect(numeroVoisin("B-099")).toBe("B-100");
    expect(numeroVoisin("12 bis")).toBe("13");
  });

  it("compte à l'envers sans descendre sous 1", () => {
    expect(numeroVoisin("1.15", -1)).toBe("1.14");
    expect(numeroVoisin("1.10", -1)).toBe("1.9");
    expect(numeroVoisin("A10", -1)).toBe("A9");
    expect(numeroVoisin("A010", -1)).toBe("A009");
    expect(numeroVoisin("1.1", -1)).toBeNull();
  });

  it("ne sait pas compter un mot", () => {
    expect(numeroVoisin("rouge")).toBeNull();
  });
});

describe("proposerNumero", () => {
  it("propose 1.1 quand rien n'est numéroté", () => {
    expect(proposerNumero([])).toBe("1.1");
    expect(proposerNumero(seance(null, null), "i1")).toBe("1.1");
  });

  it("suit l'article d'avant", () => {
    const s = seance("1.1", "1.2", null, null);
    expect(proposerNumero(s, "i2")).toBe("1.3");
    expect(proposerNumero(s, null)).toBe("1.3");
  });

  it("suit la nouvelle série dès qu'elle commence", () => {
    expect(proposerNumero(seance("1.1", "1.2", "2.1", null), "i3")).toBe("2.2");
  });

  it("compte à l'envers quand on remplit par la fin", () => {
    expect(proposerNumero(seance(null, null, "1.15"), "i1")).toBe("1.14");
  });

  it("saute les numéros déjà pris", () => {
    expect(proposerNumero(seance("1.1", null, "1.3", "1.2"), "i1")).toBe("1.4");
    expect(proposerNumero(seance("1.3", null, null, null, "1.4"), "i1")).toBe("1.5");
  });

  it("un ancien article sans numéro prend la suite, jamais 1.0", () => {
    expect(proposerNumero(seance(null, null, "1.1", "1.2", "1.3"), "i0")).toBe("1.4");
  });

  it("ne compte pas le numéro de l'article lui-même", () => {
    expect(proposerNumero(seance("1.1", "9"), "i1")).toBe("1.2");
    expect(proposerNumero(seance("9"), "i0")).toBe("1.1");
  });

  it("ne propose rien quand le voisin est un mot", () => {
    expect(proposerNumero(seance("rouge", null), "i1")).toBeNull();
  });
});

describe("proposerSuite", () => {
  it("numérote la séance dans l'ordre", () => {
    expect(proposerSuite([null, null, null], "1.1")).toEqual(["1.1", "1.2", "1.3"]);
  });

  it("repart de ce qui est tapé, et laisse les cases tapées tranquilles", () => {
    expect(proposerSuite([null, "2.1", null, null], "1.1")).toEqual(["1.1", null, "2.2", "2.3"]);
  });

  it("saute les numéros déjà portés par d'autres articles ou tapés plus loin", () => {
    expect(proposerSuite([null, null, null], "1.1", ["1.1", "1.3"])).toEqual(["1.2", "1.4", "1.5"]);
    expect(proposerSuite([null, null, "1.2"], "1.1")).toEqual(["1.1", "1.3", null]);
  });

  it("reste vide quand il n'y a rien à compter", () => {
    expect(proposerSuite(["rouge", null], "1.1")).toEqual([null, null]);
    expect(proposerSuite([null], null)).toEqual([null]);
  });
});

describe("direSuite", () => {
  it("dit une suite d'un seul tenant", () => {
    expect(direSuite(["A21", "A22", "A23"])).toBe("A21 à A23");
    expect(direSuite(["1.9", "1.10", "1.11"])).toBe("1.9 à 1.11");
    expect(direSuite(["A21", "A22"])).toBe("A21, A22");
    expect(direSuite(["A21"])).toBe("A21");
  });
  it("sépare ce qui ne se suit pas", () => {
    expect(direSuite(["A21", "2.2", "2.3", "2.4", "sac"])).toBe("A21, 2.2 à 2.4, sac");
    expect(direSuite([])).toBe("");
  });
});

describe("numerosEnDouble", () => {
  it("repère un numéro porté deux fois, même écrit autrement", () => {
    expect([...numerosEnDouble([{ numero: "A 12" }, { numero: "a12" }, { numero: "1.1" }, { numero: null }, { numero: null }])]).toEqual(["a12"]);
  });

  it("un article vendu rend son numéro", () => {
    expect(numerosEnDouble([{ numero: "1.1", vendu: true }, { numero: "1.1" }]).size).toBe(0);
  });
});

describe("affichage et ordre", () => {
  it("dit N° ou Sans numéro", () => {
    expect(direNumero("1.15")).toBe("N° 1.15");
    expect(direNumero(null)).toBe("Sans numéro");
  });

  it("lit plusieurs numéros tapés d'un coup", () => {
    expect(listeNumeros("1.8 à 1.11, 2.3")).toEqual(["1.8", "1.9", "1.10", "1.11", "2.3"]);
    expect(listeNumeros("n° 4 - 6; 5")).toEqual(["4", "5", "6"]);
    expect(listeNumeros("A-0010 au A-0012")).toEqual(["A-0010", "A-0011", "A-0012"]);
    expect(listeNumeros("3.5 à 1.2")).toEqual(["3.5", "1.2"]);
    expect(listeNumeros("  ")).toEqual([]);
  });

  it("désigne un article par son numéro, sinon par son titre", () => {
    expect(designer({ numero: "1.4", titre: "Jean Levi’s" })).toBe("N° 1.4");
    expect(designer({ numero: null, titre: "Jean Levi’s" })).toBe("« Jean Levi’s »");
    expect(designer({ numero: null, titre: " " })).toBe("« Sans titre »");
  });

  it("range 1.2 avant 1.10", () => {
    expect(["1.10", "2.1", "1.2", "1.1"].sort(comparerNumeros)).toEqual(["1.1", "1.2", "1.10", "2.1"]);
  });
});
