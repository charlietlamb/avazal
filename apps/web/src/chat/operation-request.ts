import { ChatRejected } from "@avazal/schema/chat-api";
import {
  OperationId,
  OperationReceipt,
} from "@avazal/schema/chat-operation-result";
import { Option, Schema } from "effect";
import { jsonBody, MailRequestError, request } from "@/mail/mail-api";

const forgetConfirmedReceipt = (id: string) => {
  for (const key of Object.keys(localStorage)) {
    if (
      key.startsWith("avazal:operation:") &&
      localStorage.getItem(key) === id
    ) {
      localStorage.removeItem(key);
    }
  }
};
export const fetchOperationReceipt = async (
  workspaceId: string,
  id: string
) => {
  const response = await request(
    `/v1/chat/workspaces/${workspaceId}/operations/${id}`
  );
  const receipt = Schema.decodeUnknownSync(OperationReceipt)(
    await response.json()
  );
  if (
    receipt.outcome._tag === "Succeeded" ||
    receipt.outcome._tag === "Rejected"
  ) {
    forgetConfirmedReceipt(receipt.id);
  }
  return receipt;
};
const receipts = new WeakMap<object, string>();
export const operationReceiptId = (error: unknown) =>
  typeof error === "object" && error !== null ? receipts.get(error) : undefined;

const rejected = Schema.decodeUnknownOption(ChatRejected);
const uuid = Schema.is(OperationId);
const decodeActor = Schema.decodeUnknownSync(
  Schema.Struct({ user: Schema.Struct({ id: Schema.String }) })
);

export const operationRequest = async <A>(
  path: string,
  method: string,
  body: unknown,
  decode: (value: unknown) => A
): Promise<A> => {
  const session = await request("/api/auth/get-session");
  const actor = decodeActor(await session.json()).user.id;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify({ actor, path, method }))
  );
  const key = `avazal:operation:${Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("")}`;
  const stored = localStorage.getItem(key);
  const id = uuid(stored) ? stored : `${Date.now()}_${crypto.randomUUID()}`;
  localStorage.setItem(key, id);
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
    if (localStorage.getItem(key) === id) {
      localStorage.removeItem(key);
    }
    return value;
  } catch (error) {
    if (typeof error === "object" && error !== null) {
      receipts.set(error, id);
    }
    if (error instanceof MailRequestError) {
      const failure = rejected(error.body);
      if (
        Option.isSome(failure) &&
        failure.value.outcome === undefined &&
        localStorage.getItem(key) === id
      ) {
        localStorage.removeItem(key);
      }
    }
    throw error;
  }
};
