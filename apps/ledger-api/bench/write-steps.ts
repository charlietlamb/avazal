import { createHmac } from "node:crypto";
import type { BenchContext } from "./bench-context";
import type { Options } from "./ledger-transport";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const SNOOZE_MS = 2 * 86_400_000;
const SEEN_BATCH = 20;
const MAPPING = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "deploy:{$.id}",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
  data: "$",
};

export interface Step {
  readonly body: object;
  readonly name: string;
  readonly options: Options;
  readonly path: string;
  readonly status?: number;
}

const session: Options = { session: true };

const signed = (body: object, id: string): Options => {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac(
    "sha256",
    Buffer.from(SECRET.replace("whsec_", ""), "base64")
  )
    .update(`${id}.${timestamp}.${JSON.stringify(body)}`)
    .digest("base64");
  return {
    anonymous: true,
    headers: {
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${signature}`,
    },
  };
};

export const writeRpc = (
  operation: string,
  body: object,
  label = operation
): Step => ({
  name: label,
  path: `/v1/${operation}`,
  body,
  options: session,
});

export const createWebhook = {
  ...writeRpc("sources.create", {
    name: "Bench deploys",
    kind: "webhook",
    mapping: MAPPING,
    secret: SECRET,
  }),
  status: 201,
};

export const cycle = (
  context: BenchContext,
  asks: readonly string[],
  webhookId: string,
  turn: number
): readonly Step[] => {
  const ask = asks[turn % asks.length] ?? "";
  const until = new Date(Date.now() + SNOOZE_MS).toISOString();
  const pair = { from: context.eventId, to: context.workEventId, rel: "about" };
  const join = {
    actor: `slack:user:T1:U${turn + 1}`,
    personId: `per_bench_${turn + 1}`,
  };
  const delivery = { service: "api", items: [{ id: `d${turn}`, sha: "abc" }] };
  return [
    writeRpc("inbox.mark", { ask, mark: "done" }, "inbox.mark done"),
    writeRpc("inbox.unmark", { ask }),
    writeRpc(
      "inbox.mark",
      { ask, mark: "snoozed", until },
      "inbox.mark snoozed"
    ),
    writeRpc("inbox.unmark", { ask }),
    writeRpc("inbox.seen", { asks: asks.slice(0, SEEN_BATCH) }),
    writeRpc(
      "links.decide",
      { ...pair, decision: "confirm" },
      "links.decide confirm"
    ),
    writeRpc(
      "links.decide",
      { ...pair, decision: "undo" },
      "links.decide undo"
    ),
    writeRpc("people.unlink", join),
    writeRpc("people.link", join),
    {
      name: "webhook ingress",
      path: `/webhooks/in/${webhookId}`,
      body: delivery,
      options: signed(delivery, `msg_${turn}`),
      status: 202,
    },
  ];
};
