import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { validateChatSearch } from "@/chat/chat-view";
import { desktop } from "@/lib/desktop";
import { refOf, refQuery } from "@/objects/ref-queries";

const conversationSearch = async (
  client: ReturnType<typeof useQueryClient>,
  url: string
) => {
  const ref = refOf(url);
  const summary =
    ref === null ? null : await client.fetchQuery(refQuery(url, ref));
  return summary?._tag === "Conversation"
    ? validateChatSearch({
        workspace: summary.workspaceId,
        conversation: summary.id,
        message: summary.message,
        thread: summary.thread,
      })
    : null;
};

export function useSlackLinks() {
  const client = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    const bridge = desktop;
    if (bridge === null) {
      return;
    }
    let latest = 0;
    const stop = bridge.on("slackLink", (url) => {
      const request = ++latest;
      conversationSearch(client, url)
        .catch(() => null)
        .then(async (search) => {
          if (request !== latest) {
            return;
          }
          if (search) {
            await navigate({ to: "/chat", search });
          } else {
            await bridge.invoke("openSlack", url);
          }
        })
        .catch(() => undefined);
    });
    return () => {
      latest++;
      stop();
    };
  }, [client, navigate]);
}
