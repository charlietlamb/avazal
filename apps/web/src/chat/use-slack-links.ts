import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop";
import { refOf, refQuery } from "@/objects/ref-queries";
import { conversationSearchOf } from "@/objects/use-open-object-link";

const conversationSearch = async (
  client: ReturnType<typeof useQueryClient>,
  url: string
) => {
  const ref = refOf(url);
  const summary =
    ref === null ? null : await client.fetchQuery(refQuery(url, ref));
  return summary?._tag === "Conversation"
    ? conversationSearchOf(summary)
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
