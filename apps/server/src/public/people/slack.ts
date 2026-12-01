import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import { expectTarget, unsupported } from "../target";
import { delegate } from "../delegate";
import { paginateFrom } from "../page";
import { slackPerson, teamsOf, userGroup } from "./person";
import type { PeopleSource } from "./source";

const MOST_MEMBERS = 1000;

const WHERE = "Pass account or conversation to list Slack people.";

export const slackPeople: PeopleSource = {
  list: (payload) => {
    const { account, conversation, groups, query } = payload;
    if (groups === true && account !== undefined) {
      return paginateFrom(
        "people.list",
        payload,
        (api) =>
          api.chatPeople.usergroups({ path: { workspaceId: account } }),
        ({ usergroups }) => [
          usergroups.map((group) => userGroup(account, group)),
          {},
        ]
      );
    }
    if (conversation !== undefined) {
      return paginateFrom(
        "people.list",
        payload,
        (api) => {
          const members = api.chatChannels.members({
            path: { conversationId: conversation },
          });
          return Effect.zipWith(members, teamsOf(api), (found, teams) => ({
            people: found.members.map((member) => slackPerson(teams, member)),
          }));
        },
        ({ people }) => [people, {}]
      );
    }
    if (account === undefined) {
      return unsupported(WHERE);
    }
    return paginateFrom(
      "people.list",
      payload,
      (api) =>
        Effect.zipWith(
          api.chatPeople.members({
            path: { workspaceId: account },
            urlParams: { query, limit: MOST_MEMBERS },
          }),
          teamsOf(api),
          (members, teams) => ({
            people: members.map((member) => slackPerson(teams, member)),
          })
        ),
      ({ people }) => [people, {}]
    );
  },
  get: (id) =>
    Effect.flatMap(
      expectTarget(id, ["SlackMember"], "a Slack member id chws_…@<member id>"),
      ({ workspaceId, memberId }) =>
        delegate((api) =>
          Effect.zipWith(
            api.chatPeople.member({
              path: { workspaceId: workspaceId as ChatWorkspaceId, memberId },
            }),
            teamsOf(api),
            ({ member, presence }, teams) =>
              slackPerson(teams, member, presence)
          )
        )
    ),
};
