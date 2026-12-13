import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { TripScreen } from "@/components/cassa/TripScreen";
import { ActionButton, Card, Chip, Empty, Field, ListRow, Who } from "@/components/cassa/ui";
import { type State, emptyState, loadState, saveState } from "@/lib/cassa";
import {
  type Access,
  type DocTrip,
  type InvitePreview,
  type RemoteTrip,
  claimedParticipants,
  createDocTrip,
  deleteDocTrip,
  errorText,
  getDocTrip,
  invitePreview,
  inviteLink,
  listDocTrips,
  loadAccesses,
  participantTrip,
  removeAccess,
  renameDocTrip,
  resetPin,
  saveAccess,
  saveDocTrip,
  sb,
  watchTrip,
} from "@/lib/remote";
import { cn } from "@/lib/utils";

const hhmm = (d: Date) => d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

/** Ricarica quando l'app torna in primo piano e ogni tanto, come rete di sicurezza. */
function useRefreshTriggers(refresh: () => void, everyMs: number) {
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", refresh);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, everyMs);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", refresh);
      clearInterval(t);
    };
  }, [refresh, everyMs]);
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4.5 pb-3 pt-4.5">
      <img
        src="/vagabondo-logo.png"
        alt="Vagabondo — la compagnia dei viaggiatori"
        className="h-12 w-auto"
      />
      <h1
        className="flex-1 text-[24px] font-extrabold leading-tight tracking-tight text-heading"
        style={{ fontFamily: "Arial, sans-serif", textTransform: "uppercase" }}
      >
        Cassa Comune
      </h1>
      {children}
    </div>
  );
}

function ErrorBox({ text }: { text: string }) {
  return text ? <p className="mb-2 text-center text-[13.5px] text-destructive">{text}</p> : null;
}

/* ======================= HOME ======================= */

export function HomeScreen({
  session,
  openDoc,
  openAccess,
  openLocal,
}: {
  session: Session | null;
  openDoc: (id: string) => void;
  openAccess: (a: Access) => void;
  openLocal: () => void;
}) {
  const [accesses, setAccesses] = useState<Access[]>([]);
  useEffect(() => setAccesses(loadAccesses()), []);

  return (
    <main className="min-h-screen pb-10">
      <Header />
      {accesses.length > 0 && (
        <Card title="Viaggi a cui partecipi">
          {accesses.map((a) => (
            <ListRow key={a.invite}>
              <button type="button" className="flex-1 text-left" onClick={() => openAccess(a)}>
                <Who name={<b>{a.tripName}</b>} sub={"come " + a.name + " · sola lettura"} />
              </button>
              <Chip onClick={() => openAccess(a)}>Apri</Chip>
            </ListRow>
          ))}
        </Card>
      )}
      {session ? <DocHome session={session} openDoc={openDoc} /> : <DocLogin />}
      <Card title="Senza account">
        <ActionButton variant="ghost" onClick={openLocal}>
          Cassa solo su questo telefono
        </ActionButton>
        <Empty>
          Funziona anche senza internet, ma i dati restano su questo telefono e nessun altro li
          vede.
        </Empty>
      </Card>
    </main>
  );
}

function DocLogin() {
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const go = async (mode: "in" | "up") => {
    setErr("");
    setInfo("");
    if (!email.trim() || !pwd) return setErr("Inserisci email e password.");
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pwd });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password: pwd,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session)
          setInfo(
            "Account creato. Apri il link di conferma che ti è arrivato per email, poi accedi.",
          );
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Sei il DOC? Accedi">
      <Field
        type="email"
        autoComplete="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Field
        type="password"
        autoComplete="current-password"
        placeholder="Password (min. 6 caratteri)"
        value={pwd}
        onChange={(e) => setPwd(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void go("in");
        }}
      />
      <ErrorBox text={err} />
      {info && <p className="mb-2 text-center text-[13.5px] text-primary">{info}</p>}
      <ActionButton disabled={busy} onClick={() => void go("in")}>
        Accedi
      </ActionButton>
      <ActionButton variant="ghost" className="mt-2" disabled={busy} onClick={() => void go("up")}>
        Crea account DOC
      </ActionButton>
      <Empty>
        Solo il DOC ha bisogno dell'account. I partecipanti entrano con il link d'invito e un PIN.
      </Empty>
    </Card>
  );
}

