import { TargetPage } from "@avazal/ledger/api/sources/sources-schema";
import { Option, Schema } from "effect";
import { linear } from "./provider-deliveries";
import type { ProviderFixtures } from "./provider-fixtures";
import { rpc } from "./read-builders";

const targetPage = Schema.decodeUnknownOption(Schema.parseJson(TargetPage));

const listTargets = (
  sourceId: string,
  label: string,
  valid: (page: typeof TargetPage.Type) => boolean
) => ({
  ...rpc("targets.list", { sourceId }, label, { session: true }),
  payloadOf: (text: string) => {
    const page = targetPage(text);
    return Option.isSome(page) && valid(page.value) ? text : undefined;
  },
});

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
    ({ items, nextCursor }) => items.length === 0 && nextCursor === null
  ),
];
