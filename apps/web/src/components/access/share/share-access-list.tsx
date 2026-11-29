import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useShare } from "@/access/share-context";
import { levelCopy } from "@/access/share-levels";
import { displayName } from "@/access/share-recipients";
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
  const { canShare } = list.viewer;
  const organization = state.directory.organization;
  const sharedWithOrganization = list.grants.some(
    (grant) => grant.to._tag === "Organization"
  );
  return (
    <section aria-label="Who has access" className="flex flex-col gap-1">
      <p className="pb-1 font-medium text-ink-faint text-xs">Who has access</p>
      <ul className="flex flex-col">
        <ShareAccessRow
          detail={list.owner.email}
          name={list.owner.name}
          note={list.owner.userId === list.viewer.userId ? "(you)" : undefined}
          to={{ _tag: "Person", userId: list.owner.userId }}
        >
          <span className={STATIC_LEVEL}>Owner</span>
        </ShareAccessRow>
        {list.grants.map((grant) => {
          const name = displayName(grant.to, grant.name);
          return (
            <ShareAccessRow
              detail={
                grant.sharedBy === undefined
                  ? grant.detail
                  : `${grant.detail} · shared by ${grant.sharedBy}`
              }
              key={grant.id}
              name={grant.name}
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
            detail={`All ${organization.size} members of your workspace`}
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
