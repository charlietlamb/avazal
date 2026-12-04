import type { ObjectSchema } from "./object-schema";
import type { Risk } from "./risk";

export interface ApiOperation<Scope> {
  readonly askFirst: boolean;
  readonly askFirstWhen: string | null;
  readonly description: string;
  readonly inAppWhen: string | null;
  readonly inputSchema: ObjectSchema;
  readonly name: string;
  readonly outputSchema: ObjectSchema | undefined;
  readonly paginated: boolean;
  readonly path: string;
  readonly personOnly: boolean;
  readonly resource: string | null;
  readonly risk: Risk;
  readonly scope: Scope;
  readonly title: string;
}
