import {
  getRequestHeader,
  getRequestIP,
  updateSession,
  useSession,
} from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { emptyState, type State } from "@/lib/cassa";
import type {
  InvitePreview,
  TripAccess,
  TripPayload,
  TripSummary,
} from "@/lib/trips-shared";

type Membership = { tripId: string; participantId: string };
type ParticipantSession = { memberships: Membership[] };
type TripRow = {
  id: string;
  name: string;
  invite_token: string;
  organizer_user_id: string;
  organizer_participant_id: string | null;
  updated_at: string;
};

const SESSION_MAX_AGE = 60 * 60 * 24 * 365;

function sessionConfig() {
  return {
    password: process.env["CASSA_SESSION_SECRET"]!,
    name: "cassa_partecipante",
    maxAge: SESSION_MAX_AGE,
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: "lax" as const,
      path: "/",
    },
  };
}

async function memberships(): Promise<Membership[]> {
  const session = await useSession<ParticipantSession>(sessionConfig());
  return Array.isArray(session.data.memberships) ? session.data.memberships : [];
}

async function organizerUserId(): Promise<string | null> {
  const authorization = getRequestHeader("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice(7);
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

async function requireOrganizer(): Promise<string> {
  const userId = await organizerUserId();
  if (!userId) throw new Error("Accedi come organizzatore per continuare");
  return userId;
}

async function addMembership(tripId: string, participantId: string) {
  const current = await memberships();
  await updateSession<ParticipantSession>(sessionConfig(), {
    memberships: [
      ...current.filter((m) => m.tripId !== tripId),
      { tripId, participantId },
    ],
  });
}

async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function pinDigest(tripId: string, participantId: string, pin: string) {
  return sha256(`${tripId}:${participantId}:${pin}:${process.env["CASSA_PIN_SECRET"]!}`);
}

function sameHash(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function tripByInvite(invite: string): Promise<TripRow> {
  const { data, error } = await supabaseAdmin
    .from("trips")
    .select("id, name, invite_token, organizer_user_id, organizer_participant_id, updated_at")
    .eq("invite_token", invite)
    .maybeSingle();
  if (error) throw new Error("Impossibile leggere il viaggio");
  if (!data) throw new Error("INVITE_NOT_FOUND");
  return data;
}

export async function invitePreview(invite: string): Promise<InvitePreview> {
  const trip = await tripByInvite(invite);
  const { data, error } = await supabaseAdmin
    .from("participants")
    .select("id, name, pin_hash")
    .eq("trip_id", trip.id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error("Impossibile leggere i partecipanti");
  return {
    id: trip.id,
    name: trip.name,
    inviteToken: trip.invite_token,
    participants: data.map((p) => ({
      id: p.id,
      name: p.name,
      doc: p.id === trip.organizer_participant_id,
      claimed: Boolean(p.pin_hash),
    })),
  };
}

async function readState(trip: TripRow): Promise<State> {
  const [participants, deposits, expenses, exclusions, withdrawals, transfers] = await Promise.all([
    supabaseAdmin.from("participants").select("id, name").eq("trip_id", trip.id)
      .order("created_at", { ascending: true }).limit(200),
    supabaseAdmin.from("deposits").select("id, participant_id, type, amount, date")
      .eq("trip_id", trip.id).order("created_at", { ascending: false }).limit(10000),
    supabaseAdmin.from("expenses").select("id, description, amount, payer_id, date")
      .eq("trip_id", trip.id).order("created_at", { ascending: false }).limit(10000),
    supabaseAdmin.from("expense_exclusions").select("expense_id, participant_id")
      .eq("trip_id", trip.id).limit(10000),
    supabaseAdmin.from("withdrawals").select("id, participant_id, amount, date")
      .eq("trip_id", trip.id).order("created_at", { ascending: false }).limit(10000),
    supabaseAdmin.from("transfers")
      .select("id, from_participant_id, to_participant_id, amount, date")
      .eq("trip_id", trip.id).order("created_at", { ascending: false }).limit(10000),
  ]);
  const failure = [participants, deposits, expenses, exclusions, withdrawals, transfers].find((r) => r.error);
  if (failure?.error) throw new Error("Impossibile leggere i movimenti");

  return {
    participants: participants.data.map((p) => ({
      id: p.id,
      name: p.name,
      doc: p.id === trip.organizer_participant_id,
    })),
    deposits: deposits.data.map((d) => ({
      id: d.id,
      pid: d.participant_id,
      type: d.type,
      amount: Number(d.amount),
      date: d.date,
    })),
    expenses: expenses.data.map((e) => ({
      id: e.id,
      desc: e.description,
      amount: Number(e.amount),
      payerId: e.payer_id,
      excluded: exclusions.data.filter((x) => x.expense_id === e.id).map((x) => x.participant_id),
      date: e.date,
    })),
    withdrawals: withdrawals.data.map((w) => ({
      id: w.id,
      pid: w.participant_id,
      amount: Number(w.amount),
      date: w.date,
    })),
    transfers: transfers.data.map((t) => ({
      id: t.id,
      fromId: t.from_participant_id,
      toId: t.to_participant_id,
      amount: Number(t.amount),
      date: t.date,
    })),
  };
}

async function resolveAccess(trip: TripRow): Promise<{
  access: TripAccess;
  participantId: string;
}> {
  const userId = await organizerUserId();
  if (userId && userId === trip.organizer_user_id && trip.organizer_participant_id) {
    return { access: "doc", participantId: trip.organizer_participant_id };
  }

  const current = await memberships();
  const membership = current.find((m) => m.tripId === trip.id);
  if (membership) {
    const { data } = await supabaseAdmin
      .from("participants")
      .select("id")
      .eq("trip_id", trip.id)
      .eq("id", membership.participantId)
      .maybeSingle();
    if (data) return { access: "participant", participantId: data.id };
  }
  throw new Error("SESSION_REQUIRED");
}

export async function readTrip(invite: string): Promise<TripPayload> {
  const trip = await tripByInvite(invite);
  const identity = await resolveAccess(trip);
  return {
    trip: { id: trip.id, name: trip.name, inviteToken: trip.invite_token },
    state: await readState(trip),
    ...identity,
  };
}

export async function createTrip(name: string, docName: string): Promise<TripSummary> {
  const userId = await requireOrganizer();
  const { data, error } = await supabaseAdmin.rpc("create_trip", {
    p_user_id: userId,
    p_name: name,
    p_doc_participant_id: null,
    p_doc_name: docName,
    p_state: null,
  });
  if (error || !data?.[0]) throw new Error("Impossibile creare il viaggio");
  const row = data[0];
  const trip = await tripByInvite(row.invite_token);
  return {
    id: trip.id,
    name: trip.name,
    inviteToken: trip.invite_token,
    access: "doc",
    participantId: trip.organizer_participant_id!,
    participantName: docName,
    updatedAt: trip.updated_at,
  };
}

export async function importTrip(name: string, docParticipantId: string, state: State) {
  const userId = await requireOrganizer();
  const doc = state.participants.find((p) => p.id === docParticipantId);
  if (!doc) throw new Error("Scegli il partecipante che sarà il DOC");
  const { data, error } = await supabaseAdmin.rpc("create_trip", {
    p_user_id: userId,
    p_name: name,
    p_doc_participant_id: docParticipantId,
    p_doc_name: doc.name,
    p_state: state,
  });
  if (error || !data?.[0]) throw new Error("Impossibile importare il viaggio");
  return { inviteToken: data[0].invite_token };
}

export async function myTrips(): Promise<TripSummary[]> {
  const userId = await organizerUserId();
  const current = await memberships();
  const result: TripSummary[] = [];

  if (userId) {
    const { data: owned } = await supabaseAdmin
      .from("trips")
      .select("id, name, invite_token, organizer_user_id, organizer_participant_id, updated_at")
      .eq("organizer_user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(100);
    const ownedRows = (owned ?? []) as TripRow[];
    const docIds = ownedRows.map((t) => t.organizer_participant_id).filter((x): x is string => Boolean(x));
    const { data: docs } = docIds.length
      ? await supabaseAdmin.from("participants").select("id, trip_id, name").in("id", docIds).limit(100)
      : { data: [] };
    for (const trip of ownedRows) {
      const doc = docs.find((p) => p.trip_id === trip.id && p.id === trip.organizer_participant_id);
      if (!doc) continue;
      result.push({
        id: trip.id,
        name: trip.name,
        inviteToken: trip.invite_token,
        access: "doc",
        participantId: doc.id,
        participantName: doc.name,
        updatedAt: trip.updated_at,
      });
    }
  }

  const tripIds = [...new Set(current.map((m) => m.tripId))];
  const participantIds = [...new Set(current.map((m) => m.participantId))];
  if (tripIds.length && participantIds.length) {
    const [{ data: participantRows }, { data: tripRows }] = await Promise.all([
      supabaseAdmin.from("participants").select("id, trip_id, name")
        .in("trip_id", tripIds).in("id", participantIds).limit(100),
      supabaseAdmin.from("trips")
        .select("id, name, invite_token, organizer_user_id, organizer_participant_id, updated_at")
        .in("id", tripIds).limit(100),
    ]);
    for (const membership of current) {
      if (result.some((t) => t.id === membership.tripId)) continue;
      const participant = participantRows?.find((p) =>
        p.trip_id === membership.tripId && p.id === membership.participantId);
      const trip = (tripRows as TripRow[] | null)?.find((t) => t.id === membership.tripId);
      if (!participant || !trip) continue;
      result.push({
        id: trip.id,
        name: trip.name,
        inviteToken: trip.invite_token,
        access: "participant",
        participantId: participant.id,
        participantName: participant.name,
        updatedAt: trip.updated_at,
      });
    }
  }
  return result;
}

export async function saveTrip(tripId: string, state: State): Promise<State> {
  const userId = await requireOrganizer();
  const { error } = await supabaseAdmin.rpc("save_trip_state", {
    p_trip_id: tripId,
    p_user_id: userId,
    p_state: state,
  });
  if (error) throw new Error("Salvataggio non riuscito: solo il DOC può modificare il viaggio");
  const { data } = await supabaseAdmin
    .from("trips")
    .select("id, name, invite_token, organizer_user_id, organizer_participant_id, updated_at")
    .eq("id", tripId)
    .single();
  return readState(data as TripRow);
}

export async function joinWithPin(invite: string, participantId: string, pin: string) {
  const trip = await tripByInvite(invite);
  if (trip.organizer_participant_id === participantId) {
    throw new Error("Il DOC deve accedere con email e password");
  }
  const { data: participant, error } = await supabaseAdmin
    .from("participants")
    .select("id, name, pin_hash")
    .eq("trip_id", trip.id)
    .eq("id", participantId)
    .maybeSingle();
  if (error || !participant) throw new Error("Partecipante non trovato");

  const ipHash = await sha256(`${getRequestIP({ xForwardedFor: true }) ?? "unknown"}:${process.env["CASSA_PIN_SECRET"]!}`);
  const { data: attempt } = await supabaseAdmin
    .from("pin_attempts")
    .select("failures, locked_until")
    .eq("participant_id", participantId)
    .eq("ip_hash", ipHash)
    .maybeSingle();
  if (attempt?.locked_until && new Date(attempt.locked_until).getTime() > Date.now()) {
    throw new Error("Troppi tentativi: riprova tra qualche minuto");
  }

  const expected = participant.pin_hash;
  const supplied = await pinDigest(trip.id, participantId, pin);
  if (expected && !sameHash(expected, supplied)) {
    const failures = (attempt?.failures ?? 0) + 1;
    await supabaseAdmin.from("pin_attempts").upsert({
      participant_id: participantId,
      ip_hash: ipHash,
      failures,
      locked_until: failures >= 5 ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : null,
      updated_at: new Date().toISOString(),
    });
    throw new Error("PIN non corretto");
  }

  if (!expected) {
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from("participants")
      .update({ pin_hash: supplied, claimed_at: new Date().toISOString() })
      .eq("id", participantId)
      .is("pin_hash", null)
      .select("id");
    if (claimError || !claimed.length) throw new Error("Il PIN è già stato impostato: riprova");
  }

  await supabaseAdmin.from("pin_attempts").delete()
    .eq("participant_id", participantId).eq("ip_hash", ipHash);
  await addMembership(trip.id, participantId);
  return { ok: true, tripId: trip.id };
}

export async function leaveTrip(tripId: string) {
  const current = await memberships();
  await updateSession<ParticipantSession>(sessionConfig(), {
    memberships: current.filter((m) => m.tripId !== tripId),
  });
  return { ok: true };
}
