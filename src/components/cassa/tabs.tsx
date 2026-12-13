import { type ReactNode, useRef, useState } from "react";
import {
  ActionButton,
  Amount,
  Card,
  Chip,
  DeleteButton,
  Empty,
  Field,
  ListRow,
  Segmented,
  Select,
  Who,
} from "./ui";
import {
  type Calc,
  type State,
  dshort,
  emptyState,
  eur,
  movimentiCsv,
  num,
  today,
  uid,
} from "@/lib/cassa";
import { cn } from "@/lib/utils";

type Props = {
  S: State;
  setS: (updater: (s: State) => State) => void;
  /** Partecipante: vede tutto ma non può modificare. */
  readOnly?: boolean | undefined;
};

const pname = (S: State, id: string | null) => S.participants.find((p) => p.id === id)?.name ?? "?";

/** Nome di un partecipante: in grassetto se è il Doc. */
const PName = ({ S, id }: { S: State; id: string | null }) => {
  const p = S.participants.find((x) => x.id === id);
  return <span className={p?.doc ? "font-bold" : ""}>{p?.name ?? "?"}</span>;
};

/* ---------- Saldi ---------- */
export function TabCassa({ C }: { C: Calc }) {
  return (
    <Card title="Saldi da liquidare">
      {C.per.length === 0 ? (
        <Empty>Aggiungi i partecipanti nella scheda Persone.</Empty>
      ) : (
        C.per.map((p) => (
          <ListRow key={p.id}>
            <Who
              name={
                <>
                  <span className={p.doc ? "font-bold" : ""}>{p.name}</span>{" "}
                  {p.doc && <Chip>Doc</Chip>}
                </>
              }
              sub={
                <span className="font-mono tabular">
                  vers. {eur(p.vers)} · quota {eur(p.quota)} · anticipi {eur(p.pagamenti)} · dato{" "}
                  {eur(p.dato)} · ricevuto {eur(p.ricevuto)}
                </span>
              }
            />
            <span
              className={cn(
                "font-mono tabular font-bold",
                p.saldo < -0.005 && "text-negative-strong",
              )}
            >
              {eur(p.saldo)}
            </span>
          </ListRow>
        ))
      )}
      {C.per.length > 0 && (
        <Empty>
          Saldo positivo: la cassa gli deve soldi. Negativo: deve versare.
          {!C.per.some((p) => p.doc) &&
            " Segna chi è il Doc nella scheda Persone, così i bonifici contano come suo rimborso."}
        </Empty>
      )}
    </Card>
  );
}

