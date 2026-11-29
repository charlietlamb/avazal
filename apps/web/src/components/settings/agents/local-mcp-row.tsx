import { List } from "@avazal/ui/components/list/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

export function LocalMcpRow({
  actions,
  children,
  failed = false,
  loading = false,
  mark,
  note,
  render,
  title,
}: {
  readonly actions: ReactNode;
  readonly children?: ReactNode;
  readonly failed?: boolean;
  readonly loading?: boolean;
  readonly mark: ReactNode;
  readonly note: string;
  readonly render?: ComponentProps<typeof List.Row>["render"];
  readonly title: string;
}) {
  return (
    <List.Row data-local-mcp={title} render={render}>
      <SkeletonScope loading={loading}>
        {mark}
        <List.Content>
          <List.Title>{title}</List.Title>
          <List.Description
            className={cn(failed && "text-destructive")}
            role={failed ? "alert" : undefined}
          >
            {failed ? `Couldn’t update ${title}. Try again.` : note}
          </List.Description>
        </List.Content>
        <SettingsLane kind="action">{actions}</SettingsLane>
      </SkeletonScope>
      {children}
    </List.Row>
  );
}
