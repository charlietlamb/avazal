import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegateWith } from "../delegate";
import { slackPerson, teamsOf } from "../people/person";

export const PublicMeLive = HttpApiBuilder.group(PublicApi, "me", (handlers) =>
  handlers
    .handle("get", () =>
      Effect.map(CurrentMember, (member) => ({
        userId: member.userId,
        organizationId: member.organizationId,
        role: member.role,
        key: {
          id: member.agent?.agentId ?? "",
          name: member.agent?.name ?? "",
          scopes: member.agent?.scopes ?? [],
        },
        identity:
          member.agent?.identityId === undefined ||
          member.agent.identity === undefined
            ? null
            : { id: member.agent.identityId, ...member.agent.identity.persona },
      }))
    )
    .handle(
      "update",
      ({ payload: { account: workspaceId, status, dnd, presence, profile } }) =>
        delegateWith(
          (api) => {
            const path = { workspaceId };
            const steps = [
              status && (() => api.chatPeople.setStatus({ path, payload: status })),
              dnd !== undefined &&
                (() => api.chatPeople.setDnd({ path, payload: { until: dnd } })),
              presence &&
                (() =>
                  api.chatPeople.setPresence({
                    path,
                    payload: { state: presence },
                  })),
              profile &&
                (() => api.chatPeople.setProfile({ path, payload: profile })),
            ].filter((step) => typeof step === "function");
            return Effect.zipWith(
              Effect.forEach(steps, (step) => step()),
              teamsOf(api),
              (profiles, teams) => ({ profiles, teams })
            );
          },
          ({ profiles, teams }) => {
            const last = profiles.at(-1);
            return last === undefined
              ? undefined
              : slackPerson(teams, last.member, last.presence);
          }
        )
    )
);
