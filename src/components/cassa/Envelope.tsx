import type { Calc } from "@/lib/cassa";
import { eur } from "@/lib/cassa";
import { cn } from "@/lib/utils";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-0.5 text-[13px] text-envelope-row">
      <span>{label}</span>
      <b className="font-mono tabular font-semibold">{value}</b>
    </div>
  );
}

export function Envelope({ c }: { c: Calc }) {
  return (
    <div className="mx-4 mb-4 mt-2.5 overflow-hidden rounded-[18px] bg-envelope text-envelope-foreground shadow-envelope">
      <div
        className="h-3.5 bg-envelope-flap"
        style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 30%, 0 100%)" }}
      />
      <div className="px-4.5 pb-4.5 pt-3.5">
        <div className="text-[11px] uppercase tracking-[0.18em] text-envelope-muted">
          Contanti in busta
        </div>
        <div
          className={cn(
            "my-1 mb-2.5 font-mono tabular text-[40px] font-bold",
            c.inCassa < -0.005 && "text-negative",
          )}
        >
          {eur(c.inCassa)}
        </div>
        <Row label="Versamenti in contanti" value={eur(c.cashIn)} />
        <Row label="Spese pagate dalla cassa" value={"\u2212" + eur(c.speseCassa)} />
        <Row label="Rimborsi in contanti erogati" value={"\u2212" + eur(c.prelievi)} />
        <Row label="Bonifici ricevuti dal Doc (fuori busta)" value={eur(c.bonifici)} />
      </div>
    </div>
  );
}
