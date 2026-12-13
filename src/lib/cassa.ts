export type Participant = { id: string; name: string; doc: boolean };

/**
 * Valuta di un movimento. Senza `cur` (o "EUR") l'importo è in euro.
 * `rate` = quante unità della valuta per 1 € (come il cambio BCE: 1 € = 1,15 $),
 * salvato sul movimento così i saldi non cambiano nel tempo.
 */
export type Money = { cur?: string; rate?: number };

export type Deposit = {
  id: string;
  pid: string;
  type: "contanti" | "bonifico";
  amount: number;
  date: string;
} & Money;
export type Expense = {
  id: string;
  desc: string;
  amount: number;
  payerId: string | null;
  excluded: string[];
  date: string;
  /** "carta": pagata con la carta cassa comune (payerId null). */
  via?: "carta";
} & Money;
/** Rimborso a una persona: in contanti dalla busta, oppure dalla carta cassa comune. */
export type Withdrawal = {
  id: string;
  pid: string;
  amount: number;
  date: string;
  via?: "carta";
} & Money;
export type Transfer = {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  date: string;
} & Money;
/**
 * Contanti che entrano in busta: `eur` euro diventano `amount` in valuta `cur`.
 * Senza `from` sono euro della busta cambiati; con from "carta" è un prelievo con la carta cassa comune.
 */
export type Exchange = {
  id: string;
  eur: number;
  amount: number;
  cur: string;
  date: string;
  from?: "carta";
};

/** `card`: i bonifici vanno sulla carta cassa comune (non sul conto personale del Doc). */
export type Settings = {
  foreign?: string;
  card?: boolean;
  /** Mostra la sezione "Cambio / prelievo contanti" (nascosta di default). */
  exchanges?: boolean;
};

export type State = {
  participants: Participant[];
  deposits: Deposit[];
  expenses: Expense[];
  withdrawals: Withdrawal[];
  transfers: Transfer[];
  exchanges: Exchange[];
  settings?: Settings;
};

export const STORAGE_KEY = "cassa-comune-v1";

export const EMPTY: State = {
  participants: [],
  deposits: [],
  expenses: [],
  withdrawals: [],
  transfers: [],
  exchanges: [],
};

export const emptyState = (): State => JSON.parse(JSON.stringify(EMPTY)) as State;

export const uid = () => Math.random().toString(36).slice(2, 10);
export const today = () => new Date().toISOString().slice(0, 10);
export const dshort = (iso: string) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : "");
export const eur = (n: number) =>
  new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n || 0);
export const money = (n: number, cur = "EUR") => {
  try {
    return new Intl.NumberFormat("it-IT", { style: "currency", currency: cur }).format(n || 0);
  } catch {
    return (n || 0).toFixed(2).replace(".", ",") + " " + cur;
  }
};
export const curSymbol = (cur: string) =>
  ({ EUR: "€", USD: "$", GBP: "£", JPY: "¥", CHF: "CHF" })[cur] ?? cur;
export const fmtRate = (r: number) =>
  r.toLocaleString("it-IT", { maximumFractionDigits: 4, minimumFractionDigits: 2 });

export const isForeign = (m: Money) => Boolean(m.cur && m.cur !== "EUR");
/** Valore in euro di un movimento. */
export const toEur = (m: { amount: number } & Money) =>
  !isForeign(m) ? m.amount : m.rate && m.rate > 0 ? m.amount / m.rate : 0;
/** "120,00 $ (≈ 104,35 €)" oppure "50,00 €". */
export const fmtMoney = (m: { amount: number } & Money) =>
  isForeign(m) ? money(m.amount, m.cur) + " (≈ " + eur(toEur(m)) + ")" : eur(m.amount);

/** Cambio medio ottenuto cambiando i contanti della cassa (unità per 1 €), se c'è. */
export function exchangeRate(S: State, cur: string): number | null {
  const list = S.exchanges.filter((x) => x.cur === cur && x.eur > 0);
  const e = list.reduce((s, x) => s + x.eur, 0);
  const a = list.reduce((s, x) => s + x.amount, 0);
  return e > 0 ? a / e : null;
}

/** Cambio di riferimento per valutare i contanti in valuta: cambio contanti, altrimenti l'ultimo usato. */
export function refRate(S: State, cur: string): number | null {
  const ex = exchangeRate(S, cur);
  if (ex) return ex;
  const used = [...S.deposits, ...S.expenses, ...S.withdrawals, ...S.transfers]
    .filter((m) => m.cur === cur && m.rate)
    .sort((a, b) => b.date.localeCompare(a.date));
  return used[0]?.rate ?? null;
}
export const num = (v: string) => parseFloat(String(v).replace(",", ".")) || 0;

