import type { TaskSource } from "@avazal/schema/tasks/tasks";
import type {
  AccessibleObject,
  SharedViewer,
} from "@/components/shared/shared-api";

export const isMember = (viewer: SharedViewer) => viewer._tag === "Member";

export const canEdit = (viewer: SharedViewer) => viewer._tag !== "Link";

export const partnerOf = (object: AccessibleObject) =>
  object.viewer._tag === "Guest"
    ? object.viewer.teamName
    : object.partnerTeamName;

export const readOnlySource = (source: TaskSource): TaskSource => ({
  ...source,
  capabilities: { ...source.capabilities, create: false },
  fields: source.fields.map((field) => ({ ...field, editable: false })),
});
