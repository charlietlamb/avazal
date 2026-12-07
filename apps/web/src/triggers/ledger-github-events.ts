import { CATALOGUE } from "@avazal/ledger/triggers/catalogue";
import {
  DeploymentEvent,
  PullRequestEvent,
} from "@avazal/triggers/schema/github-when";
import { Schema } from "effect";
import type { GithubEvents } from "@/triggers/github-events";

type Family = (typeof CATALOGUE)[number]["family"];

const READY = CATALOGUE.filter(({ ready }) => ready);

const valuesOf = (family: Family) =>
  READY.flatMap((event) => (event.family === family ? [event.value] : []));

export const LEDGER_GITHUB: GithubEvents = {
  conditions: new Set(READY.flatMap(({ conditions }) => conditions)),
  deployments: valuesOf("deployments").filter(Schema.is(DeploymentEvent)),
  issues: [],
  pullRequests: valuesOf("pullRequests").filter(Schema.is(PullRequestEvent)),
};
