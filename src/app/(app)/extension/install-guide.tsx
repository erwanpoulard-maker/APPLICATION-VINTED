"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useExtension } from "@/components/extension/use-extension";
import { EXTENSION_VERSION, extensionsPage, type BrowserKind } from "@/lib/extension/expected";

const STEP_KEY = "pli-install-step";
const ZIP = "/pli-extension.zip";

/* ---------- Petits schémas qui imitent ce que la personne voit à l'écran ---------- */

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-md border border-line-strong bg-white text-[13px] shadow-sm" aria-hidden>
      <div className="flex items-center gap-2 border-b border-line bg-sunken px-3 py-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#e0e0e0]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#e0e0e0]" />
        <span className="ml-2 truncate rounded-sm bg-white px-2 py-0.5 text-xs text-muted">{title}</span>
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
}
const Hi = ({ children }: { children: ReactNode }) => (
  <span className="rounded-sm px-1.5 py-0.5 font-[650] ring-2 ring-[#e8590c] ring-offset-2">{children}</span>
);

function SchemaZip() {
  return (
    <Frame title="Téléchargements">
      <div className="flex items-start gap-3">
        <div className="flex flex-col items-center gap-1">
          <span className="flex h-10 w-9 items-center justify-center rounded-sm bg-[#f3d36b] text-[10px] font-[700]">ZIP</span>
          <span className="text-xs">pli-extension.zip</span>
        </div>
        <div className="flex flex-col rounded-sm border border-line bg-white py-1 text-xs shadow-md">
          <span className="px-3 py-1 text-muted">Ouvrir</span>
          <span className="px-3 py-1">
            <Hi>Extraire tout…</Hi>
          </span>
          <span className="px-3 py-1 text-muted">Copier</span>
        </div>
      </div>
      <p className="m-0 mt-2 text-xs text-muted">Clic droit sur le fichier → « Extraire tout… » → « Extraire ».</p>
    </Frame>
  );
}
function SchemaAddress({ page }: { page: string }) {
  return (
    <Frame title="Nouvel onglet">
      <div className="rounded-full border border-line-strong px-3 py-1.5">
        <Hi>{page}</Hi> <span className="text-muted">puis Entrée ⏎</span>
      </div>
    </Frame>
  );
}
function SchemaDevMode({ edge }: { edge: boolean }) {
  return (
    <Frame title={edge ? "edge://extensions" : "chrome://extensions"}>
      <div className={`flex items-center gap-2 ${edge ? "" : "justify-end"}`}>
        <span>Mode développeur</span>
        <Hi>
          <span className="inline-flex h-4 w-7 items-center rounded-full bg-[#1a73e8] px-0.5">
            <span className="ml-auto h-3 w-3 rounded-full bg-white" />
          </span>
        </Hi>
      </div>
      <p className="m-0 mt-2 text-xs text-muted">{edge ? "Dans Edge, l’interrupteur est dans la colonne de gauche." : "L’interrupteur est en haut à droite de la page."}</p>
    </Frame>
  );
}
function SchemaLoad({ edge }: { edge: boolean }) {
  return (
    <Frame title={edge ? "edge://extensions" : "chrome://extensions"}>
      <div className="flex flex-wrap gap-2">
        <Hi>Charger l’extension non empaquetée</Hi>
        <span className="rounded-sm border border-line px-2 py-0.5 text-muted">Empaqueter l’extension</span>
        <span className="rounded-sm border border-line px-2 py-0.5 text-muted">Mettre à jour</span>
      </div>
      <p className="m-0 mt-2 text-xs text-muted">
        Choisissez le dossier <b>pli-extension</b> (celui qui contient manifest.json) → « Sélectionner un dossier ».
      </p>
    </Frame>
  );
}
function SchemaReload() {
  return (
    <Frame title="chrome://extensions">
      <div className="flex items-center justify-between rounded-sm border border-line p-2">
        <span>
          <b>Vendia · Remplir l’annonce Vinted</b>
          <br />
          <span className="text-xs text-muted">Version ancienne</span>
        </span>
        <Hi>↻</Hi>
      </div>
      <p className="m-0 mt-2 text-xs text-muted">La flèche ronde, en bas de la carte Vendia, relit le dossier.</p>
    </Frame>
  );
}

/* ---------- Le parcours ---------- */

type Step = { title: string; body: ReactNode; schema?: ReactNode; action?: ReactNode };

function CopyAddress({ page }: { page: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(page);
          setDone(true);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? "Adresse copiée ✓" : `Copier « ${page} »`}
    </Button>
  );
}

