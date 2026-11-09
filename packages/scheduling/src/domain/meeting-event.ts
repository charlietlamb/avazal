import { createHash } from "node:crypto";

const BASE32HEX = "0123456789abcdefghijklmnopqrstuv";
const EVENT_ID_LENGTH = 26;

/* Google event ids are base32hex; deriving one from the draft and slot makes
   a repeated Send invite land on the same event instead of a second one. */
export const meetingEventId = (draftId: string, start: Date) =>
  `av${Array.from(
    createHash("sha256")
      .update(`${draftId}:${start.toISOString()}`)
      .digest()
      .subarray(0, EVENT_ID_LENGTH),
    (byte) => BASE32HEX[byte % BASE32HEX.length]
  ).join("")}`;
