import type { TaskSource } from "@avazal/schema/tasks/tasks";
import {
  type AccessibleObject,
  isSharedCard,
  type SharedResolution,
  type SharedViewer,
} from "@/components/shared/shared-api";

export const isMember = (viewer: SharedViewer) => viewer._tag === "Member";

export const canEdit = (viewer: SharedViewer) => viewer._tag !== "Link";

export const partnerOf = (object: AccessibleObject) => {
  if (object.viewer._tag === "Guest") {
    return object.viewer.teamName;
  }
  return object._tag === "Run" ? undefined : object.partnerTeamName;
};

export const readOnlySource = (source: TaskSource): TaskSource => ({
  ...source,
  capabilities: { ...source.capabilities, create: false },
  fields: source.fields.map((field) => ({ ...field, editable: false })),
});

export const opensInPlace = (shared: SharedResolution) =>
  isSharedCard(shared) ? shared.state !== "gone" : !isMember(shared.viewer);

export const linkAction = (object: AccessibleObject) =>
  object._tag === "Run" ? "follow up" : "edit";
