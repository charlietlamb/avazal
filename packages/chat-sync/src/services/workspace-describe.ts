import type { ChatAccountsShape } from "@avazal/chat/chat-accounts";
import type { ChatAccountId } from "@avazal/schema/chat-ids";
import { Effect, Option } from "effect";
import type { ProviderAccessShape } from "./provider-access";
import type { SyncWorkspace } from "./sync-store";

export const describeWorkspace = (
  access: ProviderAccessShape,
  accounts: ChatAccountsShape,
  workspace: SyncWorkspace,
  accountId: ChatAccountId
) =>
  access
    .asAccount(workspace, accountId, (_session, provider, token) =>
      provider.describeWorkspace(token)
    )
    .pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.void,
          onSome: (description) =>
            Effect.zipRight(
              accounts.upsertWorkspace({
                organizationId: workspace.organizationId,
                provider: workspace.provider,
                externalId: description.externalId,
                name: description.name,
                domain: description.domain,
                iconUrl: description.iconUrl,
                ownAppId: description.ownAppId,
                plan: null,
                status: "live",
              }),
              access.apply(workspace.id, [
                {
                  _tag: "OrgUpserted",
                  org: {
                    externalId: description.externalId,
                    name: description.name,
                    domain: description.domain,
                    iconUrl: description.iconUrl,
                    isHome: true,
                  },
                },
              ])
            ),
        })
      ),
      Effect.asVoid
    );
