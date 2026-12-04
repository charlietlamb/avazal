import { parseDomains } from "./bank";

export const testDomainsB = parseDomains(`
@inbox
t|INB|CNV|THR
e|conversation list|thread overview pane|the list of chats|the left column of threads|my inbox view
e|draft autosave|compose buffer persistence|my half-written reply|the unsent message|text i typed but didn't send
e|message search|full-text lookup across history|finding an old message|digging up what someone said|looking for that one chat
e|emoji reactions|reaction picker|the thumbs-up responses|reacting with an emoji|those little reaction bubbles
e|file previews|attachment thumbnails|the preview of a pdf|opening a doc inline|the thumbnail for attachments
e|typing indicator|presence signal|the someone is typing hint|the dots while a person types|seeing who is online
c|Fix flicker in {e} when new data arrives|Stop {e} re-rendering on every update|{e} jumps around on each new message|{e} flashes when stuff comes in|janky redraw of {e}
c|Preserve scroll position in {e}|Keep viewport anchored in {e}|lose my place in {e}|{e} snaps back to the top|can't stay where i was reading in {e}
c|Paginate {e} lazily|Load {e} in chunks as the user scrolls|{e} loads everything up front|huge delay opening {e}|{e} downloads the world at once
c|Sync {e} across devices|Mirror state of {e} between clients|{e} differs on my phone and laptop|laptop shows a different {e}|{e} is out of step between devices
c|Deliver {e} in realtime|Push updates to {e} over websockets|{e} only updates on refresh|stale until i reload {e}|I need to refresh to see {e}
c|Handle huge volumes in {e}|Survive channels with enormous history in {e}|{e} dies in the really busy rooms|ten year old channels break {e}|{e} chokes on the chatty groups
c|Add undo for {e}|Allow reverting the last action in {e}|oops no way back from {e}|there should be an undo for {e}|mistakes with {e} are permanent
s|for guests in shared rooms|with external participants|when outsiders are in the room|with people from other companies|in partner rooms
s|in large broadcast channels|for company-wide announcements|in all-hands rooms|in channels with thousands of members|in the huge ones
s|on slow connections|over bad wifi|with high latency|on a train with patchy internet|on throttled networks
s|for right-to-left languages|in arabic and hebrew|for rtl users|when the text runs right to left|in mirrored layouts
@permissions
t|PRM|ACL|RBC
e|role editor|custom roles screen|where we define roles|the roles page|the screen for making a new role
e|seat assignment|license allocation|assigning seats|who gets a paid licence|handing out licences
e|admin audit log|activity history for admins|the audit page|the who-did-what list|history of admin changes
e|workspace ownership transfer|owner handover flow|giving the space to someone else|changing who owns the account|passing ownership on
e|share links|public link settings|the anyone with the link toggle|sharing with a url|the public url option
e|team directory sync|scim provisioning|auto-provisioning from our idp|users appearing from okta|the directory connector
c|Enforce {e} on the server|Move checks for {e} out of the client|you can bypass {e} with devtools|{e} is only checked in the browser|nothing server side backs {e}
c|Inherit defaults for {e}|Cascade parent settings into {e}|{e} ignores what the parent set|every child must be configured by hand for {e}|no inheritance on {e}
c|Explain denials in {e}|Show why access failed in {e}|access denied and no reason on {e}|users can't tell what is blocked in {e}|{e} just says no
c|Bulk edit {e}|Add multi-select actions to {e}|changing {e} one at a time is painful|i have 400 items to update in {e}|need a bulk way to do {e}
c|Expire stale grants in {e}|Auto-revoke old access recorded in {e}|ex-staff still appear in {e}|nobody cleans up {e}|{e} piles up dead entries
c|Prevent lockout when editing {e}|Block removal of the last admin in {e}|someone locked everyone out via {e}|you can delete the only admin in {e}|{e} lets you shoot yourself in the foot
c|Export {e} for compliance|Produce a downloadable record of {e}|the auditors want {e} as a file|{e} needs to be exportable|no way to hand {e} to compliance
s|for nested teams|in deeply layered orgs|with sub-teams inside sub-teams|in org charts with many levels|for hierarchical groups
s|for read-only viewers|for commenters|for view-only members|for the lowest permission level|for the observer role
s|in regulated industries|for healthcare customers|for finance and bank clients|under strict compliance rules|for hipaa customers
s|for service accounts|used by automation|for bot users|for non-human identities|for machine users
@integrations
t|INT|API|WHK
e|webhook delivery|outbound event callbacks|the webhooks|callbacks to customer servers|pings to people's endpoints
e|oauth app connection|third-party authorization grant|connecting an app|the allow access screen|linking an external tool
e|zapier connector|no-code automation hook|the zapier thing|zaps|our zapier app
e|rest api pagination|cursor paging on the public api|the next page links|paging through api results|getting more than a hundred items
e|calendar sync|two-way event mirroring|my calendar entries|meetings showing up|the google calendar link
e|slack app install|chat workspace connector|adding us to slack|the add to slack button|the bot being invited
c|Retry failures of {e} with jitter|Add randomised backoff to {e}|{e} hammers a struggling endpoint|a customer outage and {e} piles on|{e} needs to back off
c|Sign payloads from {e}|Add hmac signatures to {e}|nobody can verify {e} is really us|customers ask how to trust {e}|{e} is unauthenticated
c|Surface logs for {e}|Give customers a delivery history for {e}|can't see what {e} sent|support has no trail for {e}|no way to debug {e} yourself
c|Version the schema of {e}|Introduce explicit versions for {e}|a change in {e} broke customers silently|{e} changed under our feet|no way to pin {e}
c|Rate limit {e} per customer|Apply per-tenant quotas to {e}|one tenant flooded {e}|{e} has no fair-use cap|a single account is hogging {e}
c|Handle token refresh in {e}|Renew expired credentials during {e}|{e} stops working after a week|expired token and {e} stays broken|reconnecting {e} every few days
c|Fix duplicate events from {e}|Make {e} deliver exactly once|{e} fires twice sometimes|double deliveries via {e}|the same thing arrives two times from {e}
s|for enterprise customers with sso|on managed identity accounts|with single sign-on enforced|for sso-only orgs|where login is centralised
s|for the sandbox environment|used with test keys|in test mode|with the dev api keys|for non-live credentials
s|in the public beta|for early-access partners|among design partners|with the pilot customers|in the closed preview
s|behind a corporate proxy|for locked-down networks|inside strict firewalls|from customers with ip allowlists|for on-prem callers
@media
t|MED|IMG|VID
e|avatar upload|profile picture cropper|changing my picture|the headshot upload|setting a profile photo
e|video transcoding|clip conversion queue|the video processing|converting movies|videos that never become playable
e|image thumbnails|preview resizing service|the small previews|the resized images|how pictures shrink
e|gif playback|animated image rendering|the moving pictures|animated stickers|gifs that don't animate
e|screen recording upload|capture file ingestion|sharing a screencast|uploading my recorded clip|the loom-style upload
e|audio messages|voice note recorder|the voice memo button|sending a recording of my voice|the microphone thing
c|Compress {e} without visible loss|Reduce file size produced by {e}|{e} makes massive files|storage is exploding thanks to {e}|{e} output is huge
c|Fix orientation bug in {e}|Honour exif rotation within {e}|{e} comes out sideways|everything is upside down in {e}|rotated wrong in {e}
c|Stream {e} progressively|Start playback of {e} before it finishes loading|{e} waits for the entire file|long buffering on {e}|nothing shows until {e} is complete
c|Validate formats accepted by {e}|Reject unsupported files early in {e}|{e} accepts files it can't handle|weird formats break {e}|unsupported type and {e} silently fails
c|Add progress feedback to {e}|Display upload and processing status in {e}|no idea if {e} is working|a silent wait on {e}|{e} gives zero signal while busy
c|Clean up orphaned files from {e}|Garbage-collect leftovers created by {e}|{e} leaves junk behind|abandoned files after {e}|disk keeps growing from {e}
c|Resume interrupted jobs in {e}|Allow restarting {e} after a dropped connection|a connection drop ruins {e}|have to redo {e} from zero|no resume for {e}
s|above 100 megabytes|for very large files|when files are huge|for giant uploads|on heavy assets
s|on the free plan|for users with small quotas|for accounts at the storage limit|for people on the starter tier|under the entry plan
s|from safari and webkit|on apple browsers|for macos users|in webkit-based browsers|for iphone browsers
s|in the cdn edge layer|at the edge nodes|from cached copies|for content served from cdn|for geographically distant users
`);
