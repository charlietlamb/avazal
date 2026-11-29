import type { JsonObject } from "../workspace/workspace-state";

export const TRIGGER_TTL_MS = 3000;

export interface FakeModal {
  readonly id: string;
  readonly userId: string;
  view: JsonObject;
}

export interface FakeUnfurl {
  readonly at: number;
  readonly channel: string | undefined;
  readonly source: string | undefined;
  readonly ts: string | undefined;
  readonly unfurlId: string | undefined;
  readonly unfurls: JsonObject;
}

interface FakeTrigger {
  readonly issuedAt: number;
  readonly userId: string;
}

export interface FakeViews {
  readonly homes: Map<string, JsonObject>;
  readonly modals: Map<string, FakeModal>;
  readonly triggers: Map<string, FakeTrigger>;
  readonly unfurls: FakeUnfurl[];
}

export const makeFakeViews = (): FakeViews => ({
  homes: new Map(),
  modals: new Map(),
  triggers: new Map(),
  unfurls: [],
});

export const issueTrigger = (
  views: FakeViews,
  userId: string,
  now: number,
  sequence: number
) => {
  const triggerId = `${sequence}.${now}.fake${String(sequence).padStart(6, "0")}`;
  views.triggers.set(triggerId, { userId, issuedAt: now });
  return triggerId;
};
