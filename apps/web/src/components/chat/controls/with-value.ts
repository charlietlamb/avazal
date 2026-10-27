import type { AppAction } from "@/chat/app-content/app-content";

export const withValue = (action: AppAction | null, value: string) =>
  action === null ? null : { ...action, value };
