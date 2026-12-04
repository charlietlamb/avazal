import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { desktop } from "@/lib/desktop/desktop";
import {
  beginGithubConnection,
  githubConnectionQuery,
} from "@/tasks/api/github-connection";

export function GithubCard() {
  const search = useRouterState({
    select: (state) => state.location.searchStr,
  });
  const status = useQuery({
    ...githubConnectionQuery,
    enabled: desktop === null,
  });
  const connect = useMutation({
    mutationFn: beginGithubConnection,
    meta: INLINE_ERRORS,
  });
  if (desktop || !status.data?.configured) {
    return null;
  }
  const connected = status.data.installations > 0;
  const failed = connect.isError || new URLSearchParams(search).has("error");
  return (
    <SettingsFrame.Card title="GitHub">
      <List.Row>
        <List.Content>
          <List.Title>GitHub App</List.Title>
          <List.Description aria-live="polite" className="empty:hidden">
            {failed ? "Couldn’t connect GitHub" : null}
          </List.Description>
        </List.Content>
        <SettingsLane kind="action">
          <Button
            disabled={connect.isPending}
            onClick={() => connect.mutate()}
            size="mail"
            variant="line"
          >
            {connected ? "Add installation" : "Connect GitHub"}
          </Button>
        </SettingsLane>
      </List.Row>
    </SettingsFrame.Card>
  );
}
