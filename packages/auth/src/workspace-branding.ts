import { Effect, Option } from "effect";
import { brandableDomain, brandColumns } from "./brand-profile";
import type { OrganizationBrandShape } from "./organization-brand";

export interface NewWorkspaceRow {
  readonly id: string;
  readonly name: string;
}

export type SaveWorkspace = (
  id: string,
  update: Record<string, unknown>
) => Promise<unknown>;

export const makeBrandWorkspace =
  (organizationBrand: OrganizationBrandShape, save: SaveWorkspace) =>
  (workspace: NewWorkspaceRow, creatorEmail: string) => {
    const domain = brandableDomain({
      email: creatorEmail,
      name: workspace.name,
    });
    return (
      domain ? organizationBrand.lookup(domain) : Effect.succeedNone
    ).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.void,
          onSome: (brand) =>
            Effect.tryPromise(() =>
              save(workspace.id, {
                ...brandColumns(brand),
                name: brand.title ?? workspace.name,
              })
            ),
        })
      ),
      Effect.catchAll((error) =>
        Effect.logWarning("workspace brand not saved").pipe(
          Effect.annotateLogs({ reason: String(error) })
        )
      ),
      Effect.annotateLogs({ organizationId: workspace.id })
    );
  };
