import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import logoAsset from "@/assets/vagabondo-logo.png.asset.json";
import { Envelope } from "@/components/cassa/Envelope";
import {
  TabCassa,
  TabPersone,
  TabRimborsi,
  TabSpese,
  TabVersamenti,
} from "@/components/cassa/tabs";
import { type State, calc, emptyState, loadState, saveState } from "@/lib/cassa";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cassa comune — spese di gruppo in viaggio" },
      {
        name: "description",
        content:
          "Gestisci la cassa comune del viaggio: versamenti, spese divise, anticipi e rimborsi, con i saldi di ogni partecipante sempre aggiornati.",
      },
      { property: "og:title", content: "Cassa comune — spese di gruppo in viaggio" },
      {
        property: "og:description",
        content:
          "Versamenti, spese divise, anticipi e rimborsi: la busta del viaggio sempre in pari.",
      },
    ],
  }),
  component: Index,
});

const TABS = [
  { key: "cassa", icon: "🧾", label: "Saldi" },
  { key: "versamenti", icon: "⬇️", label: "Versam." },
  { key: "spese", icon: "🛒", label: "Spese" },
  { key: "rimborsi", icon: "⬆️", label: "Rimborsi" },
  { key: "persone", icon: "👥", label: "Persone" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function Index() {
  const [S, setState] = useState<State>(emptyState);
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<TabKey>("cassa");

  useEffect(() => {
    setState(loadState());
    setHydrated(true);
  }, []);

  const setS = (updater: (s: State) => State) =>
    setState((prev) => {
      const next = updater(prev);
      saveState(next);
      return next;
    });

  const C = calc(S);

  return (
    <main className="min-h-screen pb-[92px]">
      <div className="flex items-center gap-3 px-4.5 pb-1.5 pt-4.5">
        <img src={logoAsset.url} alt="Vagabondo — la compagnia dei viaggiatori" className="h-12 w-auto" />
        <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-heading" style={{ fontFamily: "Arial, sans-serif", textTransform: "uppercase" }}>
          Cassa Comune
        </h1>
      </div>

      <Envelope c={C} />

      <div aria-live="polite">
        {!hydrated ? null : (
          <>
            {tab === "cassa" && <TabCassa C={C} />}
            {tab === "versamenti" && <TabVersamenti S={S} setS={setS} />}
            {tab === "spese" && <TabSpese S={S} setS={setS} />}
            {tab === "rimborsi" && <TabRimborsi S={S} setS={setS} />}
            {tab === "persone" && <TabPersone S={S} setS={setS} />}
          </>
        )}
      </div>

      <nav className="fixed inset-x-0 bottom-0 flex border-t border-border bg-card px-1 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              window.scrollTo(0, 0);
            }}
            className={cn(
              "flex-1 rounded-[10px] px-0.5 py-2 text-[11.5px]",
              tab === t.key
                ? "bg-accent font-bold text-primary"
                : "text-muted-foreground",
            )}
          >
            <span className="block text-lg">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </main>
  );
}