export type PerPerson = Participant & {
  vers: number;
  quota: number;
  pagamenti: number;
  ricevuto: number;
  dato: number;
  saldo: number;
};

export type CashLine = { cur: string; amount: number; eurEq: number };

export type CardCalc = {
  on: boolean;
  bonifici: number;
  spese: number;
  rimborsi: number;
  prelievi: number;
  saldo: number;
};

export type Calc = {
  cashIn: number;
  bonifici: number;
  speseCassa: number;
  prelievi: number;
  inCassa: number;
  /** Contanti in busta per valuta (euro per primi). */
  cash: CashLine[];
  /** Carta cassa comune (se attiva). */
  card: CardCalc;
  per: PerPerson[];
};

export const isCard = (S: State) => Boolean(S.settings?.card);

export function calc(S: State): Calc {
  const sum = <T extends { amount: number } & Money>(list: T[]) =>
    list.reduce((s, m) => s + toEur(m), 0);
  const cardOn = isCard(S);
  const contanti = S.deposits.filter((d) => d.type === "contanti");
  const cashIn = sum(contanti);
  const bonifici = sum(S.deposits.filter((d) => d.type === "bonifico"));
  const cashExp = S.expenses.filter((e) => !e.payerId && e.via !== "carta");
  const cardExp = S.expenses.filter((e) => !e.payerId && e.via === "carta");
  const cashW = S.withdrawals.filter((w) => w.via !== "carta");
  const cardW = S.withdrawals.filter((w) => w.via === "carta");
  const speseCassa = sum(cashExp);
  const prelievi = sum(cashW);

  // Contanti in busta, valuta per valuta
  const byCur = new Map<string, number>([["EUR", 0]]);
  const add = (cur: string | undefined, n: number) => {
    const c = cur && cur !== "EUR" ? cur : "EUR";
    byCur.set(c, (byCur.get(c) ?? 0) + n);
  };
  for (const d of contanti) add(d.cur, d.amount);
  for (const e of cashExp) add(e.cur, -e.amount);
  for (const w of cashW) add(w.cur, -w.amount);
  for (const x of S.exchanges) {
    if (x.from !== "carta") add("EUR", -x.eur);
    add(x.cur, x.amount);
  }
  const cash: CashLine[] = [...byCur.entries()]
    .filter(([c, n]) => c === "EUR" || Math.abs(n) > 0.005)
    .map(([cur, amount]) => {
      const r = cur === "EUR" ? 1 : refRate(S, cur);
      return { cur, amount, eurEq: r ? amount / r : 0 };
    });
  const inCassa = cash.reduce((s, c) => s + c.eurEq, 0);

  const cardPrelievi = S.exchanges.filter((x) => x.from === "carta").reduce((s, x) => s + x.eur, 0);
  const card: CardCalc = {
    on: cardOn,
    bonifici,
    spese: sum(cardExp),
    rimborsi: sum(cardW),
    prelievi: cardPrelievi,
    saldo: bonifici - sum(cardExp) - sum(cardW) - cardPrelievi,
  };

  const n = S.participants.length;
  const per = S.participants.map((p) => {
    const vers = sum(S.deposits.filter((d) => d.pid === p.id));
    const quota = S.expenses.reduce((s, e) => {
      if (e.excluded.includes(p.id)) return s;
      const k = n - e.excluded.length;
      return k > 0 ? s + toEur(e) / k : s;
    }, 0);
    const pagamenti = sum(S.expenses.filter((e) => e.payerId === p.id));
    const ricevuto =
      sum(S.withdrawals.filter((w) => w.pid === p.id)) +
      sum(S.transfers.filter((t) => t.toId === p.id)) +
      (p.doc && !cardOn ? bonifici : 0);
    const dato = sum(S.transfers.filter((t) => t.fromId === p.id));
    return {
      ...p,
      vers,
      quota,
      pagamenti,
      ricevuto,
      dato,
      saldo: vers - quota + pagamenti + dato - ricevuto,
    };
  });

  return { cashIn, bonifici, speseCassa, prelievi, inCassa, cash, card, per };
}

export function loadState(): State {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<State>;
    return { ...emptyState(), ...raw, exchanges: raw.exchanges ?? [] } as State;
  } catch {
    return emptyState();
  }
}

export function saveState(s: State) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

