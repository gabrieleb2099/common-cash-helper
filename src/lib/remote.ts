/**
 * Cassa condivisa su Supabase.
 * - Il DOC accede con email e password e modifica i suoi viaggi.
 * - I partecipanti aprono il link d'invito, scelgono il nome e un PIN di 4 cifre:
 *   vedono tutto in sola lettura, aggiornato in tempo reale.
 */
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { type State, emptyState } from "@/lib/cassa";

// Chiave pubblica (publishable): può stare nel codice, i dati sono protetti dalle regole del database.
const SUPABASE_URL = "https://esrphkbcufqypeixtstd.supabase.co";
const SUPABASE_KEY = "sb_publishable_-qOTjLJhU3RzdZnPN3hOzg_4sJsAzjJ";

function safeStorage(): Storage | undefined {
  try {
    if (typeof window === "undefined") return undefined;
    localStorage.getItem("__probe__");
    return localStorage;
  } catch {
    return undefined;
  }
}

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storage: safeStorage() },
});

/* ---------- Tipi ---------- */

export type DocTrip = {
  id: string;
  name: string;
  invite_token: string;
  rev: number;
  updated_at: string;
};

export type RemoteTrip = {
  id: string;
  name: string;
  invite: string;
  state: State;
  rev: number;
};

export type InvitePreview = {
  id: string;
  name: string;
  participants: { id: string; name: string; doc: boolean; claimed: boolean }[];
};

/** Accesso di un partecipante salvato su questo telefono. */
export type Access = {
  invite: string;
  participantId: string;
  pin: string;
  name: string;
  tripName: string;
};

/* ---------- Utilità ---------- */

export function normalizeState(raw: unknown): State {
  const base = emptyState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<State>;
  return {
    participants: Array.isArray(r.participants) ? r.participants : [],
    deposits: Array.isArray(r.deposits) ? r.deposits : [],
    expenses: Array.isArray(r.expenses)
      ? r.expenses.map((e) => ({ ...e, excluded: Array.isArray(e.excluded) ? e.excluded : [] }))
      : [],
    withdrawals: Array.isArray(r.withdrawals) ? r.withdrawals : [],
    transfers: Array.isArray(r.transfers) ? r.transfers : [],
    exchanges: Array.isArray(r.exchanges) ? r.exchanges : [],
    ...(r.settings && typeof r.settings === "object" ? { settings: r.settings } : {}),
  };
}

const MESSAGES: Record<string, string> = {
  PIN_WRONG: "PIN non corretto.",
  PIN_LOCKED: "Troppi tentativi sbagliati: riprova tra 10 minuti.",
  PIN_FORMAT: "Il PIN deve avere 4 cifre.",
  INVITE_NOT_FOUND: "Link d'invito non valido o viaggio eliminato.",
  PARTICIPANT_NOT_FOUND: "Questo nome non fa più parte del viaggio.",
  REV_CONFLICT: "Il viaggio è stato modificato da un altro dispositivo: ricarico i dati.",
  NOT_ALLOWED: "Solo il DOC può modificare questo viaggio.",
  NOT_AUTHENTICATED: "Accedi di nuovo come DOC.",
};

export function errorText(e: unknown): string {
  const msg =
    e instanceof Error
      ? e.message
      : typeof e === "object" && e && "message" in e
        ? String((e as { message: unknown }).message)
        : String(e);
  for (const [k, v] of Object.entries(MESSAGES)) if (msg.includes(k)) return v;
  if (/fetch|network/i.test(msg)) return "Connessione assente: riprova quando sei online.";
  if (/Invalid login credentials/i.test(msg)) return "Email o password non corretti.";
  if (/Email not confirmed/i.test(msg))
    return "Email non ancora confermata: apri il link che ti è arrivato per email.";
  if (/already registered/i.test(msg)) return "Questa email ha già un account: usa Accedi.";
  if (/Password should be/i.test(msg)) return "La password deve avere almeno 6 caratteri.";
  return msg;
}

