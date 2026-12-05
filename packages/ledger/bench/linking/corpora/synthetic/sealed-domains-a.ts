import { parseDomains } from "./bank";

export const sealedDomainsA = parseDomains(`
@vineyard
t|VNY|HRV|CRU
e|harvest log|picking record per block|the sheet pickers fill in|tally of grapes brought in|what we write down at the press pad
e|fermentation monitor|tank temperature tracker|the dials on the steel vats|watching the must bubble|readings from the cellar tanks
e|barrel inventory|oak cask register|the list of what sits in the cellar|where each cask is stacked|our stock of aging wine
e|blend planner|assemblage worksheet|the mixing recipe for the final wine|how lots get combined|deciding which tanks go together
e|tasting notes|sensory scorecard|what the panel wrote about each glass|palate comments from the team|the flavour jottings
e|bottling schedule|filling line calendar|when the cases get packed|the slot for corks and labels|the date the line runs
c|Alert on frost risk in {e}|Raise a warning about cold nights from {e}|a freeze hit the rows and {e} said nothing|{e} sleeps through the spring chill|we lost buds because {e} stayed silent
c|Track lot origin through {e}|Carry the parcel of origin across {e}|no one can tell which hillside {e} came from|{e} forgets where the fruit grew|the plot behind {e} is a mystery
c|Round readings correctly in {e}|Stop precision drift in {e}|{e} shows two decimals when we need one|sugar numbers in {e} jump around|{e} rounds the wrong direction
c|Print regulatory labels from {e}|Generate export paperwork out of {e}|customs rejected the form that {e} made|{e} cannot produce the stamped sheet|the bonded paperwork from {e} is incomplete
c|Allow notes by voice in {e}|Accept dictated entries inside {e}|people with muddy gloves cannot type into {e}|talking to {e} would save us time|{e} needs hands we do not have free
c|Sync {e} when the cellar has no signal|Cache {e} for the stone-walled cellar|{e} refuses to load below ground|the cellar kills the wifi and {e} dies|{e} is useless once we walk downstairs
c|Compare against last season in {e}|Chart year over year within {e}|nobody can set this vintage next to the previous one in {e}|{e} has no memory of older years|the old harvest numbers vanished from {e}
s|for sparkling wine|on the second fermentation line|covering the bubbly range|for the fizz we disgorge by hand|on cuvee production
s|for organic parcels|on certified biodynamic rows|for the plots without sprays|across the chemical-free hillside|with the eco-label acres
s|during the picking fortnight|in the busiest days of autumn|while the crates arrive nonstop|at the height of crush|through the sixteen-hour days
s|for the estate shop|serving walk-in visitors|for cellar-door sales|on the tasting room side|for weekend tourists
@insurance
t|INS|CLM|POL
e|claims intake form|first notice of loss page|the screen where a claim starts|how customers report damage|the form after a fender bender
e|premium calculator|quote rating engine|the price estimator|how much a policy costs|the number that appears on a quote
e|adjuster dashboard|assessor workbench|what inspectors open in the morning|the board of cases to visit|the desk view for loss assessors
e|policy renewal notice|expiry reminder letter|the nudge before cover ends|that mail saying you are about to lapse|renewal paperwork
e|fraud scoring model|suspicious claim detector|the flag for dodgy reports|a risk grade on each claim|what spots staged accidents
e|payout ledger|settlement disbursement record|the list of what we paid out|money sent to claimants|record of cheques and transfers
c|Pre-fill details in {e}|Reuse known customer data inside {e}|people retype their address again in {e}|{e} asks things we already know|nobody should enter the same plate twice in {e}
c|Explain decisions made by {e}|Show reasons behind outcomes from {e}|a customer asked why {e} said no and we had nothing|{e} gives a verdict without a reason|support cannot justify what {e} decided
c|Support photo upload in {e}|Attach images of damage to {e}|{e} has no place for pictures|people email screenshots because {e} lacks attachments|the dented bumper cannot go into {e}
c|Cap retries after failure in {e}|Stop endless resubmits in {e}|{e} keeps looping on a bad record|one broken row makes {e} spin forever|{e} will not give up on poison entries
c|Respect regional rules in {e}|Apply state level regulation to {e}|{e} treats every territory the same|auditors from one province flagged {e}|local law differs and {e} ignores it
c|Speed up the nightly job behind {e}|Shorten the batch that feeds {e}|{e} is still stale at breakfast|the overnight run for {e} takes until noon|analysts wait hours for {e}
c|Let agents override values in {e}|Permit manual correction of {e}|a clerk cannot fix an obvious typo in {e}|{e} is read only when it should not be|we need a way to amend {e}
s|for motor policies|on car and van cover|for drivers with a telematics box|across the auto book|covering vehicle damage
s|for home contents|on household belongings cover|for burglary and flood claims|with the residential line|protecting what is inside a house
s|for commercial clients|covering business premises|for shops with multiple sites|on the sme portfolio|for companies with staff liability
s|after a storm event|when one weather system causes thousands of reports|during catastrophe response|in the wake of a hurricane|while volumes balloon overnight
@realestate
t|RLE|LST|TNT
e|listing page|property advert layout|the page with the house photos|what buyers browse for homes|an advert for a flat
e|viewing scheduler|showing appointment tool|booking a time to see a place|the diary for visits|slots to tour a house
e|lease template|tenancy contract builder|the rental agreement generator|boilerplate for landlords|paper the tenant signs
e|rent collection|monthly payment pull|getting rent from tenants|the standing order for what is owed|how landlords get paid
e|maintenance request|repair ticket from tenants|the leaky tap report|when a boiler stops working|a tenant telling us something broke
e|valuation widget|instant price estimate|the guess at what a house is worth|that number on the seller page|a quick appraisal
c|Geocode addresses in {e}|Pin exact map coordinates for {e}|{e} puts the flat on the wrong street|the marker from {e} lands in the sea|addresses look fine in {e} but the map is off
c|Flag duplicates in {e}|Detect the same property listed twice in {e}|two agents posted one house in {e}|{e} shows the cottage under two owners|repeat adverts clutter {e}
c|Send reminders from {e}|Nudge users by email about {e}|nobody remembers what {e} requires|{e} never prompts anyone|tenants forget because {e} stays quiet
c|Handle currencies in {e}|Support multiple money formats in {e}|overseas buyers see pounds in {e} only|{e} ignores euros|prices in {e} are not converted
c|Add an audit trail to {e}|Log every edit made through {e}|a dispute arose and {e} had no history|who changed {e} is unknown|we cannot prove what {e} contained last month
c|Make {e} accessible with a screen reader|Add keyboard support to {e}|blind users cannot get through {e}|{e} traps focus|a tester using only a keyboard is stuck in {e}
c|Archive stale records from {e}|Retire old entries from {e}|{e} is cluttered with houses sold years ago|ancient rows still appear in {e}|{e} never cleans itself
s|for student lettings|on shared houses near campus|for term-time tenants|across the university area|for undergraduates renting rooms
s|for new build developments|on off-plan homes|covering unfinished estates|for flats that are not built|with the developer portfolio
s|for holiday rentals|on short stay cottages|for seasonal guests|across the coastal properties|with weekly lets
s|for landlords with many units|on large portfolios|for owners of fifty doors or more|across the block managers|with institutional investors
@aviation
t|AVN|FLY|GRD
e|crew roster|pilot duty rota|who flies which route|the sheet of assigned captains|schedule for cabin staff
e|boarding gate display|departure board feed|the screens above the gates|what passengers glance at before boarding|the updating list of flights
e|baggage tracker|luggage scan trail|where a suitcase has gone|the belt scan history|finding lost bags
e|turnaround checklist|ramp handling steps|what happens between landing and takeoff|the sequence for fuelling and cleaning|steps ground crew tick off
e|weather brief|met report package|the forecast pilots read|wind and cloud summary|conditions along the route
e|seat map|cabin layout picker|choosing where to sit|the picture of rows and aisles|window or aisle selection
c|Reflow {e} after a delay|Recalculate {e} when a flight slips|one late arrival wrecks {e}|{e} is wrong for the next three hours|downstream plans in {e} do not move
c|Work offline at remote airfields in {e}|Store {e} locally on small strips|{e} stalls where there is no network|bush airstrips cannot open {e}|{e} needs a connection we do not have
c|Limit access to {e} by role|Hide sensitive fields in {e} for contractors|a cleaner could read {e}|{e} shows too much to outsiders|visitors with a badge see private data in {e}
c|Translate {e} into more languages|Offer localized text in {e}|foreign crews struggle with {e}|{e} only speaks english|signs from {e} are baffling to tourists
c|Reduce clutter in {e}|Simplify the layout of {e}|too many boxes confuse people using {e}|{e} overwhelms the night shift|operators squint at {e}
c|Record who acted in {e}|Stamp each change in {e} with a user|regulators want names attached to {e}|{e} cannot tell which person made an edit|accountability is missing from {e}
c|Raise alarms when {e} disagrees with reality|Compare {e} to live telemetry|{e} says one thing and the aircraft another|the data in {e} disagrees with the sensors|{e} lags behind the real world
s|for night operations|during overnight rotations|on the red-eye schedule|for flights after midnight|through the graveyard shift
s|for cargo flights|on freighter routes|for pallets rather than people|across the air freight network|covering belly hold shipments
s|at hub airports|on connecting banks|for tight layovers|where hundreds of flights bunch together|inside the biggest terminals
s|for charter and private jets|on bespoke flights|for owners who fly on demand|serving the executive aviation side|with no fixed timetable
`);