function DocHome({ session, openDoc }: { session: Session; openDoc: (id: string) => void }) {
  const [trips, setTrips] = useState<DocTrip[] | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<State | null>(null);

  const load = useCallback(async () => {
    try {
      setTrips(await listDocTrips());
    } catch (e) {
      setErr(errorText(e));
    }
  }, []);

  useEffect(() => {
    void load();
    const l = loadState();
    if (l.participants.length > 0) setLocal(l);
  }, [load]);

  const create = async (state: State, fromLocal = false) => {
    setErr("");
    if (!name.trim()) return setErr("Scrivi il nome del viaggio (es. Parchi USA agosto 2027).");
    setBusy(true);
    try {
      const t = await createDocTrip(name, state);
      if (fromLocal) setLocal(null);
      setName("");
      openDoc(t.id);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card title="I tuoi viaggi (DOC)">
        {trips === null ? (
          <Empty>Caricamento…</Empty>
        ) : trips.length === 0 ? (
          <Empty>Nessun viaggio ancora: creane uno qui sotto.</Empty>
        ) : (
          trips.map((t) => (
            <ListRow key={t.id}>
              <button type="button" className="flex-1 text-left" onClick={() => openDoc(t.id)}>
                <Who
                  name={<b>{t.name}</b>}
                  sub={"modificato il " + new Date(t.updated_at).toLocaleDateString("it-IT")}
                />
              </button>
              <Chip onClick={() => openDoc(t.id)}>Apri</Chip>
            </ListRow>
          ))
        )}
      </Card>
      <Card title="Nuovo viaggio condiviso">
        <Field
          placeholder="Nome del viaggio"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
        <ErrorBox text={err} />
        <ActionButton disabled={busy} onClick={() => void create(emptyState())}>
          Crea viaggio vuoto
        </ActionButton>
        {local && (
          <>
            <ActionButton
              variant="ghost"
              className="mt-2"
              disabled={busy}
              onClick={() => void create(local, true)}
            >
              Crea con i dati di questo telefono ({local.participants.length} persone)
            </ActionButton>
            <Empty>
              Su questo telefono c'è una cassa salvata in locale: puoi caricarla nel nuovo viaggio
              condiviso.
            </Empty>
          </>
        )}
      </Card>
      <Card>
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span className="flex-1 truncate">DOC: {session.user.email}</span>
          <Chip variant="bank" onClick={() => void sb.auth.signOut()}>
            Esci
          </Chip>
        </div>
      </Card>
    </>
  );
}

/* ======================= DOC: VIAGGIO ======================= */

type SaveStatus = "ok" | "saving" | "error";

export function DocTripView({ tripId, onBack }: { tripId: string; onBack: () => void }) {
  const [trip, setTrip] = useState<RemoteTrip | null>(null);
  const [err, setErr] = useState("");
  const [status, setStatus] = useState<SaveStatus>("ok");
  const revRef = useRef(0);
  const pending = useRef<State | null>(null);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const t = await getDocTrip(tripId);
      if (pending.current || saving.current) return;
      revRef.current = t.rev;
      setTrip(t);
      setErr("");
    } catch (e) {
      setErr(errorText(e));
    }
  }, [tripId]);

  const flush = useCallback(async () => {
    if (saving.current || !pending.current) return;
    saving.current = true;
    const st = pending.current;
    pending.current = null;
    setStatus("saving");
    try {
      revRef.current = await saveDocTrip(tripId, st, revRef.current);
      setStatus("ok");
    } catch (e) {
      const msg = errorText(e);
      if (String((e as Error)?.message ?? "").includes("REV_CONFLICT")) {
        alert(msg);
        saving.current = false;
        await load();
        setStatus("ok");
        return;
      }
      pending.current = pending.current ?? st;
      setStatus("error");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 5000);
    } finally {
      saving.current = false;
    }
    if (pending.current) void flush();
  }, [tripId, load]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!trip) return;
    return watchTrip(trip.invite, (rev) => {
      if (rev > revRef.current) void load();
    });
  }, [trip?.invite, load]); // eslint-disable-line react-hooks/exhaustive-deps

  useRefreshTriggers(load, 60000);

  useEffect(() => () => clearTimeout(timer.current), []);

  const setS = (updater: (s: State) => State) =>
    setTrip((prev) => {
      if (!prev) return prev;
      const next = updater(prev.state);
      pending.current = next;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 400);
      setStatus("saving");
      return { ...prev, state: next };
    });

  if (!trip)
    return (
      <main className="min-h-screen">
        <Header />
        <Card>
          <Empty>{err || "Caricamento…"}</Empty>
          <ActionButton variant="ghost" onClick={onBack}>
            ← Torna ai viaggi
          </ActionButton>
        </Card>
      </main>
    );

  const statusText =
    status === "saving"
      ? "Salvataggio…"
      : status === "error"
        ? "⚠ Non salvato (sei offline?) — riprovo da solo"
        : "✓ Salvato · tutti vedono gli aggiornamenti";

  return (
    <TripScreen
      title={trip.name}
      S={trip.state}
      setS={setS}
      cloud
      status={<span className={cn(status === "error" && "text-destructive")}>{statusText}</span>}
      onBack={onBack}
      personeTop={
        <DocTools
          trip={trip}
          onRenamed={(name) => setTrip((t) => (t ? { ...t, name } : t))}
          onDeleted={onBack}
        />
      }
    />
  );
}