function steps(browser: BrowserKind, update: boolean, onDownload: () => void): Step[] {
  const page = extensionsPage(browser);
  const edge = browser === "edge";
  const download: Step = {
    title: update ? "Téléchargez la nouvelle version" : "Téléchargez l’extension",
    body: (
      <>
        Le fichier <b>pli-extension.zip</b> arrive dans votre dossier <b>Téléchargements</b>.
      </>
    ),
    action: (
      <a
        href={ZIP}
        download
        onClick={onDownload}
        className="inline-flex h-[38px] items-center rounded-md bg-pin px-3.5 text-sm font-[550] text-white no-underline shadow-button hover:bg-pin-hover"
      >
        Télécharger l’extension (version {EXTENSION_VERSION})
      </a>
    ),
  };
  const extract: Step = {
    title: update ? "Remplacez l’ancien dossier" : "Décompressez-la à un endroit où elle restera",
    body: update ? (
      <>
        Supprimez l’ancien dossier <b>pli-extension</b>, puis faites clic droit sur le nouveau zip → <b>Extraire tout…</b> et choisissez le
        <b> même endroit</b> qu’avant (par exemple Documents).
      </>
    ) : (
      <>
        Ouvrez l’Explorateur de fichiers (touches <b>Windows + E</b>), allez dans <b>Téléchargements</b>, clic droit sur pli-extension.zip →{" "}
        <b>Extraire tout…</b>. Choisissez par exemple <b>Documents</b>, puis <b>Extraire</b>. Gardez ce dossier : Chrome le relit à chaque démarrage.
      </>
    ),
    schema: <SchemaZip />,
  };
  const open: Step = {
    title: `Ouvrez la page des extensions de ${edge ? "Edge" : "Chrome"}`,
    body: (
      <>
        Ouvrez un nouvel onglet (<b>Ctrl + T</b>), collez l’adresse <b>{page}</b> dans la barre du haut et appuyez sur Entrée. Pour des raisons de
        sécurité, Vendia ne peut pas ouvrir cette page à votre place.
      </>
    ),
    schema: <SchemaAddress page={page} />,
    action: <CopyAddress page={page} />,
  };
  if (update) {
    return [
      download,
      extract,
      open,
      { title: "Cliquez sur la flèche ronde de la carte Vendia", body: <>Chrome relit le dossier et passe à la nouvelle version.</>, schema: <SchemaReload /> },
    ];
  }
  return [
    download,
    extract,
    open,
    {
      title: "Activez le « Mode développeur »",
      body: <>Il sert seulement à installer une extension depuis un dossier. Rien d’autre ne change dans votre navigateur.</>,
      schema: <SchemaDevMode edge={edge} />,
    },
    {
      title: "Cliquez « Charger l’extension non empaquetée »",
      body: <>Ouvrez le dossier pli-extension, puis « Sélectionner un dossier ». La carte « Vendia · Remplir l’annonce Vinted » apparaît.</>,
      schema: <SchemaLoad edge={edge} />,
    },
  ];
}

function Status({ children, tone }: { children: ReactNode; tone: "ok" | "warn" | "wait" }) {
  const cls = tone === "ok" ? "tone-green" : tone === "warn" ? "bg-[#fdf1e2] text-[#6b3d06]" : "bg-sunken text-muted";
  return <div className={`rounded-md px-4 py-3 text-[15px] font-[600] ${cls}`}>{children}</div>;
}

