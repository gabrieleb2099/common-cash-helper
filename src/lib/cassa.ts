export type Participant = { id: string; name: string; doc: boolean };
export type Deposit = {
  id: string;
  pid: string;
  type: "contanti" | "bonifico";
  amount: number;
  date: string;
};
export type Expense = {
  id: string;
  desc: string;
  amount: number;
  payerId: string | null;
  excluded: string[];
  date: string;
};
export type Withdrawal = { id: string; pid: string; amount: number; date: string };
export type Transfer = {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  date: string;
};

export type State = {
  participants: Participant[];
  deposits: Deposit[];
  expenses: Expense[];
  withdrawals: Withdrawal[];
  transfers: Transfer[];
};

export const STORAGE_KEY = "cassa-comune-v1";

export const EMPTY: State = {
  participants: [],
  deposits: [],
  expenses: [],
  withdrawals: [],
  transfers: [],
};

export const emptyState = (): State => JSON.parse(JSON.stringify(EMPTY)) as State;

export const uid = () => Math.random().toString(36).slice(2, 10);
export const today = () => new Date().toISOString().slice(0, 10);
export const dshort = (iso: string) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : "");
export const eur = (n: number) =>
  new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n || 0);
export const num = (v: string) => parseFloat(String(v).replace(",", ".")) || 0;

export type PerPerson = Participant & {
  vers: number;
  quota: number;
  pagamenti: number;
  ricevuto: number;
  dato: number;
  saldo: number;
};

export type Calc = {
  cashIn: number;
  bonifici: number;
  speseCassa: number;
  prelievi: number;
  inCassa: number;
  per: PerPerson[];
};

export function calc(S: State): Calc {
  const cashIn = S.deposits
    .filter((d) => d.type === "contanti")
    .reduce((s, d) => s + d.amount, 0);
  const bonifici = S.deposits
    .filter((d) => d.type === "bonifico")
    .reduce((s, d) => s + d.amount, 0);
  const speseCassa = S.expenses.filter((e) => !e.payerId).reduce((s, e) => s + e.amount, 0);
  const prelievi = S.withdrawals.reduce((s, w) => s + w.amount, 0);
  const inCassa = cashIn - speseCassa - prelievi;

  const per = S.participants.map((p) => {
    const vers = S.deposits.filter((d) => d.pid === p.id).reduce((s, d) => s + d.amount, 0);
    const quota = S.expenses.reduce((s, e) => {
      if (e.excluded.includes(p.id)) return s;
      const n = S.participants.length - e.excluded.length;
      return n > 0 ? s + e.amount / n : s;
    }, 0);
    const pagamenti = S.expenses
      .filter((e) => e.payerId === p.id)
      .reduce((s, e) => s + e.amount, 0);
    const ricevuto =
      S.withdrawals.filter((w) => w.pid === p.id).reduce((s, w) => s + w.amount, 0) +
      S.transfers.filter((t) => t.toId === p.id).reduce((s, t) => s + t.amount, 0) +
      (p.doc ? bonifici : 0);
    const dato = S.transfers.filter((t) => t.fromId === p.id).reduce((s, t) => s + t.amount, 0);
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

  return { cashIn, bonifici, speseCassa, prelievi, inCassa, per };
}

export function loadState(): State {
  if (typeof window === "undefined") return emptyState();
  try {
    return { ...emptyState(), ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") } as State;
  } catch {
    return emptyState();
  }
}

export function saveState(s: State) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}
