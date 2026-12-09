import { Effect, Option, Schema } from "effect";
import { github } from "../../intake/schemes/github";
import {
  MappedEvents,
  MappingFailed,
  received,
  type SourceAdapterShape,
  type StoredDelivery,
} from "../source-adapter";
import { checkRun, checkSuite } from "./checks";
import { type ContainedPulls, noContainedPulls } from "./contained-pulls";
import { deployment, deploymentStatus } from "./deployment";
import type { Mapper } from "./drafted";
import { comment, issue } from "./issue";
import { pullRequest, review } from "./pull-request";
import { isEmptyPush, push } from "./push";

const decodeOutputs = Schema.decodeUnknown(MappedEvents);
const decodeSender = Schema.decodeUnknownOption(
  Schema.Struct({ sender: Schema.Struct({ login: Schema.String }) })
);
const decodeAction = Schema.decodeUnknownOption(
  Schema.Struct({ action: Schema.String })
);

const unmapped = (delivery: StoredDelivery, event: string) => {
  const action = Option.getOrUndefined(decodeAction(delivery.body))?.action;
  return Effect.as(
    Effect.logWarning("GitHub delivery mapped to no event").pipe(
      Effect.annotateLogs({ event, action })
    ),
    [received("github", delivery, { event, action })]
  );
};

export const GITHUB_MAPPERS: ReadonlyMap<string, Mapper> = new Map([
  ["pull_request", pullRequest],
  ["pull_request_review", review],
  ["issues", issue],
  ["issue_comment", comment],
  ["push", push],
  ["check_suite", checkSuite],
  ["check_run", checkRun],
  ["deployment", deployment],
  ["deployment_status", deploymentStatus],
]);

export const githubAdapter = (
  ownLogin: Option.Option<string>,
  containedPulls: ContainedPulls = noContainedPulls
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
      onNone: (): Effect.Effect<readonly unknown[]> => unmapped(delivery, name),
      onSome: (mapper) => mapper({ body: delivery.body, containedPulls }),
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
