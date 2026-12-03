import { RunTodoContext } from "@avazal/agents/ports/run-todo-context";
import { AgentClaims } from "@avazal/chat/repositories/tasks/agent-claims";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { MAX_PROMPT } from "@avazal/schema/agents/runs/run";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Layer, Option, Schema } from "effect";
import { todoInformLine, todoInformPreface } from "./todo-handoff-prompt";

const decodeConversationId = Schema.decodeUnknownOption(ConversationId);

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
          const prefix = `${prompt}\n\n${todoInformPreface}\n`;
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
            const text = todoInformLine(
              {
                conversationId: conversation.value,
                fileId,
                itemId: ExternalId.make(row.itemId),
              },
              row.instructions
            );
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
