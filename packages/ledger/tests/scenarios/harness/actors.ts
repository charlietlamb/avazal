import { Effect } from "effect";
import { OrganizationId, PersonId } from "../../../src/schema/ids";
import { Viewer } from "../../../src/store/viewer";
import { cast, type Who } from "../org/cast";

export type Account = "slack" | "github" | "linear";

export const accounts: readonly Account[] = ["slack", "github", "linear"];

export const actorOf = (
  org: { readonly teamId: string },
  who: Who,
  account: Account
) =>
  ({
    slack: `slack:user:${org.teamId}:${cast[who].slack}`,
    github: `github:user:${cast[who].github}`,
    linear: `linear:user:${cast[who].linear}`,
  })[account];

export const asPerson = (orgId: string, who: Who) =>
  Effect.provideService(Viewer, {
    orgId: OrganizationId.make(orgId),
    principal: cast[who].person,
    person: PersonId.make(cast[who].person),
  });