/** Riepilogo di tutti i movimenti in formato CSV (apribile con Excel). */
export function movimentiCsv(S: State): string {
  const name = (id: string | null) => S.participants.find((p) => p.id === id)?.name ?? "Cassa";
  const n = (v: number) => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
  const q = (v: string | number) => '"' + String(v).replace(/"/g, '""') + '"';
  const row = (cols: (string | number)[]) => cols.map(q).join(";");
  const ddmmyyyy = (iso: string) =>
    iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "";
  const orig = (m: { amount: number } & Money) =>
    isForeign(m) ? n(m.amount) + " " + m.cur + " (cambio " + fmtRate(m.rate ?? 0) + ")" : "";

  type Mov = {
    date: string;
    tipo: string;
    desc: string;
    da: string;
    a: string;
    eur: number;
    orig: string;
  };
  const movs: Mov[] = [
    ...S.deposits.map((d) => ({
      date: d.date,
      tipo: "Versamento",
      desc: d.type === "contanti" ? "Contanti" : "Bonifico",
      da: name(d.pid),
      a: "Cassa",
      eur: toEur(d),
      orig: orig(d),
    })),
    ...S.expenses.map((e) => {
      const esclusi = e.excluded.map((x) => name(x)).join(", ");
      return {
        date: e.date,
        tipo: "Spesa",
        desc: e.desc + (esclusi ? " (esclusi: " + esclusi + ")" : ""),
        da: e.payerId
          ? name(e.payerId) + " (anticipata)"
          : e.via === "carta"
            ? "Carta cassa comune"
            : "Cassa contanti",
        a: "",
        eur: toEur(e),
        orig: orig(e),
      };
    }),
    ...S.withdrawals.map((w) => ({
      date: w.date,
      tipo: "Rimborso",
      desc: w.via === "carta" ? "Dalla carta cassa comune" : "Dalla cassa (contanti)",
      da: w.via === "carta" ? "Carta cassa comune" : "Cassa contanti",
      a: name(w.pid),
      eur: toEur(w),
      orig: orig(w),
    })),
    ...S.transfers.map((t) => ({
      date: t.date,
      tipo: "Rimborso",
      desc: "Passaggio diretto",
      da: name(t.fromId),
      a: name(t.toId),
      eur: toEur(t),
      orig: orig(t),
    })),
    ...S.exchanges.map((x) => ({
      date: x.date,
      tipo: x.from === "carta" ? "Prelievo con carta" : "Cambio valuta",
      desc: x.from === "carta" ? "Prelievo in " + x.cur : "Contanti cambiati in " + x.cur,
      da: x.from === "carta" ? "Carta cassa comune" : "Cassa contanti",
      a: "Cassa contanti",
      eur: x.eur,
      orig:
        x.cur === "EUR"
          ? ""
          : n(x.amount) + " " + x.cur + " (cambio " + fmtRate(x.amount / x.eur) + ")",
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const lines: string[] = [];
  lines.push(row(["MOVIMENTI"]));
  lines.push(row(["Data", "Tipo", "Descrizione", "Da", "A", "Importo (EUR)", "Importo originale"]));
  for (const m of movs)
    lines.push(row([ddmmyyyy(m.date), m.tipo, m.desc, m.da, m.a, n(m.eur), m.orig]));

  const C = calc(S);
  lines.push("");
  lines.push(row(["RIEPILOGO CASSA (EUR)"]));
  lines.push(row(["Contanti versati", n(C.cashIn)]));
  lines.push(row(["Bonifici", n(C.bonifici)]));
  lines.push(row(["Spese pagate dalla cassa", n(C.speseCassa)]));
  lines.push(row(["Rimborsi dalla cassa", n(C.prelievi)]));
  for (const c of C.cash)
    lines.push(
      row([
        "In cassa " + c.cur,
        n(c.amount) + (c.cur === "EUR" ? "" : " " + c.cur + " (≈ " + n(c.eurEq) + " EUR)"),
      ]),
    );
  lines.push(row(["In cassa totale (≈ EUR)", n(C.inCassa)]));
  if (C.card.on) {
    lines.push("");
    lines.push(row(["CARTA CASSA COMUNE (EUR)"]));
    lines.push(row(["Bonifici ricevuti", n(C.card.bonifici)]));
    lines.push(row(["Spese pagate con la carta", n(C.card.spese)]));
    lines.push(row(["Rimborsi dalla carta", n(C.card.rimborsi)]));
    lines.push(row(["Prelievi in contanti", n(C.card.prelievi)]));
    lines.push(row(["Saldo carta", n(C.card.saldo)]));
  }

  lines.push("");
  lines.push(row(["SALDI PER PERSONA (EUR)"]));
  lines.push(row(["Persona", "Versato", "Quota spese", "Anticipato", "Dato", "Ricevuto", "Saldo"]));
  for (const p of C.per)
    lines.push(
      row([
        p.name + (p.doc ? " (Doc)" : ""),
        n(p.vers),
        n(p.quota),
        n(p.pagamenti),
        n(p.dato),
        n(p.ricevuto),
        n(p.saldo),
      ]),
    );

  return "\uFEFF" + lines.join("\r\n");
}