/* ---------- Versamenti ---------- */
export function TabVersamenti({ S, setS, readOnly }: Props) {
  const [pid, setPid] = useState("");
  const [tipo, setTipo] = useState<"contanti" | "bonifico">("contanti");
  const [amt, setAmt] = useState("");

  const add = () => {
    const a = num(amt);
    if (!pid || !a) return;
    setS((s) => ({
      ...s,
      deposits: [{ id: uid(), pid, type: tipo, amount: a, date: today() }, ...s.deposits],
    }));
    setAmt("");
    setPid("");
  };

  return (
    <>
      {!readOnly && (
        <Card title="Nuovo versamento">
          <Select value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">Chi versa…</option>
            {S.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Segmented
            value={tipo}
            onChange={(v) => setTipo(v as "contanti" | "bonifico")}
            options={[
              { value: "contanti", label: "Contanti" },
              { value: "bonifico", label: "Bonifico al Doc" },
            ]}
          />
          <Field
            inputMode="decimal"
            placeholder="Importo €"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
          />
          <ActionButton onClick={add}>Registra versamento</ActionButton>
        </Card>
      )}
      <Card title="Registro">
        {S.deposits.length === 0 ? (
          <Empty>Nessun versamento registrato.</Empty>
        ) : (
          S.deposits.map((d) => (
            <ListRow key={d.id}>
              <Who name={<PName S={S} id={d.pid} />} sub={dshort(d.date)} />
              <Chip variant={d.type === "bonifico" ? "bank" : "green"}>{d.type}</Chip>
              <Amount value={eur(d.amount)} />
              {!readOnly && (
                <DeleteButton
                  onClick={() =>
                    setS((s) => ({ ...s, deposits: s.deposits.filter((x) => x.id !== d.id) }))
                  }
                />
              )}
            </ListRow>
          ))
        )}
      </Card>
    </>
  );
}

/* ---------- Spese ---------- */
export function TabSpese({ S, setS, readOnly }: Props) {
  const [desc, setDesc] = useState("");
  const [amt, setAmt] = useState("");
  const [payer, setPayer] = useState("");
  const [excl, setExcl] = useState<string[]>([]);

  const add = () => {
    const a = num(amt);
    if (!desc.trim() || !a) return;
    setS((s) => ({
      ...s,
      expenses: [
        {
          id: uid(),
          desc: desc.trim(),
          amount: a,
          payerId: payer || null,
          excluded: [...excl],
          date: today(),
        },
        ...s.expenses,
      ],
    }));
    setDesc("");
    setAmt("");
    setPayer("");
    setExcl([]);
  };

  return (
    <>
      {!readOnly && (
        <Card title="Nuova spesa">
          <Field
            placeholder="Descrizione (es. cena, benzina)"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
          <Field
            inputMode="decimal"
            placeholder="Importo €"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
          />
          <Select value={payer} onChange={(e) => setPayer(e.target.value)}>
            <option value="">Pagata con i contanti della cassa</option>
            {S.participants.map((p) => (
              <option key={p.id} value={p.id}>
                Anticipata da {p.name} (carta o soldi suoi)
              </option>
            ))}
          </Select>
          {S.participants.length > 0 && (
            <>
              <h2 className="mb-2.5 text-xs font-medium uppercase tracking-[0.12em] text-heading">
                Divisa tra (tocca per escludere)
              </h2>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {S.participants.map((p) => {
                  const off = excl.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setExcl((x) => (off ? x.filter((i) => i !== p.id) : [...x, p.id]))
                      }
                      className={cn(
                        "rounded-full border px-2.5 py-1.5 text-[13px]",
                        off
                          ? "border-excluded-border bg-excluded text-excluded-foreground line-through"
                          : "border-input bg-card text-secondary-foreground",
                        p.doc && "font-bold",
                      )}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <ActionButton onClick={add}>Registra spesa</ActionButton>
        </Card>
      )}
      <Card title="Registro">
        {S.expenses.length === 0 ? (
          <Empty>Nessuna spesa registrata.</Empty>
        ) : (
          S.expenses.map((e) => (
            <ListRow key={e.id}>
              <Who
                name={e.desc}
                sub={
                  <>
                    {dshort(e.date)} ·{" "}
                    {e.payerId ? (
                      <>
                        anticipo di <PName S={S} id={e.payerId} />
                      </>
                    ) : (
                      "contanti cassa"
                    )}
                    {e.excluded.length > 0 && (
                      <>
                        {" · esclusi: "}
                        {e.excluded.map((id, i) => (
                          <span key={id}>
                            {i > 0 && ", "}
                            <PName S={S} id={id} />
                          </span>
                        ))}
                      </>
                    )}
                  </>
                }
              />
              {e.payerId && <Chip variant="pay">p</Chip>}
              <Amount value={eur(e.amount)} />
              {!readOnly && (
                <DeleteButton
                  onClick={() =>
                    setS((s) => ({ ...s, expenses: s.expenses.filter((x) => x.id !== e.id) }))
                  }
                />
              )}
            </ListRow>
          ))
        )}
      </Card>
    </>
  );
}

/* ---------- Rimborsi ---------- */
export function TabRimborsi({ S, setS, readOnly }: Props) {
  const [mode, setMode] = useState<"busta" | "diretto">("busta");
  const [pid, setPid] = useState("");
  const [to, setTo] = useState("");
  const [amt, setAmt] = useState("");

  const add = () => {
    const a = num(amt);
    if (!pid || !a) return;
    if (mode === "busta") {
      setS((s) => ({
        ...s,
        withdrawals: [{ id: uid(), pid, amount: a, date: today() }, ...s.withdrawals],
      }));
    } else {
      if (!to || to === pid) return;
      setS((s) => ({
        ...s,
        transfers: [{ id: uid(), fromId: pid, toId: to, amount: a, date: today() }, ...s.transfers],
      }));
    }
    setAmt("");
    setPid("");
    setTo("");
  };

  const empty = S.withdrawals.length === 0 && S.transfers.length === 0;

  return (
    <>
      {!readOnly && (
        <Card title="Nuovo rimborso">
          <Segmented
            value={mode}
            onChange={(v) => setMode(v as "busta" | "diretto")}
            options={[
              { value: "busta", label: "Dalla cassa" },
              { value: "diretto", label: "Tra partecipanti" },
            ]}
          />
          <Select value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">{mode === "busta" ? "A chi…" : "Chi paga…"}</option>
            {S.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          {mode === "diretto" && (
            <Select value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Chi riceve…</option>
              {S.participants
                .filter((p) => p.id !== pid)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          )}
          <Field
            inputMode="decimal"
            placeholder="Importo €"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
          />
          <ActionButton onClick={add}>Registra rimborso</ActionButton>
          <Empty>
            {mode === "busta"
              ? "Solo contanti presi fisicamente dalla cassa. I bonifici ricevuti dal Doc contano già da soli come suo rimborso."
              : "Passaggio diretto di soldi tra due persone, senza toccare la cassa: chi paga scala il suo debito, chi riceve scala il suo credito."}
          </Empty>
        </Card>
      )}
      <Card title="Registro">
        {empty && <Empty>Nessun rimborso erogato.</Empty>}
        {S.withdrawals.map((w) => (
          <ListRow key={w.id}>
            <Who name={<PName S={S} id={w.pid} />} sub={dshort(w.date) + " · dalla cassa"} />
            <Amount value={eur(w.amount)} />
            {!readOnly && (
              <DeleteButton
                onClick={() =>
                  setS((s) => ({ ...s, withdrawals: s.withdrawals.filter((x) => x.id !== w.id) }))
                }
              />
            )}
          </ListRow>
        ))}
        {S.transfers.map((t) => (
          <ListRow key={t.id}>
            <Who
              name={
                <>
                  <PName S={S} id={t.fromId} /> → <PName S={S} id={t.toId} />
                </>
              }
              sub={dshort(t.date) + " · diretto"}
            />
            <Chip variant="bank">diretto</Chip>
            <Amount value={eur(t.amount)} />
            {!readOnly && (
              <DeleteButton
                onClick={() =>
                  setS((s) => ({ ...s, transfers: s.transfers.filter((x) => x.id !== t.id) }))
                }
              />
            )}
          </ListRow>
        ))}
      </Card>
    </>
  );
}

/* ---------- Persone ---------- */
export function TabPersone({
  S,
  setS,
  readOnly,
  top,
  cloud,
}: Props & { top?: ReactNode; cloud?: boolean | undefined }) {
  const [names, setNames] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const add = () => {
    const name = names.trim();
    if (!name) return;
    setS((s) => ({
      ...s,
      participants: [...s.participants, { id: uid(), name, doc: false }],
    }));
    setNames("");
  };

  const remove = (id: string) => {
    if (!confirm("Rimuovere " + pname(S, id) + " e i suoi movimenti?")) return;
    setS((s) => ({
      participants: s.participants.filter((p) => p.id !== id),
      deposits: s.deposits.filter((d) => d.pid !== id),
      withdrawals: s.withdrawals.filter((w) => w.pid !== id),
      transfers: s.transfers.filter((t) => t.fromId !== id && t.toId !== id),
      expenses: s.expenses.map((e) => ({
        ...e,
        payerId: e.payerId === id ? null : e.payerId,
        excluded: e.excluded.filter((x) => x !== id),
      })),
    }));
  };

  const scarica = async (content: string, filename: string, type: string) => {
    const file = new File([content], filename, { type });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      try {
        await nav.share({ files: [file], title: filename });
        return;
      } catch {
        /* utente ha annullato: prova il download classico */
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const esporta = () =>
    scarica(JSON.stringify(S, null, 2), "cassa-comune-" + today() + ".json", "application/json");

  const esportaCsv = () =>
    scarica(movimentiCsv(S), "movimenti-cassa-" + today() + ".csv", "text/csv;charset=utf-8");

  const importa = (input: HTMLInputElement) => {
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(String(r.result));
        if (!d || !Array.isArray(d.participants)) throw new Error("bad");
        if (
          !confirm(
            "Sostituisce tutti i dati attuali con quelli del file (" +
              d.participants.length +
              " partecipanti). Procedere?",
          )
        )
          return;
        setS(() => ({ ...emptyState(), ...d }) as State);
        alert("Dati importati.");
      } catch {
        alert("File non valido: serve un backup esportato da questa app.");
      }
    };
    r.readAsText(f);
  };

  return (
    <>
      {top}
      {!readOnly && (
        <Card title="Aggiungi persona">
          <Field
            placeholder="Nome della persona"
            value={names}
            onChange={(e) => setNames(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") add();
            }}
          />
          <ActionButton onClick={add}>Aggiungi</ActionButton>
        </Card>
      )}
      <Card title="Gruppo">
        {S.participants.length === 0 ? (
          <Empty>Nessun partecipante. Inizia da qui.</Empty>
        ) : (
          S.participants.map((p) => (
            <ListRow key={p.id}>
              <Who name={<span className={p.doc ? "font-bold" : ""}>{p.name}</span>} />
              {readOnly ? (
                p.doc && <Chip>Doc</Chip>
              ) : (
                <>
                  <Chip
                    className={p.doc ? "opacity-100" : "opacity-45"}
                    onClick={() =>
                      setS((s) => ({
                        ...s,
                        participants: s.participants.map((x) => ({
                          ...x,
                          doc: x.id === p.id ? !x.doc : false,
                        })),
                      }))
                    }
                  >
                    Doc
                  </Chip>
                  <DeleteButton onClick={() => remove(p.id)} />
                </>
              )}
            </ListRow>
          ))
        )}
      </Card>
      <Card title="Esporta movimenti">
        <ActionButton onClick={esportaCsv}>Esporta in Excel (CSV)</ActionButton>
        <Empty>
          Crea un foglio con tutti i movimenti in ordine di data (versamenti, spese, rimborsi), il
          riepilogo della cassa e i saldi di ogni persona. Si apre con Excel o come testo.
        </Empty>
      </Card>
      {!readOnly && (
        <Card title="Backup dei dati">
          <ActionButton variant="ghost" onClick={esporta}>
            Esporta backup
          </ActionButton>
          <ActionButton variant="ghost" className="mt-2" onClick={() => fileRef.current?.click()}>
            Importa da file
          </ActionButton>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => importa(e.currentTarget)}
          />
          <Empty>
            L’esportazione crea un file con tutto il registro: tienilo da parte o mandalo a un altro
            telefono, dove basta importarlo.
          </Empty>
        </Card>
      )}
      {!readOnly && !cloud && (
        <Card title="Nuovo viaggio">
          <ActionButton
            variant="ghost"
            onClick={() => {
              if (
                confirm(
                  "Cancella persone, versamenti, spese e rimborsi. Non si può annullare. Procedere?",
                )
              )
                setS(() => emptyState());
            }}
          >
            Azzera tutti i dati…
          </ActionButton>
        </Card>
      )}
    </>
  );
}
