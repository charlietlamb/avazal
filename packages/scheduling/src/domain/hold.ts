import { createHash } from "node:crypto";
import { HoldStateTag } from "@avazal/schema/holds";
import { Either, Schema } from "effect";

const MOVES: Readonly<Record<HoldStateTag, readonly HoldStateTag[]>> = {
  Requested: ["Held", "Failed"],
  Held: ["Confirmed", "Released", "Expired"],
  Failed: [],
  Confirmed: [],
  Released: [],
  Expired: [],
};

class HoldMoveRejected extends Schema.TaggedError<HoldMoveRejected>()(
  "HoldMoveRejected",
  { from: HoldStateTag, to: HoldStateTag }
) {}

export const canMove = (from: HoldStateTag, to: HoldStateTag) =>
  MOVES[from].includes(to);

export const moveHold = (from: HoldStateTag, to: HoldStateTag) =>
  canMove(from, to)
    ? Either.right(to)
    : Either.left(new HoldMoveRejected({ from, to }));

const BASE32HEX = "0123456789abcdefghijklmnopqrstuv";
const EVENT_ID_LENGTH = 26;

export const holdEventId = (holdId: string) =>
  `av${Array.from(
    createHash("sha256").update(holdId).digest().subarray(0, EVENT_ID_LENGTH),
    (byte) => BASE32HEX[byte % BASE32HEX.length]
  ).join("")}`;

export const holdTitle = (subject: string) => `Hold. ${subject}`;
