import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { InlineError } from "@/components/errors/inline-error";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { useDeviceFolders } from "@/settings/agents/use-device-folders";

export function SharedFolders() {
  const { query, change } = useDeviceFolders();
  return (
    <>
      <List.Row>
        <List.Content>
          <List.Title>Shared folders</List.Title>
          <List.Description>
            Agents run in separate git worktrees. Only folders you add are
            shared.
          </List.Description>
        </List.Content>
        <SettingsLane kind="action">
          <Button
            disabled={query.isPending || change.isPending || query.isError}
            onClick={() => change.mutate({ _tag: "Add" })}
            size="mail"
            variant="line"
          >
            Add folder
          </Button>
        </SettingsLane>
      </List.Row>
      <SkeletonScope loading={query.isPending}>
        {(query.isPending
          ? [{ id: "loading", label: "Shared project" }]
          : (query.data ?? [])
        ).map((folder) => (
          <List.Row key={folder.id}>
            <List.Content>
              <List.Title>{folder.label}</List.Title>
            </List.Content>
            <SettingsLane kind="action">
              <Button
                disabled={query.isPending || change.isPending}
                onClick={() => change.mutate({ _tag: "Remove", id: folder.id })}
                size="mail"
                variant="quiet"
              >
                Remove
              </Button>
            </SettingsLane>
          </List.Row>
        ))}
      </SkeletonScope>
      {query.data?.length === 0 ? (
        <List.Row>
          <List.Content>
            <List.Description>
              No folders shared. Add a git folder to accept local runs.
            </List.Description>
          </List.Content>
        </List.Row>
      ) : null}
      {query.isError || change.isError ? (
        <List.Row>
          <InlineError
            error={change.error ?? query.error}
            onRetry={() => {
              change.reset();
              query.refetch().catch(() => undefined);
            }}
            subject="shared folders"
          />
        </List.Row>
      ) : null}
    </>
  );
}
