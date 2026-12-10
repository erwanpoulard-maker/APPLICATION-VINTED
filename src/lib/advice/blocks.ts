/**
 * Découpe le texte simple d'une fiche en blocs : intertitres « ## »,
 * listes « - » et paragraphes. Le gras **texte** est découpé en segments.
 * Pas de HTML : rien de ce que l'on tape ne peut casser la page.
 */
export type Inline = { text: string; bold: boolean }[];

export type Block =
  | { kind: "heading"; text: string }
  | { kind: "list"; items: Inline[] }
  | { kind: "paragraph"; lines: Inline[] };

export function parseInline(text: string): Inline {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((t, i) => ({ text: t, bold: i % 2 === 1 })).filter((p) => p.text !== "");
}

export function parseBlocks(body: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of body.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    let paragraph: string[] = [];
    let list: string[] = [];
    const flush = () => {
      if (paragraph.length) blocks.push({ kind: "paragraph", lines: paragraph.map(parseInline) });
      if (list.length) blocks.push({ kind: "list", items: list.map(parseInline) });
      paragraph = [];
      list = [];
    };
    for (const raw of chunk.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith("## ")) {
        flush();
        blocks.push({ kind: "heading", text: line.slice(3).trim() });
      } else if (/^[-•]\s+/.test(line)) {
        if (paragraph.length) flush();
        list.push(line.replace(/^[-•]\s+/, ""));
      } else {
        if (list.length) flush();
        paragraph.push(line);
      }
    }
    flush();
  }
  return blocks;
}

/** Texte brut (pour la recherche). */
export function plainText(body: string): string {
  return body.replace(/\*\*/g, "").replace(/^##\s+/gm, "").replace(/^[-•]\s+/gm, "");
}
