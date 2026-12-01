import type { TrackingLink } from "@avazal/ambient/services/assistant/tracking";
import type { TrackingLinkTarget } from "@avazal/schema/assistant/tracking";
import { CurrentMember } from "@avazal/schema/principal";
import type { AskUpdateInput } from "@avazal/schema/public/asks";
import { HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { claimAsk, linkAsk } from "../../assistant/claim-ask";
import { delegateWith } from "../delegate";
import { askItem, askRefOf, trackingOf } from "./ask-ids";

const linkOf = (link: TrackingLinkTarget): TrackingLink =>
  link._tag === "Issue"
    ? { linearIssueId: link.objectRef.identifier }
    : { pullRequestUrl: link.url };

export const updateAsk = ({
  id,
  mark,
  until,
  claimed,
  signal,
  link,
}: AskUpdateInput) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    const ref = yield* askRefOf(id);
    const item = askItem(ref.conversationId, ref.messageId);
    if (mark !== undefined) {
      const marked = yield* delegateWith(
        (api) =>
          api.assistant.markOwed({
            path: ref,
            payload: { mark, ...(until === undefined ? {} : { until }) },
          }),
        () => item
      );
      if (HttpServerResponse.isServerResponse(marked)) {
        return marked;
      }
    }
    const claimedView = claimed
      ? trackingOf(yield* claimAsk(member, ref, { signal }))
      : undefined;
    const linkedView =
      link === undefined
        ? undefined
        : trackingOf(yield* linkAsk(member, ref, linkOf(link)));
    return linkedView ?? claimedView ?? item;
  });
