import { type ReactNode, useState } from "react";
import { Envelope } from "@/components/cassa/Envelope";
import {
  TabCassa,
  TabPersone,
  TabRimborsi,
  TabSpese,
  TabVersamenti,
} from "@/components/cassa/tabs";
import { type State, calc } from "@/lib/cassa";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "cassa", icon: "🧾", label: "Saldi" },
  { key: "versamenti", icon: "⬇️", label: "Versam." },
  { key: "spese", icon: "🛒", label: "Spese" },
  { key: "rimborsi", icon: "⬆️", label: "Rimborsi" },
  { key: "persone", icon: "👥", label: "Persone" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export function TripScreen({
  title,
  S,
  setS,
  readOnly,
  cloud,
  status,
  onBack,
  personeTop,
}: {
  title: string;
  S: State;
  setS: (updater: (s: State) => State) => void;
  readOnly?: boolean;
  cloud?: boolean;
  status?: ReactNode;
  onBack: () => void;
  personeTop?: ReactNode;
}) {
  const [tab, setTab] = useState<TabKey>("cassa");
  const C = calc(S);

  return (
    <main className="min-h-screen pb-[92px]">
      <div className="flex items-center gap-2 px-4 pb-1 pt-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Torna ai viaggi"
          className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground"
        >
          ← Viaggi
        </button>
        <div className="min-w-0 flex-1">
          <h1
            className="truncate text-[20px] font-extrabold leading-tight tracking-tight text-heading"
            style={{ fontFamily: "Arial, sans-serif", textTransform: "uppercase" }}
          >
            {title}
          </h1>
          {status && <div className="text-xs text-muted-foreground">{status}</div>}
        </div>
      </div>

      <Envelope c={C} />

      <div aria-live="polite">
        {tab === "cassa" && <TabCassa C={C} />}
        {tab === "versamenti" && <TabVersamenti S={S} setS={setS} readOnly={readOnly} />}
        {tab === "spese" && <TabSpese S={S} setS={setS} readOnly={readOnly} />}
        {tab === "rimborsi" && <TabRimborsi S={S} setS={setS} readOnly={readOnly} />}
        {tab === "persone" && (
          <TabPersone S={S} setS={setS} readOnly={readOnly} cloud={cloud} top={personeTop} />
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
              tab === t.key ? "bg-accent font-bold text-primary" : "text-muted-foreground",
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
