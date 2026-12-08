import {
  type PromptRefTarget as SharedTarget,
  refsOf as sharedRefsOf,
} from "@avazal/triggers/schema/prompt";

export type PromptRefTarget = SharedTarget;
export const refsOf = sharedRefsOf;