export function inviteLink(invite: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/?invito=${invite}`;
}

/* ---------- DOC ---------- */

export async function listDocTrips(): Promise<DocTrip[]> {
  const { data, error } = await sb
    .from("trips")
    .select("id, name, invite_token, rev, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as DocTrip[];
}

export async function getDocTrip(id: string): Promise<RemoteTrip> {
  const { data, error } = await sb
    .from("trips")
    .select("id, name, invite_token, state, rev")
    .eq("id", id)
    .single();
  if (error) throw error;
  return {
    id: data.id,
    name: data.name,
    invite: data.invite_token,
    state: normalizeState(data.state),
    rev: Number(data.rev),
  };
}

export async function createDocTrip(name: string, state: State): Promise<DocTrip> {
  const { data, error } = await sb
    .from("trips")
    .insert({ name: name.trim(), state })
    .select("id, name, invite_token, rev, updated_at")
    .single();
  if (error) throw error;
  return data as DocTrip;
}

export async function saveDocTrip(id: string, state: State, rev: number): Promise<number> {
  const { data, error } = await sb.rpc("save_trip", {
    p_trip_id: id,
    p_state: state,
    p_expected_rev: rev,
  });
  if (error) throw error;
  return Number(data);
}

export async function renameDocTrip(id: string, name: string) {
  const { error } = await sb.rpc("rename_trip", { p_trip_id: id, p_name: name });
  if (error) throw error;
}

export async function deleteDocTrip(id: string) {
  const { error } = await sb.from("trips").delete().eq("id", id);
  if (error) throw error;
}

export async function claimedParticipants(tripId: string): Promise<string[]> {
  const { data, error } = await sb.rpc("trip_claimed_participants", { p_trip_id: tripId });
  if (error) throw error;
  return (data ?? []) as string[];
}

export async function resetPin(tripId: string, participantId: string) {
  const { error } = await sb.rpc("reset_participant_pin", {
    p_trip_id: tripId,
    p_participant_id: participantId,
  });
  if (error) throw error;
}

/* ---------- Partecipanti ---------- */

export async function invitePreview(invite: string): Promise<InvitePreview> {
  const { data, error } = await sb.rpc("invite_preview", { p_invite: invite });
  if (error) throw error;
  if (!data) throw new Error("INVITE_NOT_FOUND");
  return data as InvitePreview;
}

export async function participantTrip(a: Pick<Access, "invite" | "participantId" | "pin">) {
  const { data, error } = await sb.rpc("participant_trip", {
    p_invite: a.invite,
    p_participant_id: a.participantId,
    p_pin: a.pin,
  });
  if (error) throw error;
  const d = data as { error?: string; id: string; name: string; state: unknown; rev: number };
  if (d.error) throw new Error(d.error);
  return {
    id: d.id,
    name: d.name,
    invite: a.invite,
    state: normalizeState(d.state),
    rev: Number(d.rev),
  } satisfies RemoteTrip;
}

const ACCESS_KEY = "cassa-comune-accessi";

export function loadAccesses(): Access[] {
  try {
    const v = JSON.parse(safeStorage()?.getItem(ACCESS_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function saveAccess(a: Access) {
  const list = loadAccesses().filter((x) => x.invite !== a.invite);
  safeStorage()?.setItem(ACCESS_KEY, JSON.stringify([a, ...list]));
}

export function removeAccess(invite: string) {
  safeStorage()?.setItem(
    ACCESS_KEY,
    JSON.stringify(loadAccesses().filter((x) => x.invite !== invite)),
  );
}

/* ---------- Tempo reale ---------- */

/** Chiama onChange ogni volta che il viaggio viene modificato (da qualunque dispositivo). */
export function watchTrip(invite: string, onChange: (rev: number) => void): () => void {
  const channel: RealtimeChannel = sb
    .channel("trip-" + invite)
    .on("broadcast", { event: "changed" }, (msg) => {
      const rev = Number((msg["payload"] as { rev?: number } | undefined)?.rev ?? 0);
      onChange(rev);
    })
    .subscribe();
  return () => {
    void sb.removeChannel(channel);
  };
}
