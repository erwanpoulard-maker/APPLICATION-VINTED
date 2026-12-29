import { afterEach, describe, expect, test, vi } from "vitest";
import { chasser } from "./agents";

vi.mock("server-only", () => ({}));

/** Une fausse API : la vraie bibliothèque écrit les demandes, on regarde ce qu'elle envoie. */
type Demande = { tools?: unknown[]; system: string; container?: string; messages: { role: string; content: unknown }[] };
function api(repondre: (demande: Demande, rang: number) => object) {
  const demandes: Demande[] = [];
  vi.stubEnv("ANTHROPIC_API_KEY", "cle-de-test");
  vi.stubGlobal("fetch", async (_: unknown, init: RequestInit) => {
    demandes.push(JSON.parse(String(init.body)));
    const usage = { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 1 } };
    const corps = { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", stop_sequence: null, container: null, usage, ...repondre(demandes.at(-1)!, demandes.length) };
    return new Response(JSON.stringify(corps), { headers: { "content-type": "application/json" } });
  });
  return demandes;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const PAGES = ["https://www.leboncoin.fr/a/1", "https://www.elle.fr/2"];
const PISTE = {
  nom: "Manteau long camel",
  mots: "manteau long camel",
  pourquoi: "Il se cherche beaucoup.",
  preuves: PAGES.map((lien) => ({ fait: "120 annonces vendues ce mois-ci", lien, francaise: true })),
  bas_eur: 30,
  juste_eur: 45,
  haut_eur: 60,
  feu: "vert",
  feu_raison: null,
};
const DEBUT = [
  { type: "thinking", thinking: "", signature: "signature" },
  { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "manteau long occasion" } },
];
const PAUSE = { content: DEBUT, stop_reason: "pause_turn", container: { id: "container_1", expires_at: "2026-12-29T10:00:00Z" } };

describe("la recherche des agents", () => {
  test("mise en pause, elle reprend avec les mêmes outils, son conteneur et la réponse intacte", async () => {
    const demandes = api((d, rang) =>
      !d.tools
        ? { content: [{ type: "text", text: JSON.stringify({ pistes: [PISTE] }) }], stop_reason: "end_turn" }
        : rang === 1
          ? PAUSE
          : {
              content: [
                { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: PAGES.map((url) => ({ type: "web_search_result", url, title: url, encrypted_content: "x", page_age: null })) },
                { type: "text", text: "La note du chasseur.", citations: null },
              ],
              stop_reason: "end_turn",
            },
    );
    const r = await chasser("manteau long", "");
    const [un, deux] = demandes;
    expect(demandes).toHaveLength(3);
    expect(un.container).toBeUndefined();
    expect(deux).toMatchObject({ tools: un.tools, system: un.system, container: "container_1" });
    expect(deux.messages).toEqual([...un.messages, { role: "assistant", content: DEBUT }]);
    expect(r).toMatchObject({ controle: true, pistes: [{ nom: "Manteau long camel" }] });
  });

  test("toujours en pause au bout de quatre fois, elle s'arrête et le dit", async () => {
    const demandes = api(() => PAUSE);
    await expect(chasser("tout ce qui existe", "")).rejects.toThrow("trop large");
    expect(demandes).toHaveLength(4);
  });

  test("un compte IA vide est dit en clair", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "cle-de-test");
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } }), { status: 400, headers: { "content-type": "application/json" } }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(chasser("manteau long", "")).rejects.toThrow("plus de crédit");
  });
});
