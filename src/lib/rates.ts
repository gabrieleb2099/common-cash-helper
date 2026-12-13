/** Cambi ufficiali BCE (via Frankfurter, gratuito, senza chiave). Valore = unità di valuta per 1 €. */
import { useEffect, useState } from "react";

export const CURRENCIES = [
  { code: "USD", label: "Dollaro USA ($)" },
  { code: "GBP", label: "Sterlina (£)" },
  { code: "CHF", label: "Franco svizzero" },
  { code: "CAD", label: "Dollaro canadese" },
  { code: "AUD", label: "Dollaro australiano" },
  { code: "JPY", label: "Yen giapponese (¥)" },
  { code: "MXN", label: "Peso messicano" },
  { code: "BRL", label: "Real brasiliano" },
  { code: "THB", label: "Baht thailandese" },
  { code: "ZAR", label: "Rand sudafricano" },
  { code: "NOK", label: "Corona norvegese" },
  { code: "SEK", label: "Corona svedese" },
  { code: "DKK", label: "Corona danese" },
  { code: "CZK", label: "Corona ceca" },
  { code: "HUF", label: "Fiorino ungherese" },
  { code: "PLN", label: "Zloty polacco" },
  { code: "TRY", label: "Lira turca" },
  { code: "ISK", label: "Corona islandese" },
  { code: "INR", label: "Rupia indiana" },
  { code: "IDR", label: "Rupia indonesiana" },
  { code: "CNY", label: "Yuan cinese" },
  { code: "KRW", label: "Won coreano" },
  { code: "NZD", label: "Dollaro neozelandese" },
] as const;

type Cached = { rate: number; date: string; at: number };
const KEY = (cur: string) => "cassa-cambio-" + cur;
const mem = new Map<string, Promise<Cached | null>>();

function readCache(cur: string): Cached | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(cur)) || "null") as Cached | null;
    return v && v.rate > 0 ? v : null;
  } catch {
    return null;
  }
}

async function fetchRate(cur: string): Promise<Cached | null> {
  const urls = [
    `https://api.frankfurter.dev/v1/latest?base=EUR&symbols=${cur}`,
    `https://api.frankfurter.app/latest?from=EUR&to=${cur}`,
  ];
  for (const url of urls) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const d = (await r.json()) as { date?: string; rates?: Record<string, number> };
      const rate = d.rates?.[cur];
      if (rate && rate > 0) {
        const v = { rate, date: d.date ?? "", at: Date.now() };
        try {
          localStorage.setItem(KEY(cur), JSON.stringify(v));
        } catch {
          /* ignore */
        }
        return v;
      }
    } catch {
      /* prova il prossimo */
    }
  }
  return readCache(cur);
}

export function getEcbRate(cur: string): Promise<Cached | null> {
  const cached = readCache(cur);
  if (cached && Date.now() - cached.at < 6 * 3600 * 1000) return Promise.resolve(cached);
  let p = mem.get(cur);
  if (!p) {
    p = fetchRate(cur);
    mem.set(cur, p);
    void p.then((v) => {
      if (!v) mem.delete(cur);
    });
  }
  return p;
}

/** Cambio BCE della valuta (null mentre carica o se offline senza dati salvati). */
export function useEcbRate(cur: string | undefined) {
  const [v, setV] = useState<Cached | null>(null);
  useEffect(() => {
    if (!cur || cur === "EUR") {
      setV(null);
      return;
    }
    let alive = true;
    setV(typeof window !== "undefined" ? readCache(cur) : null);
    void getEcbRate(cur).then((r) => {
      if (alive && r) setV(r);
    });
    return () => {
      alive = false;
    };
  }, [cur]);
  return v;
}
