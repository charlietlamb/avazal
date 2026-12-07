import { Effect, Option, Schema } from "effect";
import { github } from "../../intake/schemes/github";
import {
  MappedEvents,
  MappingFailed,
  received,
  type SourceAdapterShape,
} from "../source-adapter";
import { checkSuite } from "./check-suite";
import { deployment, deploymentStatus } from "./deployment";
import type { Draft, Mapper } from "./drafted";
import { comment, issue } from "./issue";
import { pullRequest, review } from "./pull-request";
import { isEmptyPush, push } from "./push";

const decodeOutputs = Schema.decodeUnknown(MappedEvents);
const decodeSender = Schema.decodeUnknownOption(
  Schema.Struct({ sender: Schema.Struct({ login: Schema.String }) })
);

export const GITHUB_MAPPERS: ReadonlyMap<string, Mapper> = new Map([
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
  mappable: false,
  scheme: github,
  map: (delivery) => {
    const name = delivery.headers["x-github-event"] ?? "";
    const own = Option.exists(
      decodeSender(delivery.body),
      ({ sender }) => Option.getOrUndefined(ownLogin) === sender.login
    );
    if (own || (name === "push" && isEmptyPush(delivery.body))) {
      return Effect.succeed([]);
    }
    return Option.match(Option.fromNullable(GITHUB_MAPPERS.get(name)), {
      onNone: () => Effect.succeed<readonly Draft[]>([]),
      onSome: (mapper) => mapper({ body: delivery.body }),
    }).pipe(
      Effect.map((drafts) =>
        drafts.length === 0
          ? [received("github", delivery, { event: name })]
          : drafts
      ),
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
