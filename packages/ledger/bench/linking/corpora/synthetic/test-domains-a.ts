import { parseDomains } from "./bank";

export const testDomainsA = parseDomains(`
@onboarding
t|ONB|ACT|WEL
e|setup checklist|first-run task list|the getting started list|that to-do card for newcomers|the welcome steps
e|product tour|guided walkthrough overlay|the tooltips tour|the intro popovers|that little guided thing for new people
e|workspace creation form|team signup wizard|the create your team screen|the first screen after signing up|making a new space
e|import from spreadsheet|csv bulk loader|uploading our old sheet|bringing data over from excel|the csv import
e|sample data|demo content seeding|the example project|dummy content for new accounts|the placeholder data
e|welcome email series|drip campaign mails|the intro emails|the first-week mails|those onboarding nudges
c|Stop {e} from stalling halfway|Fix hang midway through {e}|got stuck midway on {e}|{e} freezes at step two|halts and never recovers on {e}
c|Skip {e} for returning users|Suppress {e} when the person already completed it|{e} nags veterans|folks who've been here ages still get {e}|{e} shows again even though i did it
c|Persist progress in {e}|Save partial completion of {e}|lose where i was in {e}|{e} starts from scratch every visit|no memory of how far i got on {e}
c|Rewrite confusing wording in {e}|Clarify instructions shown in {e}|nobody understands what {e} wants|the text on {e} is baffling|users keep asking what {e} means
c|Instrument funnel drop-off in {e}|Add step-level analytics to {e}|we can't see where people bail on {e}|growth wants a funnel for {e}|no numbers about abandonment of {e}
c|Make {e} responsive on narrow viewports|Fix overflow of {e} at small widths|{e} spills off the screen|cut off on a narrow window for {e}|{e} is unusable in a half-width browser
c|Gate {e} behind an experiment flag|Wrap {e} in a feature toggle|ship {e} to a slice first|roll {e} out gradually|we want an on-off switch for {e}
s|for self-serve signups|on the free tier|for people who found us on their own|among no-sales-touch users|for the credit-card-free crowd
s|for invited teammates|when joining an existing team|for people added by a colleague|for the second person on an account|for coworkers brought in later
s|for agencies and consultants|serving multiple client accounts|for people running several clients|for freelancers with many spaces|for consultancies
s|during the holiday campaign|in the december promo|while the seasonal push ran|throughout the year-end sale|in the winter launch
@pipeline
t|PIP|ETL|DAT
e|nightly ingest job|batch loading task|the overnight load|that 2am import run|the midnight sync
e|schema migration|table definition upgrade|the db schema change|altering the tables|the column rename rollout
e|event stream consumer|kafka reader|the stream reader|the thing reading off the queue|the topic consumer
e|dedup step|record fingerprinting stage|the duplicate filter|the stage dropping repeats|where we remove double events
e|warehouse export|bigquery sync|the copy into the warehouse|data landing in the lake|the export to analytics storage
e|backfill script|historical replay tool|the replay of old events|re-running last year|the catch-up job
c|Make {e} idempotent|Ensure reruns of {e} are safe|running {e} twice corrupts things|{e} is not safe to retry|double run of {e} makes a mess
c|Cap runtime of {e}|Add a deadline to {e}|{e} runs for hours|nobody knows when {e} will end|{e} drags on past the window
c|Alert on lag in {e}|Page when {e} falls behind|{e} fell behind and nobody noticed|we only learn {e} is late from customers|silent delay in {e}
c|Partition {e} by tenant|Shard the work of {e} per customer|one big customer slows {e} for everyone|{e} is a single lane|noisy neighbour hurts {e}
c|Validate payloads entering {e}|Reject malformed records at {e}|garbage rows reach {e}|bad json gets through {e}|nothing checks the input of {e}
c|Document the runbook for {e}|Write on-call notes for {e}|no one knows how to fix {e} at night|{e} has zero docs|the oncall is blind when {e} breaks
c|Reduce cost of {e}|Trim compute spend caused by {e}|the bill for {e} is silly|finance asked why {e} costs so much|{e} burns money
s|for the largest tenant|handling the biggest customer|for our whale account|for the enormous customer|for the top account by volume
s|during daylight saving changes|around the clock shift|when the clocks move|across the dst boundary|on the night the time changes
s|in the eu cluster|on the dublin deployment|for the ireland region|on european infrastructure|in the eu shard
s|with late-arriving data|when records show up days after|for stragglers|for events delivered out of order|when things arrive tardy
@infra
t|INF|OPS|PLT
e|autoscaling policy|horizontal scaling rules|the scale-out thresholds|how the cluster grows|when we add more machines
e|tls certificate renewal|cert rotation job|the https cert|expiring certificates|the lets-encrypt renewal
e|docker image build|container build step|the image build|building the containers|the build of our images
e|secrets store|vault integration|where passwords live|the secret manager|our credentials vault
e|load balancer config|ingress routing rules|the lb setup|routing at the edge|the nginx layer
e|database failover|replica promotion procedure|switching to the standby|the db flip|promoting a replica
c|Harden {e} against regional outages|Make {e} survive a zone failure|{e} dies when a zone goes down|a single az takes out {e}|{e} has no redundancy
c|Cut build time of {e}|Speed up the pipeline running {e}|{e} takes forever in ci|waiting ages on {e}|ci is slow because of {e}
c|Add monitoring dashboards for {e}|Expose metrics and graphs about {e}|nobody can see what {e} is doing|we're blind on {e}|no graphs for {e}
c|Automate manual steps in {e}|Replace the hand-run checklist for {e}|someone has to click through {e} by hand|{e} needs a human every time|too many manual bits in {e}
c|Upgrade version underpinning {e}|Bump the dependency behind {e}|{e} runs on something ancient|end-of-life software under {e}|security flagged the old stuff in {e}
c|Test disaster recovery for {e}|Run a game day on {e}|we've never rehearsed {e} breaking|no drill for {e}|unclear if {e} can be restored
c|Lock down permissions around {e}|Apply least privilege to {e}|too many people can touch {e}|{e} is wide open|audit complained about access to {e}
s|in production only|for the live environment|only prod|on the real stack|on live traffic
s|for the staging cluster|before promotion|on the pre-prod stack|in the qa environment|on the sandbox cluster
s|across all regions|globally|everywhere we run|in every datacenter|on all our deployments
s|for the gpu node pool|on the accelerator machines|for the ml workers|on the expensive boxes|for the training fleet
@reporting
t|RPT|BI|DSH
e|usage dashboard|team activity overview|the stats page|the numbers screen|that overview with the charts
e|csv export|spreadsheet download|the export button|downloading rows|getting a spreadsheet out
e|scheduled report email|weekly digest report|the report that lands monday|the recurring pdf|the weekly numbers mail
e|funnel chart|conversion visualisation|the funnel graph|that stepped chart|the conversion bars
e|date range picker|time window selector|picking dates|the calendar dropdown|choosing a time range
e|cohort table|retention grid|the retention table|the cohort matrix|the triangle of retention
c|Fix off-by-one day in {e}|Correct boundary handling of dates in {e}|a day is missing in {e}|{e} is shifted by one day|the last day vanishes from {e}
c|Cache expensive queries behind {e}|Memoize the heavy aggregation used by {e}|{e} takes ages to load|painfully slow {e}|the page hangs for {e}
c|Support custom fiscal calendars in {e}|Honour non-calendar-year periods in {e}|finance wants {e} on their fiscal year|{e} only knows january to december|quarters in {e} don't match ours
c|Match numbers between {e} and billing|Reconcile totals shown in {e} with invoices|{e} disagrees with finance|different totals on {e} versus the invoice|the figure on {e} doesn't match accounting
c|Add drill-down to {e}|Allow clicking through from {e} to raw rows|can't dig into {e}|{e} is a dead end|i want to see what is behind {e}
c|Handle empty datasets in {e}|Render gracefully when {e} has no data|{e} is a blank white box|new accounts see a broken {e}|zero rows and {e} errors out
c|Make {e} printable|Add print stylesheet for {e}|{e} prints terribly|exec wants {e} on paper|pdf of {e} is cut off
s|for the executive team|for leadership|the version the ceo looks at|for the c-suite|for the board pack
s|with more than a million rows|on very large datasets|for heavy accounts|when volume is huge|in the biggest workspaces
s|across multiple currencies|for international revenue|when money is in euros and yen|for foreign-currency accounts|with mixed currency data
s|in the embedded customer view|inside the white-label portal|for partners embedding it|in the iframe version|for resellers
`);