export function InstallGuide() {
  const state = useExtension();
  // null = pas encore choisi : on reprend l'étape gardée avant le rechargement « J'ai fini, vérifier ».
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => {
    if (state.kind === "ok") {
      sessionStorage.removeItem(STEP_KEY);
      sessionStorage.removeItem(STEP_KEY + "-verifie");
    }
  }, [state.kind]);
  const go = (n: number) => {
    setChosen(n);
    sessionStorage.setItem(STEP_KEY, String(n));
  };

  if (state.kind === "checking") return <Status tone="wait">Vérification de l’extension…</Status>;
  if (state.kind === "phone")
    return (
      <Status tone="warn">
        L’extension s’installe sur un ordinateur, dans Google Chrome ou Microsoft Edge. Sur téléphone, Vendia marche normalement, mais l’envoi vers
        Vinted se fait depuis l’ordinateur.
      </Status>
    );
  if (state.kind === "browser")
    return (
      <div className="flex flex-col gap-3">
        <Status tone="warn">Ce navigateur ne peut pas accueillir l’extension Vendia. Il faut Google Chrome ou Microsoft Edge, sur ordinateur.</Status>
        <p className="m-0 text-sm">
          Installez Chrome (gratuit), ouvrez-y Vendia et connectez-vous à Vinted, puis revenez sur cette page :{" "}
          <a href="https://www.google.com/chrome/" target="_blank" rel="noreferrer" className="font-[600]">
            télécharger Google Chrome
          </a>
          .
        </p>
      </div>
    );
  if (state.kind === "ok")
    return (
      <div className="flex flex-col gap-2">
        <Status tone="ok">C’est bon : l’extension Vendia version {state.version} est installée et à jour.</Status>
        <p className="m-0 text-sm text-muted">
          Ouvrez une fiche article et cliquez « Mettre en brouillon sur Vinted ». Au démarrage, Chrome peut proposer de « désactiver les extensions en
          mode développeur » : cliquez sur la croix pour garder Vendia.
        </p>
      </div>
    );

  // Ce rendu n'arrive que dans le navigateur (après la vérification) : on peut lire sessionStorage.
  const current = chosen ?? (Number(sessionStorage.getItem(STEP_KEY)) || 0);
  const retried = sessionStorage.getItem(STEP_KEY + "-verifie") === "1";
  const update = state.kind === "outdated";
  const list = steps(state.browser, update, () => current === 0 && go(1));
  const last = list.length; // étape « Vérifier »
  const at = Math.min(current, last);

  return (
    <div className="flex flex-col gap-4">
      {update ? (
        <Status tone="warn">
          Votre extension a la version {state.version}, Vendia attend la {state.expected}. Mettez-la à jour : {list.length} étapes, 2 minutes.
        </Status>
      ) : (
        <Status tone="warn">
          L’extension Vendia n’est pas encore installée sur ce navigateur. Suivez les {list.length} étapes, une seule fois (environ 5 minutes).
        </Status>
      )}

      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {list.map((s, i) => {
          const done = i < at;
          const open = i === at;
          return (
            <li key={s.title} className={`rounded-md border ${open ? "border-pin bg-white" : "border-line"} p-3`}>
              <button type="button" onClick={() => go(i)} className="flex w-full cursor-pointer items-center gap-3 bg-transparent p-0 text-left">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-[650] ${done ? "bg-pin text-white" : open ? "bg-[#e8590c] text-white" : "bg-sunken"}`}
                >
                  {done ? "✓" : i + 1}
                </span>
                <b className={`text-[15px] font-[600] ${done ? "text-muted" : ""}`}>{s.title}</b>
              </button>
              {open ? (
                <div className="mt-3 grid gap-3 pl-11 md:grid-cols-[1fr_minmax(0,340px)]">
                  <div className="flex flex-col items-start gap-3">
                    <p className="m-0 text-sm">{s.body}</p>
                    <div className="flex flex-wrap gap-2">
                      {s.action}
                      <Button type="button" variant={s.action ? undefined : "primary"} onClick={() => go(i + 1)}>
                        C’est fait, étape suivante
                      </Button>
                    </div>
                  </div>
                  {s.schema}
                </div>
              ) : null}
            </li>
          );
        })}
        <li className={`rounded-md border ${at === last ? "border-pin bg-white" : "border-line"} p-3`}>
          <div className="flex items-center gap-3">
            <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-[650] ${at === last ? "bg-[#e8590c] text-white" : "bg-sunken"}`}>
              {last + 1}
            </span>
            <b className="text-[15px] font-[600]">Revenez ici et vérifiez</b>
          </div>
          {at === last ? (
            <div className="mt-3 flex flex-col items-start gap-3 pl-11">
              <p className="m-0 text-sm">Chrome ne montre l’extension qu’aux pages ouvertes après l’installation : ce bouton recharge Vendia et vérifie.</p>
              <Button type="button" variant="primary" onClick={() => {
                  sessionStorage.setItem(STEP_KEY + "-verifie", "1");
                  location.reload();
                }}>
                J’ai fini, vérifier
              </Button>
              {retried ? (
                <div className="text-sm">
                  <b>Toujours rien ?</b> Vérifiez dans {extensionsPage(state.browser)} :
                  <ul className="m-0 mt-1 pl-5">
                    <li>le « Mode développeur » est bien activé ;</li>
                    <li>la carte « Vendia » est là et son interrupteur est bleu ;</li>
                    <li>
                      vous avez choisi le dossier qui contient <b>manifest.json</b> (pas le zip, ni un dossier au-dessus) ;
                    </li>
                    <li>une erreur rouge sur la carte ? Supprimez-la et recommencez à l’étape 2.</li>
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </li>
      </ol>
    </div>
  );
}
