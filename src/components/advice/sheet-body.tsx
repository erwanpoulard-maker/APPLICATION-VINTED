import { parseBlocks, type Inline } from "@/lib/advice/blocks";

function InlineText({ parts }: { parts: Inline }) {
  return (
    <>
      {parts.map((p, i) => (p.bold ? <strong key={i} className="font-bold">{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </>
  );
}

/** Affiche le texte d'une fiche de conseils. */
export function SheetBody({ body }: { body: string }) {
  return (
    <div className="flex max-w-[62ch] flex-col gap-4 text-[18px] leading-relaxed">
      {parseBlocks(body).map((b, i) => {
        if (b.kind === "heading") return <h3 key={i} className="m-0 mt-5 text-[24px] leading-tight font-bold tracking-[-.02em]">{b.text}</h3>;
        if (b.kind === "list")
          return (
            <ul key={i} className="m-0 flex list-disc flex-col gap-2 pl-5">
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
