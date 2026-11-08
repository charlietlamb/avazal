import { Rejected } from "@avazal/chat/domain/errors";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { UsergroupCommand } from "@avazal/schema/chat/usergroups";
import { Effect, Schema } from "effect";
import { Usergroups } from "../../schemas/responses";
import type { SlackMethod } from "../../transport/tiers";
import type { Params } from "../../transport/wire";
import type { AdminDeps } from "./slack-admin";

const WrittenGroup = Schema.Struct({
  usergroup: Schema.Struct({ id: ExternalId }),
});
const sameMembers = (left: readonly string[], right: readonly string[]) => {
  const expected = new Set(left);
  const actual = new Set(right);
  return (
    expected.size === actual.size && [...expected].every((id) => actual.has(id))
  );
};

const requestOf = (
  command: UsergroupCommand
): { readonly method: SlackMethod; readonly params: Params } => {
  switch (command._tag) {
    case "Create":
      return {
        method: "usergroups.create",
        params: {
          name: command.name,
          handle: command.handle,
          description: command.description,
        },
      };
    case "Update":
      return {
        method: "usergroups.update",
        params: {
          usergroup: command.id,
          name: command.name,
          handle: command.handle,
          description: command.description,
        },
      };
    case "SetMembers":
      return {
        method: "usergroups.users.update",
        params: {
          usergroup: command.id,
          users: [...new Set(command.memberIds)].join(","),
        },
      };
    case "Enable":
      return { method: "usergroups.enable", params: { usergroup: command.id } };
    case "Disable":
      return {
        method: "usergroups.disable",
        params: { usergroup: command.id },
      };
    default: {
      const unreachable: never = command;
      return unreachable;
    }
  }
};

export const makeUsergroupWrites =
  ({ read, write }: Pick<AdminDeps, "read" | "write">) =>
  (command: UsergroupCommand) =>
    Effect.gen(function* () {
      if (command._tag === "SetMembers") {
        const { result } = yield* read(
          "usergroups.list",
          { include_users: true },
          Usergroups
        );
        const current = result.usergroups.find(
          (group) => group.id === command.id
        );
        if (
          !(current && sameMembers(current.users, command.expectedMemberIds))
        ) {
          return yield* new Rejected({
            reason: "This group's members changed. Refresh before saving.",
          });
        }
      }
      const request = requestOf(command);
      const { result } = yield* write(
        request.method,
        request.params,
        WrittenGroup
      );
      return { id: result.usergroup.id };
    }).pipe(
      Effect.withSpan("SlackUsergroups.write"),
      Effect.annotateLogs({ operation: command._tag })
    );
