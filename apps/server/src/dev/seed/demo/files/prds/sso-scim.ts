import { external } from "@avazal/fixtures/story";
import { prdFile } from "../prd";
import { staffName } from "../shared";

const base = prdFile({
  slug: "sso-scim",
  request: "nvidiaSso",
  alsoRequestedBy: ["ana"],
  problem: `${external.keiko.name} runs compliance for 40 NVIDIA teams that each hold a Brindle workspace. Today every seat is created by hand: a team lead files a ticket, someone in finance operations invites the user, and offboarding depends on a quarterly sweep. Security review flagged this as a blocker for the enterprise commitment. Without SSO and automated deprovisioning, NVIDIA cannot move the remaining 31 teams off the pilot, and the same gap appears in every enterprise security questionnaire we receive.`,
  goals: [
    "Sign in with the customer's identity provider (Okta first, then Entra ID and Google Workspace) using SAML 2.0 and OIDC.",
    "Provision, update and deprovision users and groups automatically over SCIM 2.0.",
    "Map identity provider groups to Brindle roles so billing admins, viewers and finance approvers need no manual assignment.",
    "Remove a departed user's access within five minutes of the identity provider change.",
  ],
  nonGoals: [
    "Multi-tenant federation across several identity providers for a single workspace.",
    "Custom attribute mapping beyond name, email, group and department.",
    "SSO for the public pricing calculator or invoice share links.",
  ],
  stories: [
    `As ${external.keiko.name}, I enforce SSO for every NVIDIA workspace so nobody signs in with a password.`,
    "As an IT admin, I connect Okta once and see new hires appear in the right workspace without a ticket.",
    "As a finance approver, I keep my role when I change teams because it follows my group membership.",
    "As a Brindle customer success manager, I see which workspaces have SSO enforced and which are still pending.",
  ],
  functional: [
    "Workspace owners can configure SAML 2.0 or OIDC with metadata upload, test sign-in and a break-glass owner login.",
    "A SCIM 2.0 endpoint supports Users and Groups with create, patch, replace and delete, plus filtering by userName.",
    "Group-to-role mappings are editable in settings and applied on every sync.",
    "Deprovisioning suspends the user, revokes sessions and API tokens issued to them, and keeps their audit history.",
    "Just-in-time provisioning is available when SCIM is not enabled.",
    "Every provisioning event is written to the audit log.",
  ],
  nonFunctional: [
    "SCIM p95 latency under 400 ms at 50 requests per second per tenant.",
    "SCIM tokens are scoped to one workspace, rotatable, and shown once.",
    "Passes the Okta SCIM and SAML integration test suites.",
    "No customer identity data is logged in plain text.",
  ],
  metrics: [
    ["NVIDIA teams on SSO", "40 of 40 within 60 days of launch"],
    ["Manual seat tickets per month", "From about 30 to zero"],
    ["Time to revoke access", "Under 5 minutes at p95"],
    ["Enterprise security questionnaires cleared on identity", "100%"],
  ],
  rollout: [
    "Week 1: internal dogfood on the Brindle workspace using Okta developer tenant.",
    "Week 2: NVIDIA pilot with three teams, behind the sso flag.",
    "Week 3: review with Keiko and fix findings, then enable for all NVIDIA teams.",
    "Week 4: general availability for enterprise plans, documentation and Okta catalog submission.",
  ],
  openQuestions: [
    "Do we charge for SCIM or include it in enterprise commitments? Pricing review decides.",
    "Should deprovisioning delete API keys immediately or hand them to a workspace owner?",
    `Does ${staffName("tom")}'s audit log schema cover role changes made by SCIM, or do we add an actor type?`,
  ],
});

export const ssoScimPrd = {
  ...base,
  revised: `${base.markdown}
## Update after security review

Keiko asked for two changes. SCIM tokens now expire after 90 days by default, and a failed sync raises an alert in the workspace settings instead of failing silently. Both are added to the functional requirements and tracked in the pull request.
`,
};
