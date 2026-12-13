import { z } from "zod";
import type { State } from "@/lib/cassa";

export const pinSchema = z.string().regex(/^\d{4}$/, "Il PIN deve contenere 4 cifre");

const idSchema = z.string().trim().min(1).max(100);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amountSchema = z.number().finite().positive().max(9999999999);

export const sharedStateSchema = z.object({
  participants: z.array(z.object({
    id: idSchema,
    name: z.string().trim().min(1).max(80),
    doc: z.boolean(),
  })).max(200),
  deposits: z.array(z.object({
    id: idSchema,
    pid: idSchema,
    type: z.enum(["contanti", "bonifico"]),
    amount: amountSchema,
    date: dateSchema,
  })).max(10000),
  expenses: z.array(z.object({
    id: idSchema,
    desc: z.string().trim().min(1).max(160),
    amount: amountSchema,
    payerId: idSchema.nullable(),
    excluded: z.array(idSchema).max(200),
    date: dateSchema,
  })).max(10000),
  withdrawals: z.array(z.object({
    id: idSchema,
    pid: idSchema,
    amount: amountSchema,
    date: dateSchema,
  })).max(10000),
  transfers: z.array(z.object({
    id: idSchema,
    fromId: idSchema,
    toId: idSchema,
    amount: amountSchema,
    date: dateSchema,
  })).max(10000),
}) satisfies z.ZodType<State>;

export type TripAccess = "doc" | "participant";

export type TripSummary = {
  id: string;
  name: string;
  inviteToken: string;
  access: TripAccess;
  participantId: string;
  participantName: string;
  updatedAt: string;
};

export type InvitePreview = {
  id: string;
  name: string;
  inviteToken: string;
  participants: Array<{
    id: string;
    name: string;
    doc: boolean;
    claimed: boolean;
  }>;
};

export type TripPayload = {
  trip: {
    id: string;
    name: string;
    inviteToken: string;
  };
  state: State;
  access: TripAccess;
  selfParticipantId: string;
};
