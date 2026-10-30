# Slack Connect

Source: Charlie 2, Avazal run, Paper board `2MQZ-0` (2026-10-29).

Workspace menu opens a compact existing ChatDialog with shared field, button and muted text tokens. Separate installation consent explains workspace permissions and admin/plan eligibility. Never install silently.

Show paginated pending invitations, exact organization/channel, and actual provider state. Accept is separate from approval: acceptance names the destination channel and privacy; approval targets one accepting organization. Only expose pending reviews not already reviewed by this workspace. Unknown states remain read-only.

Fields use the existing FIELD shell and FIELD_INPUT text tokens, 36px height and 12px horizontal padding, matching board `2MQZ-0`.

Invite form uses email, existing channel, and checked “Allow posting only” (`external_limited=true`). Review shows exact recipient, channel and permission before explicit send. Explain history sharing. Never start a trial.

Writes retain operation receipts, disable blind replay after uncertainty, and offer Check status. Provider acknowledgments say invitation sent/accepted/approved/declined, never connected. Refresh from Slack after acknowledged writes. Empty/error/loading/admin/reconnect states are explicit.

| Data | API |
| --- | --- |
| Separate installation | Better Auth link `slack-connect` |
| Pending invitations and verified scope | GET `/v1/chat/workspaces/:workspaceId/connect-invites?cursor=` |
| Invite, accept, approve, decline | POST same route, typed command + operation ID |
| Uncertain result | Existing operation receipt endpoint |

Admin/owner only; delegated roles and enterprise-wide installations remain unsupported. Real OAuth consent and controlled multi-workspace validation are release gates.
