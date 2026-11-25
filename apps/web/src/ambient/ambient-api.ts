import { AMBIENT_STATE_PATH, MessageAmbient } from "@avazal/schema/ambient/api";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { Schema } from "effect";
import type { PillUndo } from "@/ambient/ambient-pill";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export const fetchAmbientState = (messages: readonly MessageRef[]) =>
  requestJson(
    Schema.Array(MessageAmbient),
    AMBIENT_STATE_PATH,
    jsonBody("POST", { messages })
  );

const undoPath = (undo: PillUndo) =>
  undo._tag === "Undo"
    ? `/v1/ambient/receipts/${encodeURIComponent(undo.receiptId)}/undo`
    : `/v1/ambient/links/${encodeURIComponent(undo.linkId)}/unlink`;

export const undoAmbient = async (undo: PillUndo) => {
  await request(undoPath(undo), { method: "POST" });
};