function DocTools({
  trip,
  onRenamed,
  onDeleted,
}: {
  trip: RemoteTrip;
  onRenamed: (name: string) => void;
  onDeleted: () => void;
}) {
  const [claimed, setClaimed] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const link = inviteLink(trip.invite);

  const loadClaimed = useCallback(async () => {
    try {
      setClaimed(await claimedParticipants(trip.id));
    } catch {
      /* non bloccante */
    }
  }, [trip.id]);

  useEffect(() => {
    void loadClaimed();
  }, [loadClaimed, trip.rev]);

  const share = async () => {
    const text = `Cassa comune "${trip.name}": apri il link, scegli il tuo nome e crea un PIN di 4 cifre.\n${link}`;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: "Cassa comune", text });
        return;
      } catch {
        /* annullato */
      }
    }
    window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt("Copia il link:", link);
    }
  };

  return (
    <>
      <Card title="Invita i partecipanti">
        <p className="mb-2 break-all rounded-[10px] bg-secondary px-3 py-2 font-mono text-[12px] text-secondary-foreground">
          {link}
        </p>
        <ActionButton onClick={() => void share()}>Condividi il link (WhatsApp…)</ActionButton>
        <ActionButton variant="ghost" className="mt-2" onClick={() => void copy()}>
          {copied ? "Copiato ✓" : "Copia link"}
        </ActionButton>
        <Empty>
          Prima aggiungi tutte le persone qui sotto. Ognuno apre il link, sceglie il suo nome e crea
          un PIN: vedrà tutto in tempo reale, senza poter modificare.
        </Empty>
        {trip.state.participants.length > 0 && (
          <>
            <h2 className="mb-1 mt-1 text-xs font-medium uppercase tracking-[0.12em] text-heading">
              Chi è già entrato
            </h2>
            {trip.state.participants.map((p) => {
              const on = claimed.includes(p.id);
              return (
                <ListRow key={p.id}>
                  <Who name={p.name} sub={on ? "PIN impostato" : "non ancora entrato"} />
                  {on && (
                    <Chip
                      variant="bank"
                      onClick={async () => {
                        if (!confirm(`Azzerare il PIN di ${p.name}? Ne sceglierà uno nuovo.`))
                          return;
                        try {
                          await resetPin(trip.id, p.id);
                          await loadClaimed();
                        } catch (e) {
                          alert(errorText(e));
                        }
                      }}
                    >
                      Azzera PIN
                    </Chip>
                  )}
                </ListRow>
              );
            })}
          </>
        )}
      </Card>
      <Card title="Viaggio">
        <ActionButton
          variant="ghost"
          onClick={async () => {
            const n = prompt("Nuovo nome del viaggio:", trip.name)?.trim();
            if (!n || n === trip.name) return;
            try {
              await renameDocTrip(trip.id, n.slice(0, 80));
              onRenamed(n.slice(0, 80));
            } catch (e) {
              alert(errorText(e));
            }
          }}
        >
          Rinomina viaggio
        </ActionButton>
        <ActionButton
          variant="danger"
          className="mt-2"
          onClick={async () => {
            if (
              !confirm(
                `Eliminare definitivamente "${trip.name}" per tutti? Esporta prima il CSV se ti serve.`,
              )
            )
              return;
            try {
              await deleteDocTrip(trip.id);
              onDeleted();
            } catch (e) {
              alert(errorText(e));
            }
          }}
        >
          Elimina viaggio…
        </ActionButton>
      </Card>
    </>
  );
}

/* ======================= PARTECIPANTE ======================= */

