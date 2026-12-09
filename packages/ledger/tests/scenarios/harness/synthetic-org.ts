import { Effect } from "effect";
import { githubSource } from "../../support/test-github";
import { chooseChannel, installWorkspace, RUN } from "../../support/test-slack";
import {
  type Channel,
  channels,
  everyone,
  type Issue,
  type Pull,
  type Who,
} from "../org/cast";
import type { PullFacts } from "../org/github-events";
import type { IssueState } from "../org/linear-events";
import { installLinear } from "./linear-install";
import { localTransport } from "./local-transport";
import { startOf } from "./timeline";
import type { Transport } from "./transport";

interface IssueFacts {
  readonly assignee: Who;
  readonly createdAt: string;
  readonly priority?: number;
  readonly state: IssueState;
}

export interface OrgBase {
  readonly id: string;
  readonly linearOrganization: string;
  readonly start: number;
  readonly teamId: string;
  readonly transport: Transport;
}

export interface Org extends OrgBase {
  readonly issues: Map<Issue, IssueFacts>;
  readonly pulls: Map<Pull, PullFacts>;
  readonly tick: { value: number };
}

export const orgOf = (base: OrgBase): Org => ({
  ...base,
  tick: { value: 0 },
  pulls: new Map(),
  issues: new Map(),
});

export interface OrgOptions {
  readonly unconfirmed?: readonly Who[];
}

export const syntheticOrg = (name: string, options: OrgOptions = {}) =>
  Effect.gen(function* () {
    const id = `org_inbox_${name}_${RUN}`;
    const linearOrganization = `lin-org-${name}-${RUN}`;
    const workspace = yield* installWorkspace(id);
    yield* Effect.forEach(Object.keys(channels) as Channel[], (channel) =>
      chooseChannel(workspace, channels[channel].id, channels[channel])
    );
    const github = yield* githubSource(id);
    yield* installLinear(id, linearOrganization);
    const org = orgOf({
      id,
      linearOrganization,
      teamId: workspace.teamId,
      start: yield* startOf,
      transport: yield* localTransport({ id, github, workspace }),
    });
    const unconfirmed = new Set(options.unconfirmed ?? []);
    yield* org.transport.confirm(
      everyone.filter((who) => !unconfirmed.has(who))
    );
    return org;
  });
