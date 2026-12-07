import type { useWorkspaces } from "@/components/shell/account/use-workspaces";

export type Organization = ReturnType<
  typeof useWorkspaces
>["organizations"][number];

export interface OAuthUser {
  readonly email: string;
  readonly image?: string | null | undefined;
  readonly name: string;
}
