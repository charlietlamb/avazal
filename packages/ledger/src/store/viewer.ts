import { Context } from "effect";
import type { OrganizationId, PersonId } from "../schema/ids";
import type { Role } from "../schema/settings";

export class Viewer extends Context.Tag("@avazal/ledger/Viewer")<
  Viewer,
  {
    readonly orgId: OrganizationId;
    readonly principal: string;
    readonly session?: boolean;
    readonly person?: PersonId;
    readonly role?: Role;
  }
>() {}

export type ViewerShape = Context.Tag.Service<typeof Viewer>;
