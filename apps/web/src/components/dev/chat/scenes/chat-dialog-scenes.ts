const DIALOG_SCENES = [
  "slack-connect",
  "new-message",
  "create-channel",
  "rename",
  "topic",
  "description",
  "add-people",
  "leave",
  "archive",
  "disconnect",
  "status",
  "edit-profile",
  "delete",
  "forward",
  "snippet",
] as const;
export type DialogScene = (typeof DIALOG_SCENES)[number];
export type DialogState = "idle" | "pending" | "failed";
export const isDialogScene = (value: unknown): value is DialogScene =>
  DIALOG_SCENES.some((scene) => scene === value);
