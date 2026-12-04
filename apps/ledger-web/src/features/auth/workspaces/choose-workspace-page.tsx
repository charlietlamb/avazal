import { Link } from "@tanstack/react-router";
import { Button } from "@/components/controls/button";
import { boldPlusGlyph } from "@/components/icon/glyphs/auth-glyphs";
import { Icon } from "@/components/icon/icon";
import { authButtonClass } from "@/features/auth/auth-button-class";
import { AuthScreen } from "@/features/auth/layout/auth-screen";
import { useWorkspaceChoices } from "@/features/auth/workspaces/use-workspace-choices";
import { WorkspaceRow } from "@/features/auth/workspaces/workspace-row";

export function ChooseWorkspacePage() {
  const choices = useWorkspaceChoices();

  return (
    <AuthScreen footer={<AuthScreen.SignedIn />}>
      <AuthScreen.Mark />
      <AuthScreen.Heading title="Choose a workspace" />
      <AuthScreen.Actions>
        <ul className="flex flex-col rounded-lg shadow-[inset_0_0_0_0.5px_var(--color-border)]">
          {choices.joinable.map((organization) => (
            <WorkspaceRow
              key={organization.id}
              logo={organization.logo}
              name={organization.name}
            >
              <Button
                disabled={choices.pending}
                onClick={() => choices.join(organization.id)}
                variant="outline"
              >
                Join
              </Button>
            </WorkspaceRow>
          ))}
          {choices.invitations.map((invitation) => (
            <WorkspaceRow
              key={invitation.id}
              logo={invitation.organizationLogo}
              name={invitation.organizationName}
            >
              <Button
                disabled={choices.pending}
                onClick={() => choices.accept(invitation.id)}
                variant="outline"
              >
                Accept invite
              </Button>
            </WorkspaceRow>
          ))}
        </ul>
        <Link
          className={authButtonClass("ghost", "text-ink-secondary")}
          to="/workspaces/new"
        >
          <Icon className="text-icon" glyph={boldPlusGlyph} size={14} />
          Create a workspace
        </Link>
      </AuthScreen.Actions>
    </AuthScreen>
  );
}