export function ParticipantTripView({
  access,
  onBack,
  onLost,
}: {
  access: Access;
  onBack: () => void;
  onLost: () => void;
}) {
  const [trip, setTrip] = useState<RemoteTrip | null>(null);
  const [err, setErr] = useState("");
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    try {
      const t = await participantTrip(access);
      setTrip(t);
      setUpdated(new Date());
      setErr("");
      if (t.name !== access.tripName) saveAccess({ ...access, tripName: t.name });
    } catch (e) {
      const raw = String((e as Error)?.message ?? "");
      if (/PIN_WRONG|INVITE_NOT_FOUND|PARTICIPANT_NOT_FOUND/.test(raw)) {
        alert(errorText(e) + " Rientra con il link d'invito.");
        removeAccess(access.invite);
        onLost();
        return;
      }
      setErr(errorText(e));
    }
  }, [access, onLost]);

  useEffect(() => {
    void load();
    return watchTrip(access.invite, () => void load());
  }, [access.invite, load]);

  useRefreshTriggers(load, 30000);

  if (!trip)
    return (
      <main className="min-h-screen">
        <Header />
        <Card>
          <Empty>{err || "Caricamento…"}</Empty>
          <ActionButton variant="ghost" onClick={onBack}>
            ← Torna ai viaggi
          </ActionButton>
        </Card>
      </main>
    );

  return (
    <TripScreen
      title={trip.name}
      S={trip.state}
      setS={() => {}}
      readOnly
      cloud
      status={
        err ? (
          <span className="text-destructive">⚠ {err}</span>
        ) : (
          <>
            👁 {access.name} · sola lettura · aggiornato alle {updated ? hhmm(updated) : "--"}
          </>
        )
      }
      onBack={onBack}
      personeTop={
        <Card title="Il tuo accesso">
          <Empty>
            Sei entrato come <b>{access.name}</b>. Le modifiche le fa il DOC: qui vedi tutto in
            tempo reale.
          </Empty>
          <ActionButton
            variant="ghost"
            onClick={() => {
              if (!confirm("Uscire da questo viaggio su questo telefono?")) return;
              removeAccess(access.invite);
              onBack();
            }}
          >
            Esci da questo viaggio
          </ActionButton>
        </Card>
      }
    />
  );
}

/* ======================= INVITO ======================= */

export function JoinScreen({
  invite,
  onJoined,
  onBack,
}: {
  invite: string;
  onJoined: (a: Access) => void;
  onBack: () => void;
}) {
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [err, setErr] = useState("");
  const [pid, setPid] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    invitePreview(invite)
      .then(setPreview)
      .catch((e) => setErr(errorText(e)));
  }, [invite]);

  const me = preview?.participants.find((p) => p.id === pid);

  const enter = async () => {
    setErr("");
    if (!/^\d{4}$/.test(pin)) return setErr("Il PIN deve avere 4 cifre.");
    if (!preview || !me) return;
    setBusy(true);
    try {
      const a: Access = {
        invite,
        participantId: me.id,
        pin,
        name: me.name,
        tripName: preview.name,
      };
      await participantTrip(a);
      saveAccess(a);
      onJoined(a);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen pb-10">
      <Header />
      {!preview ? (
        <Card>
          <Empty>{err || "Caricamento invito…"}</Empty>
          {err && (
            <ActionButton variant="ghost" onClick={onBack}>
              Vai alla pagina iniziale
            </ActionButton>
          )}
        </Card>
      ) : !me ? (
        <Card title={"Invito: " + preview.name}>
          <Empty>Chi sei? Tocca il tuo nome.</Empty>
          {preview.participants.length === 0 && (
            <Empty>Il DOC non ha ancora aggiunto i partecipanti. Riprova più tardi.</Empty>
          )}
          <div className="flex flex-wrap gap-2">
            {preview.participants.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPid(p.id);
                  setPin("");
                  setErr("");
                }}
                className={cn(
                  "rounded-full border border-input bg-card px-3.5 py-2 text-[15px] text-secondary-foreground",
                  p.doc && "font-bold",
                )}
              >
                {p.name}
                {p.claimed ? " 🔒" : ""}
              </button>
            ))}
          </div>
        </Card>
      ) : (
        <Card title={preview.name}>
          <p className="mb-2 text-[15px]">
            Ciao <b>{me.name}</b>!{" "}
            {me.claimed
              ? "Inserisci il tuo PIN."
              : "È il tuo primo accesso: scegli un PIN di 4 cifre e ricordalo."}
          </p>
          <Field
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="PIN (4 cifre)"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            onKeyDown={(e) => {
              if (e.key === "Enter") void enter();
            }}
          />
          <ErrorBox text={err} />
          <ActionButton disabled={busy} onClick={() => void enter()}>
            Entra
          </ActionButton>
          <ActionButton variant="ghost" className="mt-2" onClick={() => setPid("")}>
            Non sono {me.name}
          </ActionButton>
          {me.claimed && (
            <Empty>PIN dimenticato? Chiedi al DOC di azzerarlo e ne sceglierai uno nuovo.</Empty>
          )}
        </Card>
      )}
    </main>
  );
}

/* ======================= LOCALE ======================= */

export function LocalTripView({ onBack }: { onBack: () => void }) {
  const [S, setState] = useState<State>(emptyState);
  useEffect(() => setState(loadState()), []);
  const setS = (updater: (s: State) => State) =>
    setState((prev) => {
      const next = updater(prev);
      saveState(next);
      return next;
    });
  return (
    <TripScreen
      title="Cassa locale"
      S={S}
      setS={setS}
      status="Solo su questo telefono · non condivisa"
      onBack={onBack}
    />
  );
}
