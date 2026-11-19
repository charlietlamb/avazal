import {
  GithubConnectStart,
  GithubConnectStatus,
} from "@avazal/schema/tasks/work";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { linkGithubAccount } from "@/lib/auth/auth-linking";
import { desktop } from "@/lib/desktop/desktop";
import { requestJson } from "@/lib/network/api";

const GITHUB_PATH = "/v1/work/connections/github";

const begin = async () => {
  const { next, linkAccount } = await requestJson(
    GithubConnectStart,
    GITHUB_PATH,
    { method: "POST" }
  );
  if (linkAccount) {
    await linkGithubAccount(next);
  } else {
    window.location.assign(next);
  }
};

export function GithubCard() {
  const search = useRouterState({
    select: (state) => state.location.searchStr,
  });
  const status = useQuery({
    queryKey: ["settings", "github-installations"],
    queryFn: ({ signal }) =>
      requestJson(GithubConnectStatus, GITHUB_PATH, { signal }),
    meta: INLINE_ERRORS,
    enabled: desktop === null,
  });
  const connect = useMutation({ mutationFn: begin, meta: INLINE_ERRORS });
  if (desktop || !status.data?.configured) {
    return null;
  }
  const connected = status.data.installations > 0;
  const failed = connect.isError || new URLSearchParams(search).has("error");
  const description = connected
    ? "Installed for this workspace."
    : "Connect GitHub repositories to this workspace.";
  return (
    <SettingsCard title="GitHub">
      <List.Row>
        <List.Content>
          <List.Title>GitHub App</List.Title>
          <List.Description aria-live="polite">
            {failed ? "Couldn’t connect GitHub. Try again." : description}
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
    </SettingsCard>
  );
}
