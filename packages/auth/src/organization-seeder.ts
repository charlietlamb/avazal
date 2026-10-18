import { Context } from "effect";

export interface OrganizationSeederShape {
  readonly seed: (orgId: string) => Promise<void>;
}

export class OrganizationSeeder extends Context.Tag(
  "@avazal/auth/OrganizationSeeder"
)<OrganizationSeeder, OrganizationSeederShape>() {}
