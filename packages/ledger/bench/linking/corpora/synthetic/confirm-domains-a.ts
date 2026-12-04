import { parseDomains } from "./bank";

export const confirmDomainsA = parseDomains(`
@fleet
t|FLT|VEH|TRK
e|route planner|stop sequencing engine|the map that orders deliveries|how drivers get their runs|that optimiser for van routes
e|driver app|courier handset client|what the drivers carry|the phone software in the cab|the app couriers tap all day
e|telematics feed|gps ping stream|the location pings|dots moving on the map|live position data from trucks
e|maintenance scheduler|service interval tracker|the garage booking logic|servicing reminders for vehicles|when a van is due at the workshop
e|fuel card sync|pump transaction import|the fuel receipts feed|diesel purchases coming in|the card reconciliation for fuel
e|proof of delivery capture|signature and photo step|the drop-off confirmation|snapping the parcel at the door|getting a signature on arrival
c|Recompute {e} when a stop is cancelled|Rebuild {e} after a drop is removed|cancelled stop leaves {e} stale|{e} still sends us to an address we skipped|nobody refreshes {e} after a cancel
c|Survive patchy coverage in {e}|Queue writes offline for {e}|{e} breaks in rural dead zones|with zero bars {e} gives up|{e} loses everything in a tunnel
c|Surface driver hours limits in {e}|Respect rest-break rules inside {e}|{e} ignores how long someone has been driving|compliance says {e} schedules illegal shifts|people exceed their legal hours because of {e}
c|Show estimated arrival windows in {e}|Expose a live ETA band from {e}|customers keep phoning to ask when {e} reaches them|dispatch wants a countdown out of {e}|{e} cannot tell anyone when the van turns up
c|Retire the legacy format used by {e}|Migrate {e} off the old payload shape|{e} still speaks the ancient protocol|vendor is dropping the old format that {e} uses|{e} is stuck on last decade's schema
c|Throttle chatty updates from {e}|Batch frequent writes produced by {e}|{e} hammers the server every second|battery drains because {e} is too talkative|{e} floods the backend with tiny messages
c|Export a change history for {e}|Keep a history of changes made through {e}|insurers want a record of what {e} did|{e} leaves no paper trail|we cannot reconstruct who changed {e}
s|for refrigerated vehicles|on the cold chain vans|for chilled cargo|for the freezer trucks|serving temperature-controlled loads
s|inside the city centre low-emission zone|for the congestion charge area|downtown where access is restricted|in the clean-air perimeter|within the ULEZ ring
s|for subcontracted owner-drivers|covering self-employed hauliers|for the contractors with their own rigs|for the gig couriers|with partners who bring their own vehicle
s|during the peak parcel season|in the weeks before christmas|while volumes spike|at the busiest fortnight of the year|through the black friday surge
@catalog
t|CAT|SKU|PRD
e|product variants|size and colour options|the shirt in five colours|the choices on one listing|different versions of the same item
e|image gallery|photo carousel for listings|the pictures at the top|swiping through shots|the picture strip on an item page
e|price rules|discount tier engine|the markdown logic|how sale prices get applied|the promotional pricing table
e|stock badge|availability label|the in-stock tag|the little low inventory sticker|that flag saying only three left
e|category tree|browse hierarchy|the nested aisles|menus that group goods|the department structure
e|supplier feed|vendor spreadsheet ingestion|the nightly list from wholesalers|incoming product files from partners|the import our suppliers send
c|Deduplicate entries created by {e}|Merge repeats produced through {e}|the same product shows up twice via {e}|{e} makes clones of one item|duplicates keep appearing thanks to {e}
c|Localise text shown in {e}|Translate labels used by {e}|{e} is only in english|german shoppers see raw english in {e}|non-english storefronts have an untranslated {e}
c|Preload assets for {e}|Prefetch what {e} needs before it is visible|{e} pops in late|empty boxes flash before {e} fills|{e} feels sluggish on first paint
c|Validate bulk edits made in {e}|Stop impossible values saved from {e}|someone set a negative amount through {e}|{e} accepts nonsense|bad data slips in via {e}
c|Expose {e} through the public interface|Publish {e} in the partner endpoint|partners cannot read {e} programmatically|resellers keep scraping {e}|there is no feed of {e} for outside tools
c|Handle thousands of rows in {e}|Keep {e} usable with an enormous inventory|{e} locks up for the big merchants|the largest sellers cannot open {e}|{e} crawls when a shop has forty thousand items
c|Add preview before publishing {e}|Let editors see {e} in draft form|changes to {e} go live with no check|we want a staging look at {e}|{e} cannot be reviewed before customers see it
s|for marketplace sellers|on the third-party storefront|for merchants selling through our platform|among the independent shops|for vendors on the open market
s|for digital goods|with downloadable items|for products that are not shipped|on the ebook line|covering software licences
s|in the wholesale portal|for trade buyers|for bulk purchasers with accounts|on the b2b site|for customers who order by the pallet
s|for pre-orders|before an item exists|when a product is announced but not yet in stock|on upcoming launches|for things that ship next quarter
@helpdesk
t|HLP|SUP|AGT
e|ticket queue|incoming case list|the pile of open requests|where new questions land|that inbox of customer issues
e|macro library|canned reply snippets|the saved answers|our stock responses|prewritten replies agents paste
e|sla timer|response deadline clock|the countdown on each case|how long until we breach|the red clock on a request
e|satisfaction survey|csat prompt|the how did we do question|the stars after a chat|feedback request sent when a case closes
e|escalation path|handoff to tier two|passing a hard one upward|sending it to the experts|the ladder for difficult cases
e|knowledge base search|help centre lookup|the article finder|searching our docs|people hunting for how-to pages
c|Route {e} by language|Assign work from {e} based on the customer locale|spanish speakers land with agents who only know english in {e}|{e} ignores what language was used|multilingual cases pile up in {e}
c|Stop emailing twice from {e}|Prevent duplicate notifications raised by {e}|customers get the same note two times from {e}|every update from {e} arrives doubled|{e} is spammy
c|Measure first reply speed in {e}|Report median wait for {e}|nobody knows how fast {e} gets answered|leadership asks for response numbers on {e}|no metric exists for {e}
c|Recover from lost drafts in {e}|Autosave work inside {e}|half a reply vanished in {e}|the browser tab closed and {e} dropped my text|agents lose typing in {e}
c|Hide private notes in {e}|Keep internal comments out of customer view in {e}|a staff remark leaked through {e}|customers can read what we wrote about them in {e}|{e} exposes the back-office chatter
c|Bulk close stale items in {e}|Archive forgotten entries from {e}|{e} is cluttered with ancient stuff|nobody cleans up {e}|thousands of dead rows in {e}
c|Make {e} keyboard friendly|Add shortcuts for {e}|{e} needs the mouse for everything|power agents want hotkeys for {e}|too much clicking in {e}
s|for enterprise accounts with a contract|in the premium plan|on the gold support tier|for customers paying for priority|for named key accounts
s|on weekends and bank holidays|outside business hours|during the night shift|when the team is thin|for out of hours cover
s|for voice and phone cases|where the customer rang in|with call recordings attached|for inbound telephone requests|for the hotline
s|for the outsourced overflow team|handled by the partner call centre|for the vendor staff|for contractors in another timezone|with the agency covering peaks
@calendar
t|CAL|EVT|SCH
e|booking page|public scheduling link|the page people pick a slot on|that link we send to clients|where guests choose a time
e|availability rules|working hours settings|when i am free|the blocks of open time|my office hours config
e|invite emails|meeting invitation mails|the note that says you are invited|the message with the join details|calendar request notices
e|recurring series|repeating appointment pattern|the weekly meeting entry|every other tuesday thing|events that happen on a cycle
e|timezone display|local time rendering|what hour it shows|the clock for people abroad|times shown to remote guests
e|room resources|conference space booking|the meeting rooms|reserving the boardroom|which space a meeting uses
c|Prevent double booking through {e}|Block overlapping slots created by {e}|two people got the same hour via {e}|{e} lets clashes happen|{e} sells one slot to two guests
c|Respect holidays in {e}|Skip public days off when {e} proposes times|{e} offers christmas day|people get booked on national holidays by {e}|{e} has no idea about bank holidays
c|Sync {e} with external calendars|Mirror changes of {e} to google and outlook|an edit in {e} never reaches my other calendar|{e} drifts from the work calendar|stale copy of {e} elsewhere
c|Add reminders to {e}|Send a nudge ahead of {e}|nobody gets warned before {e}|people forget because {e} is silent|{e} has no heads-up
c|Speed up loading of {e}|Cut initial render time of {e}|{e} takes ten seconds to appear|a spinner sits on {e} forever|laggy {e} on mobile data
c|Support cancellation windows in {e}|Enforce a minimum notice period in {e}|people cancel one minute before and {e} allows it|{e} has no cutoff|late drop-outs because {e} is lenient
c|Give hosts an override in {e}|Let owners bypass limits in {e}|the owner cannot squeeze one more into {e}|{e} is rigid even for the boss|admins want an escape hatch in {e}
s|for group sessions with many attendees|on workshops|for classes with a capacity|for webinars with a seat limit|covering cohort calls
s|across daylight saving transitions|when clocks change in spring|on the weekend the hour goes missing|around the autumn shift|in the switch-over week
s|for round-robin teams|rotating among colleagues|when leads are shared out in turn|for sales pods that take turns|for assignment by rota
s|for paid consultations|where the slot costs money|on appointments with a fee|for premium coaching|with checkout in the middle
`);
