"use client";

import { MAX_COLORS, splitColors, VINTED_COLORS } from "@/lib/catalog/attributes";

function Swatch({ hex }: { hex: string }) {
  const style =
    hex === "conic"
      ? { background: "conic-gradient(#ff5b5b, #ffd84d, #59d66b, #4db8ff, #b26bff, #ff5b5b)" }
      : hex === "transparent"
        ? { background: "repeating-conic-gradient(#e5e5e5 0 25%, #fff 0 50%) 50% / 8px 8px" }
        : { background: hex };
  return <span aria-hidden className="size-5 shrink-0 rounded-full border border-black/15" style={style} />;
}

/**
 * Couleurs de Vinted, en pastilles : un clic choisit, un second clic retire.
 * Deux couleurs au plus, comme sur Vinted. Enregistré sous la forme « Bleu, Blanc ».
 */
export function ColorPicker({ name, value, onChange }: { name: string; value: string; onChange: (v: string) => void }) {
  const chosen = splitColors(value);
  const unknown = chosen.filter((c) => !VINTED_COLORS.some((v) => v.name === c));
  const toggle = (c: string) => {
    const next = chosen.includes(c) ? chosen.filter((x) => x !== c) : chosen.length >= MAX_COLORS ? [chosen[0], c] : [...chosen, c];
    onChange(next.join(", "));
  };
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 text-[13px] font-[550]">
        Couleur <span className="font-normal text-subtle">· deux au plus, comme sur Vinted{chosen.length ? ` · choisi : ${chosen.join(", ")}` : ""}</span>
      </legend>
      <input type="hidden" name={name} value={chosen.join(", ")} />
      <div className="flex flex-wrap gap-1.5">
        {VINTED_COLORS.map((c) => {
          const on = chosen.includes(c.name);
          return (
            <button
              key={c.name}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(c.name)}
              className={`flex h-8 items-center gap-1.5 rounded-full border pr-2.5 pl-1.5 text-[13px] transition-colors ${
                on ? "border-pin bg-pin-soft font-[550] text-pin-ink" : "border-line-strong bg-surface text-muted hover:bg-sunken"
              }`}
            >
              <Swatch hex={c.hex} />
              {c.name}
            </button>
          );
        })}
      </div>
      {unknown.length ? (
        <span className="text-xs text-warn-ink">
          « {unknown.join(", ")} » n’existe pas sur Vinted : cliquez la couleur la plus proche ({" "}
          <button type="button" className="underline" onClick={() => onChange(chosen.filter((c) => !unknown.includes(c)).join(", "))}>
            retirer
          </button>{" "}
          ).
        </span>
      ) : null}
    </fieldset>
  );
}
