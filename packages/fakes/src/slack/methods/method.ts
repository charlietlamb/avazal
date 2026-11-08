import type { FakeState } from "../fake-state";
import type { Params } from "../http/params";
import type { FakeEvent } from "../messages/messages";
import type { JsonObject } from "../workspace/workspace-state";

export interface Caller {
  readonly appId?: string;
  readonly token: string;
  readonly userId: string;
}

export interface MethodContext {
  readonly emit: (emitted: FakeEvent) => void;
  readonly now: number;
  readonly params: Params;
  readonly request: Request;
  readonly state: FakeState;
  readonly url: URL;
}

export type SlackMethod =
  | {
      readonly auth: "user";
      readonly run: (context: MethodContext, caller: Caller) => JsonObject;
    }
  | {
      readonly auth: "self";
      readonly run: (context: MethodContext) => JsonObject;
    };

export type MethodFamily = Readonly<Record<string, SlackMethod>>;

export const userMethod = (
  run: (context: MethodContext, caller: Caller) => JsonObject
): SlackMethod => ({ auth: "user", run });
