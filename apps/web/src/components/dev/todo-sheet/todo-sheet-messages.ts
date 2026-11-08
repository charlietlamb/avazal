import { ExternalId } from "@avazal/schema/chat/ids";
import type { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { taskComment } from "@/components/dev/chat/fixtures/chat-task-comments-fixture";
import {
  TODO_SHEET_CONVERSATION,
  TODO_SHEET_MEMBERS,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";

const ROW_SIX_MESSAGE = ExternalId.make("1793700000.000060");

/* The message row 6 links to, so board 40's hover card has something to show. */
export const primeMessagePreview = (queryClient: QueryClient) =>
  queryClient.setQueryData(
    chatKeys.replies(
      FIXTURE_WORKSPACE_ID,
      TODO_SHEET_CONVERSATION,
      ROW_SIX_MESSAGE
    ),
    {
      root: taskComment(
        TODO_SHEET_CONVERSATION,
        ROW_SIX_MESSAGE,
        "U0TANVIR5",
        new Date(2026, 10, 3, 9, 30),
        {
          blocks: [
            {
              _tag: "Section",
              inlines: [
                {
                  _tag: "Text",
                  text: "Their next reset date looks a month out",
                },
              ],
            },
          ],
        }
      ),
      replies: [],
      members: TODO_SHEET_MEMBERS,
    }
  );
