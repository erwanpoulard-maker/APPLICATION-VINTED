"use client";

import { useState, type ComponentProps } from "react";

/** Champ de mot de passe avec « Voir » : au téléphone, on se trompe souvent sans le savoir. */
export function PasswordInput({ className = "", ...props }: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input
        {...props}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`h-12 w-full border-2 bg-white pr-24 pl-3.5 text-base ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Cacher le mot de passe" : "Voir le mot de passe"}
        className="absolute inset-y-0 right-0 px-4 text-sm font-bold underline"
      >
        {visible ? "Cacher" : "Voir"}
      </button>
    </span>
  );
}
