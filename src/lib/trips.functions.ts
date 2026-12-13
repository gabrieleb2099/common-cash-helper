import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { pinSchema, sharedStateSchema } from "@/lib/trips-shared";

const inviteSchema = z.string().trim().regex(/^[a-f0-9]{48}$/);

export const getInvitePreview = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ invite: inviteSchema }).parse(data))
  .handler(async ({ data }) => {
    const { invitePreview } = await import("@/lib/trips.server");
    return invitePreview(data.invite);
  });

export const listMyTrips = createServerFn({ method: "GET" }).handler(async () => {
  const { myTrips } = await import("@/lib/trips.server");
  return myTrips();
});

export const createSharedTrip = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({
    name: z.string().trim().min(1).max(80),
    docName: z.string().trim().min(1).max(80),
  }).parse(data))
  .handler(async ({ data }) => {
    const { createTrip } = await import("@/lib/trips.server");
    return createTrip(data.name, data.docName);
  });

export const importLocalTrip = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({
    name: z.string().trim().min(1).max(80),
    docParticipantId: z.string().trim().min(1).max(100),
    state: sharedStateSchema,
  }).parse(data))
  .handler(async ({ data }) => {
    const { importTrip } = await import("@/lib/trips.server");
    return importTrip(data.name, data.docParticipantId, data.state);
  });

export const joinTripWithPin = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({
    invite: inviteSchema,
    participantId: z.string().trim().min(1).max(100),
    pin: pinSchema,
  }).parse(data))
  .handler(async ({ data }) => {
    const { joinWithPin } = await import("@/lib/trips.server");
    return joinWithPin(data.invite, data.participantId, data.pin);
  });

export const getSharedTrip = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ invite: inviteSchema }).parse(data))
  .handler(async ({ data }) => {
    const { readTrip } = await import("@/lib/trips.server");
    return readTrip(data.invite);
  });

export const saveSharedTrip = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({
    tripId: z.string().uuid(),
    state: sharedStateSchema,
  }).parse(data))
  .handler(async ({ data }) => {
    const { saveTrip } = await import("@/lib/trips.server");
    return saveTrip(data.tripId, data.state);
  });

export const leaveSharedTrip = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ tripId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { leaveTrip } = await import("@/lib/trips.server");
    return leaveTrip(data.tripId);
  });
