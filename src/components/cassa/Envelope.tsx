import type { Calc } from "@/lib/cassa";
import { eur, money } from "@/lib/cassa";
import { cn } from "@/lib/utils";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 py-0.5 text-[13px] text-envelope-row">
      <span>{label}</span>
      <b className={cn("font-mono tabular", strong ? "font-bold" : "font-semibold")}>{value}</b>
    </div>
  );
}

export function Envelope({ c }: { c: Calc }) {
  const multi = c.cash.length > 1;
  const eurCash = c.cash.find((x) => x.cur === "EUR")?.amount ?? 0;
  return (
    <div className="mx-4 mb-4 mt-2.5 overflow-hidden rounded-[18px] bg-envelope text-envelope-foreground shadow-envelope">
      <div
        className="h-3.5 bg-envelope-flap"
        style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 30%, 0 100%)" }}
      />
      <div className="px-4.5 pb-4.5 pt-3.5">
        <div className="text-[11px] uppercase tracking-[0.18em] text-envelope-muted">
          {multi ? "Contanti in busta (totale ≈ in euro)" : "Contanti"}
        </div>
        <div
          className={cn(
            "my-1 mb-2.5 font-mono tabular text-[40px] font-bold",
            c.inCassa < -0.005 && "text-negative",
          )}
        >
          {multi ? "≈ " : ""}
          {eur(c.inCassa)}
        </div>
        {multi && (
          <div className="mb-2 border-b border-white/20 pb-2">
            <Row label="Contanti in €" value={eur(eurCash)} strong />
            {c.cash
              .filter((x) => x.cur !== "EUR")
              .map((x) => (
                <Row
                  key={x.cur}
                  label={"Contanti in " + x.cur}
                  value={money(x.amount, x.cur) + " ≈ " + eur(x.eurEq)}
                  strong
                />
              ))}
          </div>
        )}
        <Row label="Versamenti in contanti" value={eur(c.cashIn)} />
        <Row label="Spese pagate dalla cassa" value={"−" + eur(c.speseCassa)} />
        <Row label="Rimborsi in contanti erogati" value={"−" + eur(c.prelievi)} />
        <Row label="Bonifici ricevuti dal Doc (fuori busta)" value={eur(c.bonifici)} />
      </div>
    </div>
  );
}
