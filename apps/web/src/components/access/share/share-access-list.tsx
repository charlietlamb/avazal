import type { GrantAudience } from "@avazal/schema/access/api";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useShare } from "@/access/share-context";
import { levelCopy } from "@/access/share-levels";
import { audienceDetail, displayName } from "@/access/share-recipients";
import { ShareAccessRow } from "@/components/access/share/share-access-row";
import { ShareLevelMenu } from "@/components/access/share/share-level-menu";

const STATIC_LEVEL =
  "flex w-32 shrink-0 justify-end pr-6.5 text-ink-faint text-label leading-4.5";

const ORGANIZATION = { _tag: "Organization" } as const;

export function ShareAccessList() {
  const { actions, meta, state } = useShare();
  const list = state.grants.data;
  if (state.grants.isError) {
    return (
      <DialogFrame.Failure
        reason="Close this and open it again to retry."
        title="Couldn't load who has access"
      />
    );
  }
  if (list === undefined) {
    return (
      <div aria-busy className="flex flex-col gap-1">
        <p className="pb-1 font-medium text-ink-faint text-xs">
          Who has access
        </p>
        <div className="h-9 animate-pulse rounded-item bg-alpha-4" />
      </div>
    );
  }
  const { access } = list;
  const { canShare } = access;
  const organization = state.directory.organization;
  const me = state.directory.people.find(
    (person) => person.userId === state.directory.me
  );
  const isMe = (to: GrantAudience) =>
    to._tag === "Person" && to.userId === state.directory.me;
  const sharedWithOrganization = list.grants.some(
    (grant) => grant.to._tag === "Organization"
  );
  return (
    <section aria-label="Who has access" className="flex flex-col gap-1">
      <p className="pb-1 font-medium text-ink-faint text-xs">Who has access</p>
      <ul className="flex flex-col">
        {me === undefined ? null : (
          <ShareAccessRow
            detail={me.email}
            image={me.image}
            name={me.name}
            note="(you)"
            to={{ _tag: "Person", userId: me.userId }}
          >
            <span className={STATIC_LEVEL}>
              {levelCopy(meta.shareRef, access.level).label}
            </span>
          </ShareAccessRow>
        )}
        {list.grants
          .filter((grant) => !isMe(grant.to))
          .map((grant) => {
            const name = displayName(grant.to, grant.to.name);
            const detail = audienceDetail(grant.to);
            return (
              <ShareAccessRow
                detail={
                  grant.sharedBy === null
                    ? detail
                    : `${detail} · shared by ${grant.sharedBy.name}`
                }
                image={grant.to._tag === "Person" ? grant.to.image : null}
                key={grant.id}
                name={grant.to.name}
                to={grant.to}
              >
                {canShare ? (
                  <ShareLevelMenu
                    label={`Access for ${name}`}
                    onChange={(level) =>
                      actions.change({ kind: "level", to: grant.to, level })
                    }
                    onRemove={() =>
                      actions.change({ kind: "remove", grantId: grant.id })
                    }
                    value={grant.level}
                    variant="row"
                  />
                ) : (
                  <span className={STATIC_LEVEL}>
                    {levelCopy(meta.shareRef, grant.level).label}
                  </span>
                )}
              </ShareAccessRow>
            );
          })}
        {canShare && !sharedWithOrganization && organization.name !== "" ? (
          <ShareAccessRow
            detail={audienceDetail({
              _tag: "Organization",
              name: organization.name,
              memberCount: organization.size,
            })}
            name={organization.name}
            to={ORGANIZATION}
          >
            <ShareLevelMenu
              label={`Access for everyone at ${organization.name}`}
              onChange={(level) =>
                actions.change({ kind: "level", to: ORGANIZATION, level })
              }
              value={null}
              variant="row"
            />
          </ShareAccessRow>
        ) : null}
      </ul>
    </section>
  );
}
