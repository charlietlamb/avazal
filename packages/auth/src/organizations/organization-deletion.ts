import { Context } from "effect";

export interface OrganizationDeletionShape {
  readonly beforeDelete: (organizationId: string) => Promise<void>;
}

export class OrganizationDeletion extends Context.Tag(
  "@avazal/auth/OrganizationDeletion"
)<OrganizationDeletion, OrganizationDeletionShape>() {}
