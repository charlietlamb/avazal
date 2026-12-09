import { TargetPage } from "@avazal/ledger/api/sources/sources-schema";
import { Option, Schema } from "effect";
import { github, linear, slack } from "./provider-deliveries";
import type { ProviderFixtures } from "./provider-fixtures";
import {
  extraGithubRepo,
  extraSlackChannel,
  privateSlackChannel,
} from "./provider-targets";
import { rpc } from "./read-builders";

const targetPage = Schema.decodeUnknownOption(Schema.parseJson(TargetPage));

const listTargets = (
  sourceId: string,
  label: string,
  valid: (page: TargetPage) => boolean,
  organization = false
) => ({
  ...rpc(
    "targets.list",
    { sourceId, ...(organization && { organization }) },
    label,
    { session: true }
  ),
  payloadOf: (text: string) => {
    const page = targetPage(text);
    return Option.isSome(page) && valid(page.value) ? text : undefined;
  },
});

const exactTargets =
  (expected: Readonly<Record<string, boolean>>) =>
  ({ items, nextCursor }: TargetPage) =>
    nextCursor === null &&
    items.length === Object.keys(expected).length &&
    new Set(items.map(({ id }) => id)).size === items.length &&
    items.every(({ id, recorded }) => expected[id] === recorded);

export const endpointReads = (fixtures: ProviderFixtures) => [
  listTargets(
    fixtures.linearId,
    "targets.list Linear",
    ({ items }) =>
      items.length === 2 &&
      items.some((team) => team.id === linear.team && team.recorded)
  ),
  listTargets(
    fixtures.disconnectedLinearId,
    "targets.list Linear disconnected",
    exactTargets({})
  ),
  listTargets(
    fixtures.githubId,
    "targets.list GitHub",
    exactTargets({ [github.repo]: true, [extraGithubRepo]: false })
  ),
  listTargets(
    fixtures.slackId,
    "targets.list Slack personal",
    exactTargets({
      [slack.channel]: true,
      [extraSlackChannel]: false,
      [privateSlackChannel]: false,
    })
  ),
  listTargets(
    fixtures.slackId,
    "targets.list Slack organization",
    exactTargets({ [slack.channel]: true, [extraSlackChannel]: false }),
    true
  ),
  listTargets(
    fixtures.gmailId,
    "targets.list Gmail",
    exactTargets({ INBOX: true, IMPORTANT: false, STARRED: false })
  ),
];
