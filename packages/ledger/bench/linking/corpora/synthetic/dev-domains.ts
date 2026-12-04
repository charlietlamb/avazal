import { parseDomains } from "./bank";

export const devDomains = parseDomains(`
@billing
t|BIL|PAY|INV
e|invoice pdf|billing document renderer|the bill pdf|that statement download|the receipt file customers get
e|proration calculation|mid-cycle plan change math|the prorated charge|the partial month amount|whatever we bill when someone switches plans halfway
e|card retry schedule|dunning retry cadence|the failed payment retries|the charge-again attempts|how often we re-try a declined card
e|tax line items|VAT and sales tax breakdown|the tax lines on the bill|the vat bit|what shows up as tax on the receipt
e|coupon redemption|promo code application|the discount code|the promo thing|coupons people paste at checkout
e|usage metering|metered usage aggregation|the usage numbers|the meter counts|how much each team used this month
c|Fix timeout while generating {e}|Stop {e} generation from timing out under load|weird hang whenever we generate {e}|spinner forever on {e}|{e} never finishes loading
c|Correct rounding errors in {e}|Make {e} round half-up consistently|totals look off by a cent on {e}|numbers don't add up for {e}|rounding is wrong around {e}
c|Add retry with backoff for {e}|Introduce exponential backoff around {e}|{e} gives up way too early|it should try again later for {e}|one blip and {e} is dead
c|Handle missing currency in {e}|Default the currency when {e} lacks one|blows up on {e} for people without a currency set|no currency and {e} breaks|errors on {e} when the currency is blank
c|Dedupe duplicate records in {e}|Remove double entries produced by {e}|people see {e} twice|double rows showing up in {e}|everything is duplicated in {e}
c|Backfill historical data for {e}|Migrate old rows so {e} is consistent|old customers have stale {e}|we need to repair the past for {e}|{e} wrong for anything before march
c|Show clearer errors for {e}|Surface actionable error messages in {e}|the error around {e} says nothing useful|cryptic message on {e}|users get "something went wrong" on {e}
s|for annual-plan accounts|affecting yearly subscriptions|on the yearly plan|for folks paying annually|only for annual customers
s|for enterprise invoicing|limited to net-30 customers|for the invoiced enterprise accounts|on net-30 contracts|for big accounts billed by invoice
s|in the EU region|for European tenants|for eu customers|for people in germany and france|on the frankfurt cluster
s|for trial conversions|right after a trial ends|when someone upgrades from trial|for trial-to-paid people|at the end of the free trial
@auth
t|AUT|SEC|IDN
e|sso login flow|saml single sign-on handshake|the company login|signing in with okta|the sso button
e|password reset email|credential recovery mail|the forgot password email|the reset link we send|that reset your password message
e|session cookie|browser session token|being logged in|the stay signed in thing|how long you stay logged in
e|two-factor prompt|totp second-step challenge|the 2fa code screen|the six digit code step|the authenticator prompt
e|api key rotation|service credential cycling|rotating keys|the key refresh|swapping out an old api token
e|invite acceptance|workspace invitation redemption|the invite link|accepting an invite|joining via the emailed link
c|Fix premature expiry in {e}|Stop {e} from expiring too early|everything dies after a few minutes with {e}|it keeps kicking us out around {e}|something expires way too soon with {e}
c|Handle blank input in {e}|Guard against empty values in {e}|blank values break {e}|crash when nothing is filled in for {e}|{e} falls over with an empty field
c|Rate limit abuse of {e}|Throttle repeated attempts against {e}|someone hammered {e} and we had no limits|nothing stops spamming {e}|we need a cap on tries for {e}
c|Localize copy in {e}|Translate strings shown during {e}|{e} is english only|non-english users see raw text in {e}|wrong language showing up in {e}
c|Log an audit trail for {e}|Record who triggered {e} for compliance|security wants a record of {e}|no trace of who did {e}|we can't tell who touched {e}
c|Make {e} work on safari|Fix webkit-specific failure in {e}|{e} is broken for safari people|only safari users complain about {e}|ios browsers choke on {e}
c|Migrate {e} to the new identity provider|Switch {e} over to the new idp|{e} is still on the old provider|we need {e} moved to the new system|legacy path still used for {e}
s|for enterprise tenants|limited to large orgs|for the big enterprise customers|in the enterprise tier|for orgs with a custom domain
s|on mobile web|affecting phone browsers|from phones|on small screens|when people use mobile browsers
s|for contractor accounts|for guest seats|for outside collaborators|for external guests|for non-employee users
s|in the staging environment|before production rollout|only on staging|in the preview env|on the test stack
@search
t|SRC|FND|IDX
e|autocomplete suggestions|typeahead completion list|the dropdown while typing|the suggestions box|what pops up as you type
e|result ranking|relevance scoring|the order of results|which hit comes first|the sorting of matches
e|filter sidebar|faceted filter panel|the filters on the left|the narrowing options|the facet checkboxes
e|search index sync|document indexing pipeline|new stuff showing up in search|the indexer|how fast things become findable
e|saved searches|stored query presets|my saved queries|the bookmarked searches|searches people pin
e|spelling correction|typo tolerance layer|did you mean|the typo forgiveness|fuzzy matching of misspellings
c|Speed up {e} on large workspaces|Cut latency of {e} for huge tenants|{e} is crawling for big teams|so slow for the large workspaces with {e}|lag whenever {e} runs on big accounts
c|Fix stale results in {e}|Invalidate cached data behind {e}|{e} shows old stuff|outdated entries in {e}|yesterday's data still in {e}
c|Support non-latin text in {e}|Handle unicode and cjk input in {e}|{e} ignores japanese and arabic|accents and emoji confuse {e}|nothing works for chinese on {e}
c|Add keyboard navigation to {e}|Make {e} operable without a mouse|can't arrow through {e}|{e} needs tab and enter support|keyboard people can't use {e}
c|Track analytics events for {e}|Emit usage telemetry from {e}|we have zero data on {e}|nobody knows how often {e} is used|product wants numbers for {e}
c|Return empty state copy for {e}|Show a helpful message when {e} has nothing|blank screen when {e} finds nothing|a dead end on {e}|nothing explains the empty {e}
c|Limit memory use of {e}|Stop {e} from exhausting heap|{e} eats all the ram|the node falls over because of {e}|oom kills tied to {e}
s|for the docs product|inside documentation spaces|on the knowledge base|in the help center|for wiki pages
s|for attachments and files|including pdf contents|for uploaded documents|when searching inside files|for file contents
s|in the mobile apps|on ios and android|inside the phone app|for people on the app|on handheld devices
s|for archived content|older than a year|for old stuff in the archive|for anything archived|for historic posts
@notifications
t|NTF|MSG|ALR
e|email digest|daily summary mailer|the morning summary email|that roundup in my inbox|the daily recap mail
e|push alert|mobile push delivery|the buzz on my phone|the notification on the lock screen|the phone ping
e|mention notice|at-mention alert|being tagged|when someone at-mentions you|the you were mentioned alert
e|notification preferences|alert settings page|my notification settings|the mute options|where you turn alerts off
e|unread badge|unread counter|the red number|the little count on the icon|the unread bubble
e|reminder snooze|snoozed reminder timer|the snooze button|remind me later|snoozing a nudge
c|Fix duplicate sends of {e}|Prevent double delivery of {e}|people get {e} twice|two copies of {e} land|{e} fires double
c|Respect quiet hours in {e}|Honour do-not-disturb windows for {e}|{e} wakes people at night|ignores my dnd for {e}|{e} comes through during off hours
c|Batch noisy bursts of {e}|Coalesce rapid-fire {e} into one|a flood of {e} in one minute|too many {e} at once|{e} spams us in bursts
c|Repair broken links inside {e}|Fix deep links embedded in {e}|links in {e} go nowhere|tapping {e} opens the wrong page|{e} sends me to a 404
c|Reflect read state in {e}|Sync read receipts into {e}|{e} stays lit after reading|still shows {e} though i read it|{e} never clears
c|Add per-channel overrides to {e}|Allow channel-level settings for {e}|{e} is all or nothing|i want {e} per channel|no way to tune {e} for one room
c|Fix timezone drift in {e}|Use the recipient timezone for {e}|{e} arrives at the wrong hour|the clock is off for {e}|{e} uses utc not my local time
s|for threaded replies|inside long threads|in reply threads|when a thread is busy|for conversation replies
s|on the desktop app|for electron users|in the desktop client|on mac and windows|for the installed app
s|for shared channels|across connected workspaces|with outside partners|in cross-company channels|for connect channels
s|for weekend traffic|on saturdays and sundays|over the weekend|outside business days|during off days
@mobile
t|MOB|IOS|DRD
e|offline mode|local-first sync layer|using the app with no signal|the airplane mode experience|working on the subway
e|biometric unlock|face id and fingerprint gate|the face unlock|opening the app with a fingerprint|touch id screen
e|image upload|photo attachment flow|sending a picture|the photo picker|attaching screenshots from the phone
e|deep link handling|universal link routing|tapping a link from email|links opening the app|the open in app prompt
e|app startup|cold launch sequence|opening the app the first time|the splash screen|how fast the app opens
e|dark theme|night appearance mode|dark mode|the black theme|switching to night colours
c|Fix crash on launch in {e}|Resolve startup exception in {e}|{e} just crashes|the app dies right away on {e}|instant crash around {e}
c|Reduce battery drain from {e}|Lower background wake-ups caused by {e}|{e} murders my battery|phone gets hot because of {e}|battery tanks with {e}
c|Handle low-memory warnings in {e}|Free caches when {e} is under memory pressure|{e} gets killed by the os|memory warnings wreck {e}|older phones can't cope with {e}
c|Polish layout of {e} on tablets|Adapt {e} to wide screens|{e} looks stretched on ipad|weird spacing for {e} on big screens|{e} is tiny on tablets
c|Add accessibility labels to {e}|Expose screen reader text for {e}|voiceover reads nonsense for {e}|blind users can't use {e}|talkback skips {e}
c|Retry failed requests in {e}|Re-send dropped calls from {e}|{e} loses data on bad wifi|flaky network breaks {e}|spotty signal and {e} gives up
c|Persist state of {e} across restarts|Restore {e} after the app is killed|{e} resets when the app closes|you lose your place in {e}|swipe-kill the app and {e} is gone
s|on android 12 and below|for older android devices|on old androids|for phones from a few years back|on legacy android versions
s|on the latest ios|after the newest os update|for people on the newest iphone software|on ios 18|since the ios update
s|for low-end hardware|on budget phones|for cheap devices|for slow handsets|on entry level models
s|in the beta channel|for testflight users|among beta testers|in the preview build|for internal dogfood builds
`);
