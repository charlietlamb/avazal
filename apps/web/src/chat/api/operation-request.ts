import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  newOperationId,
  OPERATION_RETENTION_MS,
  OperationId,
  OperationReceipt,
  operationStartedAt,
} from "@avazal/schema/chat/operations/operation-result";
import { Schema } from "effect";
import { workspacePath } from "@/chat/api/chat-http";
import { rejectionOf } from "@/chat/surfaces/surface-errors";
import { jsonBody, request, requestJson } from "@/lib/network/api";
import { storedSchema } from "@/lib/storage/stored-schema";

export const PENDING_OPERATIONS_KEY = "avazal:operations:v1";

const pending = storedSchema(
  PENDING_OPERATIONS_KEY,
  Schema.Record({ key: Schema.String, value: OperationId }),
  {}
);

const forget = (matches: (intent: string, id: string) => boolean) => {
  const current = pending.read();
  const kept = Object.fromEntries(
    Object.entries(current).filter(([intent, id]) => !matches(intent, id))
  );
  if (Object.keys(kept).length !== Object.keys(current).length) {
    pending.write(kept);
  }
};

const forgetIntent = (intent: string, id: string) =>
  forget((key, stored) => key === intent && stored === id);

export const fetchOperationReceipt = async (
  workspaceId: ChatWorkspaceId,
  id: string
) => {
  const receipt = await requestJson(
    OperationReceipt,
    `${workspacePath(workspaceId)}/operations/${id}`
  );
  if (
    receipt.outcome._tag === "Succeeded" ||
    receipt.outcome._tag === "Rejected"
  ) {
    forget((_intent, stored) => stored === receipt.id);
  }
  return receipt;
};

const receipts = new WeakMap<object, string>();
export const operationReceiptId = (error: unknown) =>
  typeof error === "object" && error !== null ? receipts.get(error) : undefined;

const decodeActor = Schema.decodeUnknownSync(
  Schema.Struct({ user: Schema.Struct({ id: Schema.String }) })
);

const intentKey = async (actor: string, path: string, method: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify({ actor, path, method }))
  );
  return Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, "0")
  ).join("");
};

const isExpired = (id: string, now: number) =>
  now - operationStartedAt(id) >= OPERATION_RETENTION_MS;

const claimId = (intent: string) => {
  const now = Date.now();
  const current = Object.fromEntries(
    Object.entries(pending.read()).filter(([, id]) => !isExpired(id, now))
  );
  const id = current[intent] ?? newOperationId(now);
  pending.write({ ...current, [intent]: id });
  return id;
};

export const operationRequest = async <A>(
  path: string,
  method: string,
  body: unknown,
  decode: (value: unknown) => A
): Promise<A> => {
  const session = await request("/api/auth/get-session");
  const actor = decodeActor(await session.json()).user.id;
  const intent = await intentKey(actor, path, method);
  const id = claimId(intent);
  try {
    const response = await request(path, {
      ...jsonBody(method, body),
      headers: {
        "content-type": "application/json",
        "x-avazal-operation-id": id,
      },
    });
    const value = decode(
      response.status === 204 ? undefined : await response.json()
    );
    forgetIntent(intent, id);
    return value;
  } catch (error) {
    if (typeof error === "object" && error !== null) {
      receipts.set(error, id);
    }
    const rejected = rejectionOf(error);
    if (rejected !== null && rejected.outcome === undefined) {
      forgetIntent(intent, id);
    }
    throw error;
  }
};
