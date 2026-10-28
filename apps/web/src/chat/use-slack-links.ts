import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { resolveSlackLink } from "@/chat/resolve-slack-link";
import { desktop } from "@/lib/desktop";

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
      resolveSlackLink(client, url)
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
