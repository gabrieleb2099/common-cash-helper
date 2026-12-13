import { useEffect, useState } from "react";
import { Field, Segmented } from "./ui";
import {
  type Money,
  type State,
  curSymbol,
  dshort,
  eur,
  exchangeRate,
  fmtRate,
  money,
  num,
} from "@/lib/cassa";
import { useEcbRate } from "@/lib/rates";

export type MoneyValue = { amount: number } & Money;

/**
 * Campo importo con scelta della valuta (€ o la valuta estera del viaggio) e cambio.
 * - `fromCash`: soldi presi dalla busta → si usa il cambio ottenuto cambiando i contanti, se c'è.
 * - `allowForeign`: false per i bonifici, che sono sempre in euro.
 */
export function useMoneyInput(
  S: State,
  { fromCash, allowForeign = true }: { fromCash: boolean; allowForeign?: boolean },
) {
  const foreign = allowForeign ? S.settings?.foreign : undefined;
  const [cur, setCur] = useState<string>("EUR");
  const [amt, setAmt] = useState("");
  const [rateTxt, setRateTxt] = useState("");
  const [touched, setTouched] = useState(false);
  const ecb = useEcbRate(foreign);

  // Se è impostata una valuta estera, la proponiamo come predefinita (in viaggio si paga in valuta)
  useEffect(() => {
    setCur(foreign ?? "EUR");
  }, [foreign]);

  const exRate = foreign ? exchangeRate(S, foreign) : null;
  const useEx = fromCash && exRate !== null;
  const auto = useEx ? exRate : (ecb?.rate ?? null);
  const source = useEx
    ? "cambio dei tuoi contanti"
    : ecb
      ? "cambio BCE" + (ecb.date ? " del " + dshort(ecb.date) : "")
      : "";

  useEffect(() => {
    if (!touched && auto) setRateTxt(fmtRate(auto));
  }, [auto, touched]);

  const isF = Boolean(foreign && cur === foreign);
  const sym = curSymbol(isF && foreign ? foreign : "EUR");
  const a = num(amt);
  const r = num(rateTxt);

  const value = (): MoneyValue | null => {
    if (!a) return null;
    if (!isF || !foreign) return { amount: a };
    if (!r) return null;
    return { amount: a, cur: foreign, rate: r };
  };

  const reset = () => {
    setAmt("");
    setTouched(false);
    if (auto) setRateTxt(fmtRate(auto));
  };

  const node = (
    <>
      {foreign && (
        <Segmented
          value={cur}
          onChange={setCur}
          options={[
            { value: foreign, label: "In " + curSymbol(foreign) + " (" + foreign + ")" },
            { value: "EUR", label: "In € (EUR)" },
          ]}
        />
      )}
      <Field
        inputMode="decimal"
        placeholder={"Importo " + sym}
        value={amt}
        onChange={(e) => setAmt(e.target.value)}
      />
      {isF && foreign && (
        <>
          <div className="mb-1 flex items-center gap-2 text-[14px] text-secondary-foreground">
            <span className="whitespace-nowrap">1 € =</span>
            <Field
              inputMode="decimal"
              placeholder="cambio"
              className="mb-0 flex-1"
              value={rateTxt}
              onChange={(e) => {
                setTouched(true);
                setRateTxt(e.target.value);
              }}
            />
            <span className="whitespace-nowrap">{curSymbol(foreign)}</span>
          </div>
          <p className="mb-2 px-1 text-[12.5px] text-muted-foreground">
            {a && r ? (
              <>
                {money(a, foreign)} ≈ <b>{eur(a / r)}</b>
              </>
            ) : !r ? (
              "Inserisci il cambio (offline non posso scaricarlo)"
            ) : (
              ""
            )}
            {source && !touched ? " · " + source : touched ? " · cambio inserito da te" : ""}
            {touched && auto && (
              <button
                type="button"
                className="ml-1 underline"
                onClick={() => {
                  setTouched(false);
                  setRateTxt(fmtRate(auto));
                }}
              >
                ripristina
              </button>
            )}
          </p>
        </>
      )}
    </>
  );

  return { node, value, reset };
}
