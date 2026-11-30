import { type ConsentState, makeConsentState } from "./consent";
import { type Harness, makeHarness } from "./harness";
import { makeSocketHub, type SocketHub } from "./http/socket";
import { type FakeViews, makeFakeViews } from "./views/views-state";
import {
  type FakeTeam,
  makeWorkspaceState,
  type WorkspaceState,
} from "./workspace/workspace-state";

export interface FakeConfig {
  readonly apiAppId: string;
  readonly appToken: string | undefined;
  autoEvents: boolean;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly verificationToken: string;
}

export interface DeliveryTarget {
  readonly signingSecret: string;
  readonly url: string;
}

export interface FakeState {
  readonly config: FakeConfig;
  readonly consent: ConsentState;
  readonly harness: Harness;
  readonly hub: SocketHub;
  interactivity: DeliveryTarget | undefined;
  target: DeliveryTarget | undefined;
  readonly views: FakeViews;
  readonly workspace: WorkspaceState;
}

export const makeFakeState = (
  team: FakeTeam,
  config: FakeConfig,
  consentingUser: string
): FakeState => ({
  config,
  consent: makeConsentState(consentingUser),
  harness: makeHarness(),
  hub: makeSocketHub(),
  interactivity: undefined,
  target: undefined,
  views: makeFakeViews(),
  workspace: makeWorkspaceState(team),
});
