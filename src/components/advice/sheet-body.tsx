import { parseBlocks, type Inline } from "@/lib/advice/blocks";

function InlineText({ parts }: { parts: Inline }) {
  return (
    <>
      {parts.map((p, i) => (p.bold ? <strong key={i} className="font-[650]">{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </>
  );
}

/** Affiche le texte d'une fiche de conseils. */
export function SheetBody({ body }: { body: string }) {
  return (
    <div className="flex max-w-[68ch] flex-col gap-3 text-[14.5px] leading-relaxed text-ink">
      {parseBlocks(body).map((b, i) => {
        if (b.kind === "heading") return <h3 key={i} className="m-0 mt-2 text-[15px] font-semibold">{b.text}</h3>;
        if (b.kind === "list")
          return (
            <ul key={i} className="m-0 flex list-disc flex-col gap-1 pl-5 marker:text-subtle">
              {b.items.map((it, j) => (
                <li key={j}>
                  <InlineText parts={it} />
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i} className="m-0">
            {b.lines.map((l, j) => (
              <span key={j}>
                {j > 0 ? <br /> : null}
                <InlineText parts={l} />
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
