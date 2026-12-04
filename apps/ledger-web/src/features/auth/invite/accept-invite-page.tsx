import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { envelopeGlyph } from "@/components/icon/glyphs/auth-glyphs";
import { Icon } from "@/components/icon/icon";
import { WorkspaceIcon } from "@/components/workspace-icon/workspace-icon";
import { AuthButton } from "@/features/auth/auth-button";
import { GoogleButton } from "@/features/auth/google-button";
import { AuthScreen } from "@/features/auth/layout/auth-screen";
import { useSendMagicLink } from "@/features/auth/use-send-magic-link";
import { invitationOptions } from "@/queries/auth-queries";

const routeApi = getRouteApi("/invite/$invitationId");

export function AcceptInvitePage() {
  const { invitationId } = routeApi.useParams();
  const { data: invitation } = useSuspenseQuery(
    invitationOptions(invitationId)
  );
  const send = useSendMagicLink("/workspaces");

  return (
    <AuthScreen>
      <WorkspaceIcon logo={invitation.organizationLogo} size={40} />
      <AuthScreen.Heading title={`Join ${invitation.organizationName}`}>
        {`${invitation.inviterName} invited ${invitation.email}`}
      </AuthScreen.Heading>
      <AuthScreen.Actions>
        <AuthButton onClick={() => send(invitation.email)} variant="primary">
          <Icon glyph={envelopeGlyph} />
          Email me a link to join
        </AuthButton>
        <AuthScreen.Divider />
        <GoogleButton variant="outline" />
      </AuthScreen.Actions>
    </AuthScreen>
  );
}
