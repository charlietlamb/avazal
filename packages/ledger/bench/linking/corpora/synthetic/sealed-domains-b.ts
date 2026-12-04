import { parseDomains } from "./bank";

export const sealedDomainsB = parseDomains(`
@museum
t|MUS|EXH|ART
e|collection database|object catalogue|the record of everything we own|where each piece is described|that archive of artworks
e|exhibit labels|wall text generator|the cards beside the paintings|captions in the galleries|what visitors read next to an item
e|loan agreements|borrowed work paperwork|the forms for lending pieces out|contracts with other institutions|who is lending what to whom
e|visitor counter|gallery footfall sensor|the clicker at the door|how many people walked in|attendance numbers for the day
e|conservation log|restoration case file|notes on cleaning and repairing|what the restorers did|treatment history of each canvas
e|audio guide|handheld tour player|the headphones for the tour|narration along the route|commentary for the rooms
c|Attach high resolution images to {e}|Link scans of the originals in {e}|{e} shows a thumbnail only|curators cannot zoom in on {e}|the detailed photographs are missing from {e}
c|Track location changes in {e}|Record when a piece moves within {e}|nobody knows which room holds the statue according to {e}|{e} loses where things are|an object was shifted and {e} did not notice
c|Control humidity warnings in {e}|Notify staff of climate drift through {e}|a gallery got damp and {e} stayed quiet|{e} never warned about the dry air|the dehumidifier failed unnoticed by {e}
c|Offer large print in {e}|Provide an accessible version of {e}|older guests cannot read {e}|{e} uses tiny type|someone with low vision complained about {e}
c|Import legacy records into {e}|Migrate the card index into {e}|decades of paper never reached {e}|{e} has gaps from before the computer era|we still keep a shoebox that should be in {e}
c|Limit editing rights in {e}|Require approval before changing {e}|any intern can rewrite {e}|{e} has no review step|a volunteer deleted half of {e}
c|Export {e} for scholars|Publish {e} as open data|researchers keep emailing for {e}|{e} cannot be downloaded by outsiders|academics want a dump of {e}
s|for touring exhibitions|on travelling shows|for displays that visit other cities|with the road programme|across partner venues
s|for the sculpture garden|on outdoor installations|for pieces exposed to the weather|in the park behind the building|with the open air works
s|for school group visits|on class trips|for pupils with teachers|during educational days|with guided children
s|for fragile textiles|on tapestries and costumes|for cloth that fades in light|covering the delicate fabric room|with the antique garments
@recruiting
t|RCT|CND|HIR
e|candidate profile|applicant record|the page about a person we may hire|a resume on screen|what we know about each applicant
e|interview scheduler|panel calendar tool|finding a time for everyone|setting up the conversations|the diary for meeting candidates
e|job posting|vacancy advert|the listing for an open role|ad on the careers page|description of the position
e|offer letter|employment proposal document|the paper we send to winners|what states salary and start date|the formal invitation to join
e|scorecard|evaluation form|the rating sheet after an interview|how panelists grade people|feedback boxes on each applicant
e|talent pool|silver medalist list|people we liked but did not hire|the bench of past contenders|names to call back later
c|Redact personal details in {e}|Hide names during first review in {e}|reviewers can see age and photo in {e}|{e} leaks details that bias decisions|blind screening is impossible with {e}
c|Parse attachments uploaded to {e}|Extract fields from files sent to {e}|{e} cannot read a pdf|someone uploaded a weird format and {e} choked|nothing gets pulled out of files in {e}
c|Chase late responses from {e}|Escalate stalled steps in {e}|a candidate waited weeks because {e} sat idle|{e} drops people who go quiet|no reminder fires from {e}
c|Merge duplicate people in {e}|Detect repeat applicants in {e}|one human has three entries in {e}|{e} keeps applying them again as new|the same email appears many times in {e}
c|Support rejection templates in {e}|Send kind decline messages from {e}|{e} sends a cold form reply|we have no gentle wording in {e}|people who miss out get a curt note from {e}
c|Track diversity statistics in {e}|Aggregate demographic counts from {e}|leaders want a funnel breakdown from {e}|{e} offers no figures on representation|we cannot report on {e} fairly
c|Handle time zones in {e}|Show local times for guests in {e}|a person in tokyo was invited at the wrong hour by {e}|{e} assumes everyone lives in one city|meetings in {e} land at midnight
s|for graduate schemes|on campus hiring|for fresh university leavers|with the annual intake|during milkround season
s|for executive search|on senior leadership roles|for board level positions|with confidential vacancies|for director appointments
s|for hourly seasonal staff|on short contract workers|for temps during peak weeks|covering mass hiring|with hundreds of openings at once
s|for referral hires|on employee recommendations|for friends of staff|with the bonus programme|when a colleague vouches for someone
@construction
t|CNS|SIT|BLD
e|site diary|daily job log|the notebook of what happened on site|the foreman's summary|a record of each working day
e|material order|supplies requisition|the request for bricks and timber|what the yard must deliver|purchase of concrete and steel
e|safety inspection|hazard walkthrough|the check for dangers|the site safety tour|what the officer ticks before work starts
e|blueprint viewer|plan drawing reader|the sheets on the tablet|looking at the architect's drawings|the set of sections and elevations
e|crew timesheet|labour hours sheet|who worked and how long|the clock-in list|hours for the bricklayers
e|snag list|defect punch list|the leftovers to fix before handover|a list of little flaws|things the client noticed at the end
c|Tag photos by location in {e}|Pin pictures to floor plans inside {e}|nobody knows which wall the picture in {e} shows|{e} stores snaps without context|a crack photo in {e} has no place on it
c|Reconcile quantities in {e}|Compare delivered amounts against {e}|the load was short and {e} missed it|{e} counts what was ordered not what arrived|the totals in {e} drift from the truth
c|Allow signatures on a tablet in {e}|Capture a signature within {e}|the site manager still prints {e} to sign it|{e} cannot be approved without paper|someone must sign {e} with a pen
c|Work in the rain for {e}|Make {e} usable with wet or gloved hands|the touchscreen for {e} ignores gloves|{e} is hopeless outdoors in a downpour|crews give up on {e} when it drizzles
c|Warn about permit expiry in {e}|Alert before a licence lapses in {e}|a certificate ran out and {e} said nothing|{e} lets old permits stay green|nobody sees expiry dates in {e}
c|Let subcontractors view part of {e}|Share a restricted slice of {e}|trades see everything or nothing in {e}|{e} has no guest view|an electrician needs only one page of {e}
c|Version changes to {e}|Keep older revisions of {e}|someone overwrote {e} and the previous copy is gone|{e} has no undo|we cannot roll back {e}
s|for high rise towers|on tall buildings|for work above the twentieth floor|with the crane-heavy projects|on the skyline developments
s|for road and bridge works|on civil infrastructure|for tarmac and girders|across the highways programme|with the viaduct contract
s|for residential refurbishment|on home renovations|for loft conversions and extensions|with the private clients|in occupied houses
s|during winter shutdowns|when frost halts pouring|over the holiday closure|in the cold months|while the site is mostly idle
@energy
t|ENR|PWR|MTR
e|smart meter reading|usage pulse upload|the numbers from the box on the wall|how much power a house burned|consumption sent every half hour
e|tariff engine|price plan calculator|what a kilowatt hour costs|the rate card logic|how bills depend on time of day
e|outage map|blackout locator|the picture of who has no lights|where the power is down|a map with red patches
e|solar inverter link|panel output connector|the bridge to rooftop generation|what reports sunshine yield|reading from the roof array
e|billing statement|monthly energy invoice|the paper showing what you owe|the usage summary at month end|a customer's energy bill
e|demand forecast|load prediction model|the guess at tomorrow's consumption|expected peak hours|how much power will be asked for
c|Smooth missing intervals in {e}|Fill gaps in the series behind {e}|holes appear whenever a meter drops offline in {e}|{e} treats silence as zero|a day of nothing distorts {e}
c|Send alerts earlier from {e}|Cut the delay before {e} notifies people|{e} tells us after the lights are back|we hear about faults from neighbours before {e}|the warning from {e} arrives too late
c|Support export in standard formats from {e}|Emit open schema files out of {e}|regulators cannot open what {e} produces|{e} writes a private layout|partners need csv from {e}
c|Rate limit requests to {e}|Protect {e} from heavy callers|one script flattened {e}|{e} falls over under a burst|too many clients hammer {e}
c|Show carbon figures in {e}|Add emission estimates to {e}|customers ask how green {e} is|{e} omits the footprint|sustainability wants a column in {e}
c|Handle daylight saving in {e}|Correct clock changes inside {e}|an hour goes missing in {e} every spring|{e} counts twice in autumn|timestamps in {e} jump at the change
c|Cache lookups used by {e}|Avoid repeated queries made by {e}|{e} asks the database the same thing constantly|every refresh of {e} is slow|{e} burns capacity re-fetching
s|for prepaid customers|on top-up plans|for households who pay in advance|with the key meter users|on pay-as-you-go accounts
s|for industrial sites|on factories and plants|for heavy users|across large commercial consumption|with the megawatt customers
s|for off-grid communities|on island microgrids|for villages with their own generator|with battery and diesel hybrids|in remote settlements
s|during heatwaves|in peak summer demand|when air conditioners all start|through the hottest week|on the highest load days
`);
