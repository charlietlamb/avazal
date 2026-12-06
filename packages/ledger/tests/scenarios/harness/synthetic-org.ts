import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { SourceId } from "../../../src/schema/ids";
import { LINEAR_APP_KIND } from "../../../src/sources/linear/install/linear-connections";
import { githubSource } from "../../support/test-github";
import { identify } from "../../support/test-links";
import {
  chooseChannel,
  installWorkspace,
  RUN,
  type Workspace,
} from "../../support/test-slack";
import { execute, seedSource } from "../../support/test-store";
import {
  type Channel,
  cast,
  channels,
  everyone,
  type Issue,
  type Pull,
  type Who,
} from "../org/cast";
import type { PullFacts } from "../org/github-events";
import { type IssueState, LINEAR_TEAM } from "../org/linear-events";
import { startOf } from "./timeline";

interface IssueFacts {
  readonly assignee: Who;
  readonly createdAt: string;
  readonly state: IssueState;
}

export interface Org {
  readonly github: string;
  readonly id: string;
  readonly issues: Map<Issue, IssueFacts>;
  readonly linear: SourceId;
  readonly pulls: Map<Pull, PullFacts>;
  readonly start: number;
  readonly tick: { value: number };
  readonly workspace: Workspace;
}

export type Account = "slack" | "github" | "linear";

export const actorOf = (org: Org, who: Who, account: Account) =>
  ({
    slack: `slack:user:${org.workspace.teamId}:${cast[who].slack}`,
    github: `github:user:${cast[who].github}`,
    linear: `linear:user:${cast[who].linear}`,
  })[account];

export const confirm = (org: Org, members: readonly Who[]) =>
  identify(
    org.id,
    members.flatMap((who) =>
      (["slack", "github", "linear"] as const).map((account) => ({
        op: "assert" as const,
        method: "admin",
        actor: actorOf(org, who, account),
        personId: cast[who].person,
        tier: "confirmed" as const,
        confidence: 1,
        decidedBy: cast.charlie.person,
      }))
    )
  );

export interface OrgOptions {
  readonly unconfirmed?: readonly Who[];
}

export const syntheticOrg = (name: string, options: OrgOptions = {}) =>
  Effect.gen(function* () {
    const id = `org_inbox_${name}_${RUN}`;
    const workspace = yield* installWorkspace(id);
    yield* Effect.forEach(Object.keys(channels) as Channel[], (channel) =>
      chooseChannel(workspace, channels[channel].id, channels[channel])
    );
    const github = yield* githubSource(id);
    const linear = SourceId.make(`src_linear_${name}`);
    yield* seedSource(id, linear, LINEAR_APP_KIND);
    yield* execute(sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at)
      values (${id}, ${linear}, ${LINEAR_TEAM}, 'recording', 'usr_admin', now())`);
    const org: Org = {
      id,
      workspace,
      github,
      linear,
      start: yield* startOf,
      tick: { value: 0 },
      pulls: new Map(),
      issues: new Map(),
    };
    const unconfirmed = new Set(options.unconfirmed ?? []);
    yield* confirm(
      org,
      everyone.filter((who) => !unconfirmed.has(who))
    );
    return org;
  });
