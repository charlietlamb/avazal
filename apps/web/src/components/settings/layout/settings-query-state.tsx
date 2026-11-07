import { List } from "@avazal/ui/components/list/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ReactNode } from "react";
import { InlineError } from "@/components/errors/inline-error";
import type { SettingsQuery } from "@/settings/api/settings-query";

export function SettingsQueryState<Data>({
  children,
  noun,
  placeholder,
  query,
  rows = 2,
}: {
  readonly children: (data: Data) => ReactNode;
  readonly noun: string;
  readonly placeholder?: ReactNode;
  readonly query: SettingsQuery<Data>;
  readonly rows?: number;
}) {
  if (query.data !== undefined) {
    return children(query.data);
  }
  if (query.error) {
    return (
      <InlineError
        error={query.error}
        onRetry={() => query.refetch()}
        subject={noun}
      />
    );
  }
  return (
    <>
      <span className="sr-only" role="status">
        Loading {noun}
      </span>
      <SkeletonScope>
        {placeholder ?? (
          <List density="divided">
            {Array.from({ length: rows }, (_, index) => (
              <List.Row key={index}>
                <List.Content>
                  <List.Title>Loading setting</List.Title>
                  <List.Description>
                    Loading the details for this setting
                  </List.Description>
                </List.Content>
              </List.Row>
            ))}
          </List>
        )}
      </SkeletonScope>
    </>
  );
}
