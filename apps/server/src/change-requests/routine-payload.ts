import type { ChangeRequestId } from "@avazal/schema/change-requests";

export interface Requester {
  readonly email: string;
  readonly name: string;
}

export interface ChangeRequestPayload {
  readonly id: ChangeRequestId;
  readonly prompt: string;
  readonly requester: Requester;
}

const branchOf = (id: ChangeRequestId) => `claude/cr-${id}`;

const requesterLabel = ({ name, email }: Requester) =>
  name.trim() === "" ? email : `${name.trim()} <${email}>`;

export const routinePayload = ({
  id,
  requester,
  prompt,
}: ChangeRequestPayload) =>
  [
    `Change request: ${id}`,
    `Branch: ${branchOf(id)}`,
    `Requested by: ${requesterLabel(requester)}`,
    "",
    "Request:",
    prompt,
  ].join("\n");
