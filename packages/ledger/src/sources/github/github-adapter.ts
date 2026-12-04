import { Effect, type Option, Schema } from "effect";
import { github } from "../../intake/schemes/github";
import {
  MappedEvents,
  MappingFailed,
  type SourceAdapterShape,
} from "../source-adapter";
import { checkSuite } from "./check-suite";
import { deployment, deploymentStatus } from "./deployment";
import type { Mapper } from "./drafted";
import { comment, issue } from "./issue";
import { pullRequest, review } from "./pull-request";
import { push } from "./push";

const decodeOutputs = Schema.decodeUnknown(MappedEvents);

const MAPPERS = new Map<string, Mapper>([
  ["pull_request", pullRequest],
  ["pull_request_review", review],
  ["issues", issue],
  ["issue_comment", comment],
  ["push", push],
  ["check_suite", checkSuite],
  ["deployment", deployment],
  ["deployment_status", deploymentStatus],
]);

export const githubAdapter = (
  ownLogin: Option.Option<string>
): SourceAdapterShape => ({
  basis: "github",
  keptHeaders: ["x-github-delivery", "x-github-event"],
  scheme: github,
  map: ({ body, deliveryId, headers }) => {
    const name = headers["x-github-event"] ?? "";
    const mapper = MAPPERS.get(name);
    return mapper === undefined
      ? Effect.succeed([])
      : mapper({
          body,
          name,
          origin: {
            deliveryId: headers["x-github-delivery"] ?? deliveryId,
            ownLogin,
          },
        }).pipe(
          Effect.flatMap(decodeOutputs),
          Effect.mapError(
            () =>
              new MappingFailed({
                reason: `A ${name} delivery is not a valid GitHub event`,
              })
          )
        );
  },
});
