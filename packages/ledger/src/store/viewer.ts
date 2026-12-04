import { Context } from "effect";
import type { OrganizationId } from "../schema/ids";

export class Viewer extends Context.Tag("@avazal/ledger/Viewer")<
  Viewer,
  {
    readonly orgId: OrganizationId;
    readonly principal: string;
  }
>() {}

export type ViewerShape = Context.Tag.Service<typeof Viewer>;
