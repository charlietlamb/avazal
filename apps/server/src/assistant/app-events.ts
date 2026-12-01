import type { AmbientJob } from "@avazal/ambient/domain/jobs";
import { Membership } from "@avazal/auth/membership/membership";
import type {
  Announced,
  DirectMessaged,
} from "@avazal/chat/ports/ingest-announcements";
import { SlackActors } from "@avazal/chat/repositories/accounts/slack-actors";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";

interface Speaker {
  readonly member: Member;
  readonly workspaceId: ChatWorkspaceId;
}

export class AppEventsGate extends Context.Tag("@avazal/server/AppEventsGate")<
  AppEventsGate,
  {
    readonly jobsOf: (
      announced: readonly Announced[]
    ) => Effect.Effect<readonly AmbientJob[]>;
  }
>() {}

export const AppEventsGateLive = Layer.effect(
  AppEventsGate,
  Effect.gen(function* () {
    const actors = yield* SlackActors;
    const membership = yield* Membership;
    const features = yield* WorkspaceFeatures;

    const speakerOf = (
      { workspaceId }: Announced,
      team: ExternalId,
      user: ExternalId
    ) =>
      Effect.gen(function* () {
        const found = yield* actors.resolve(team, user);
        const [actor] = found;
        if (
          actor === undefined ||
          found.length > 1 ||
          actor.workspaceId !== workspaceId
        ) {
          return Option.none<Speaker>();
        }
        const member = yield* membership.lookup(
          UserId.make(actor.userId),
          OrganizationId.make(actor.organizationId)
        );
        if (Option.isNone(member)) {
          return Option.none<Speaker>();
        }
        const on = yield* features.enabled(
          member.value.organizationId,
          "assistant",
          member.value.userId
        );
        return on
          ? Option.some<Speaker>({ member: member.value, workspaceId })
          : Option.none<Speaker>();
      });

    const describeOf = (announced: Announced, event: DirectMessaged) =>
      Effect.map(
        speakerOf(announced, event.workspaceExternalId, event.userExternalId),
        Option.map(
          ({ member, workspaceId }): AmbientJob => ({
            _tag: "DescribeInDm",
            actor: member,
            workspaceId,
            userExternalId: event.userExternalId,
            channel: event.channel,
            ts: event.ts,
            step: { _tag: "Describe", text: event.text },
          })
        )
      );

    const jobOf = (
      announced: Announced
    ): Effect.Effect<Option.Option<AmbientJob>> => {
      const { event } = announced;
      switch (event._tag) {
        case "HomeOpened":
          return event.tab === "home"
            ? Effect.map(
                speakerOf(
                  announced,
                  event.workspaceExternalId,
                  event.userExternalId
                ),
                Option.map(
                  ({ member, workspaceId }): AmbientJob => ({
                    _tag: "RefreshHome",
                    userId: member.userId,
                    opened: workspaceId,
                  })
                )
              )
            : Effect.succeed(Option.none());
        case "DirectMessaged":
          return describeOf(announced, event);
        case "LinksShared": {
          const { _tag, workspaceExternalId, ...shared } = event;
          return Effect.succeed(
            Option.some<AmbientJob>({
              _tag: "UnfurlLinks",
              organizationId: OrganizationId.make(announced.organizationId),
              workspaceId: announced.workspaceId,
              shared,
            })
          );
        }
        default:
          return event satisfies never;
      }
    };

    return AppEventsGate.of({
      jobsOf: (announced) =>
        Effect.forEach(announced, jobOf).pipe(
          Effect.map(Arr.getSomes),
          Effect.withSpan("AppEventsGate.jobsOf")
        ),
    });
  })
);
