import { RunTodoContext } from "@avazal/agents/ports/run-todo-context";
import { AgentClaims } from "@avazal/chat/repositories/tasks/agent-claims";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { MAX_PROMPT } from "@avazal/schema/agents/runs/run";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { Effect, Layer, Option, Schema } from "effect";

const decodeConversationId = Schema.decodeUnknownOption(ConversationId);

const PREFACE =
  "You were informed of these Todos for this session. Being informed did not start work. " +
  "Open each Todo in Avazal with your own access to see its current details and linked context; " +
  "don't redo completed work or change the human assignee or Todo status.";

export const TodoRunContextLive = Layer.effect(
  RunTodoContext,
  Effect.gen(function* () {
    const surfaces = yield* ChatSurfaces;
    const { handoffs } = yield* AgentClaims;
    return RunTodoContext.of({
      settle: handoffs.settle,
      prepare: Effect.fn("TodoRunContext.prepare")(
        function* (
          member,
          runId,
          connectionId,
          targetId,
          captainId,
          prompt,
          startingTodo
        ) {
          const queued = yield* handoffs.queued(
            member,
            connectionId,
            targetId,
            captainId
          );
          const prefix = `${prompt}\n\n${PREFACE}\n`;
          let length = prefix.length;
          const eligible: { id: string; text: string }[] = [];
          for (const row of queued) {
            const todo = `tsk_${row.fileId}.${row.itemId}` as const;
            if (todo === startingTodo) {
              continue;
            }
            const conversation = decodeConversationId(row.conversationId);
            if (Option.isNone(conversation)) {
              continue;
            }
            const fileId = ExternalId.make(row.fileId);
            const source = yield* surfaces
              .tasks(member, conversation.value, fileId, {
                recent: false,
              })
              .pipe(Effect.orElseSucceed(() => null));
            if (
              source?.sourceWorkspaceId !== row.workspaceId ||
              !source.tasks.some(
                (item) => item.id === row.itemId && item.archived !== true
              )
            ) {
              continue;
            }
            const text = `- ${objectUrl(todo)}`;
            if (length + text.length + 1 > MAX_PROMPT) {
              break;
            }
            length += text.length + 1;
            eligible.push({ id: row.id, text });
          }
          const held = new Set(
            (yield* handoffs.reserve(
              member.organizationId,
              eligible.map(({ id }) => id),
              runId
            )).map(({ id }) => id)
          );
          return held.size === 0
            ? prompt
            : prefix +
                eligible
                  .filter(({ id }) => held.has(id))
                  .map(({ text }) => text)
                  .join("\n");
        }
      ),
    });
  })
);
