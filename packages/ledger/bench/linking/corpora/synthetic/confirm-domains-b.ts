import { parseDomains } from "./bank";

export const confirmDomainsB = parseDomains(`
@ledgerbook
t|ACC|GLB|TAX
e|invoice matching|three-way reconciliation step|pairing bills with orders|lining up what we paid against what we got|the match between purchase and receipt
e|expense claims|staff reimbursement flow|the receipts people submit|getting repaid for a taxi|the form for out of pocket spending
e|month-end close|period closing checklist|the books lock routine|wrapping up the accounts each month|the monthly freeze
e|vat returns|sales tax filing|the quarterly tax paperwork|what we send the revenue office|the levy declaration
e|bank feed|statement import|the transactions from the bank|daily balances arriving|account movements pulled in automatically
e|chart of accounts|general ledger structure|the list of account codes|how categories are numbered|the coding tree finance uses
c|Flag anomalies in {e}|Highlight suspicious entries found by {e}|odd amounts slide through {e}|nobody notices strange numbers in {e}|{e} cannot spot a typo of three zeros
c|Allow partial amounts in {e}|Support splitting a total within {e}|{e} insists on the full sum|one payment covering two bills breaks {e}|we cannot divide a figure inside {e}
c|Attach scanned documents to {e}|Store source files next to {e}|auditors ask for the paper behind {e}|{e} has nowhere to put a pdf|evidence for {e} lives in someone's downloads folder
c|Round consistently in {e}|Fix cent discrepancies in {e}|pennies keep going missing in {e}|totals in {e} are off by one cent|{e} rounds differently from the bank
c|Require approval above a limit in {e}|Add a second signer for large items in {e}|anyone can push big sums through {e}|{e} has no sign-off step|finance controller wants a gate on {e}
c|Convert foreign amounts in {e}|Apply the right exchange rate within {e}|{e} uses yesterday's rate|euro lines in {e} look wrong|the fx logic of {e} is out of date
c|Lock closed periods in {e}|Stop edits to finished months in {e}|someone altered march after we filed it in {e}|{e} lets history be rewritten|nothing protects old figures in {e}
s|for the subsidiary entities|across group companies|for the overseas arm|inside each legal entity|per company within the group
s|during the year-end audit|while external accountants review|when the auditors are on site|around statutory sign-off|at annual review time
s|for recurring supplier payments|on standing orders|for monthly vendor bills|with subscriptions we owe|for contracts paid on a cycle
s|for intercompany transfers|between our own branches|when one entity pays another|across internal accounts|for money moving inside the group
@warehouse
t|WHS|PCK|INB
e|pick list|order gathering sheet|the list pickers walk with|what tells staff which shelf to visit|the route through the aisles
e|barcode scanner flow|handheld scan screen|beeping at boxes|the gun at the dock door|scanning parcels in
e|bin locations|shelf slot assignments|where each thing lives|the rack addresses|the map of the storeroom
e|returns processing|reverse logistics desk|handling items sent back|the pile of rejects|customer sendbacks
e|cycle counts|rolling stocktake|the spot check of inventory|recounting a few shelves daily|the small audit of what is on hand
e|label printing|shipping sticker generator|the parcel tags|stickers from the thermal printer|the carrier label step
c|Reduce walking distance in {e}|Optimise the order of picks in {e}|staff zigzag across the building because of {e}|{e} sends people to the far end first|{e} wastes steps
c|Handle damaged goods in {e}|Add a quarantine state to {e}|broken stock gets mixed up in {e}|{e} has no way to mark a dented item|spoiled units cannot be set aside in {e}
c|Prevent negative stock in {e}|Reject counts below zero in {e}|{e} claims minus four units|the system says we hold fewer than none in {e}|impossible quantities in {e}
c|Speed up the scan response of {e}|Cut latency between a beep and the result in {e}|there is a pause after every scan in {e}|{e} feels slow with gloves on|each read in {e} takes two seconds
c|Print in batches from {e}|Group many outputs of {e} into one job|{e} spits out one page at a time|printing fifty from {e} blocks the machine|labels from {e} arrive one by one
c|Make {e} work on rugged tablets|Fix small-screen layout of {e}|{e} is unreadable on the dock device|buttons in {e} are too tiny to hit|{e} was designed for a desktop
c|Capture reasons in {e}|Ask for a cause code when {e} adjusts anything|no explanation recorded in {e}|{e} changes numbers silently|managers cannot tell why {e} moved
s|for hazardous materials|with dangerous goods|for flammable cargo|on regulated chemicals|for items needing special handling
s|in the overflow building|at the second site|for the annex|within the leased unit across town|at the satellite depot
s|for serial-numbered electronics|on high-value devices|for items tracked one by one|for laptops and phones|where each unit has an id
s|during the night shift|between ten and six|when the skeleton crew works|for the graveyard team|in the small hours
@telehealth
t|TLH|CLN|PAT
e|video visit room|remote consultation screen|the call between doctor and patient|the virtual waiting area|where the appointment happens online
e|prescription refill request|medication renewal form|asking for more tablets|the repeat script button|renewing a regular drug
e|intake questionnaire|pre-appointment health form|the forms before seeing someone|symptom checklist|what patients fill in first
e|lab results viewer|test report page|where bloodwork shows up|the numbers from the lab|reading my scan outcomes
e|secure messaging|clinician chat|writing to my nurse|the private message thread|asking the practice a question
e|insurance verification|coverage eligibility check|confirming the plan pays|the cover lookup|whether the insurer accepts it
c|Reconnect dropped calls in {e}|Resume a session after a network blip in {e}|{e} ends for good when wifi hiccups|the patient has to start over in {e}|one bad second kills {e}
c|Show plain language explanations in {e}|Replace jargon with readable text in {e}|nobody knows what the abbreviations in {e} mean|{e} reads like a textbook|patients ask what {e} is saying
c|Meet accessibility requirements in {e}|Add screen reader support to {e}|a blind user cannot navigate {e}|{e} fails the contrast audit|{e} is unusable with only a keyboard
c|Log every access to {e}|Record who opened {e}|compliance needs to know who looked at {e}|{e} has no access trail|privacy officers cannot trace views of {e}
c|Allow a proxy to use {e}|Let a caregiver act through {e}|a parent cannot manage {e} for a child|family members are locked out of {e}|{e} only works for the patient themselves
c|Notify clinicians about urgent items in {e}|Escalate critical flags from {e}|something alarming sat unread in {e}|{e} does not shout when it matters|nobody is paged when {e} shows a red value
c|Cut waiting time before {e}|Shorten the queue ahead of {e}|people sit for forty minutes before {e}|the delay prior to {e} is awful|{e} starts late every day
s|for paediatric patients|with young children|for under sixteens|on the kids clinic|for family appointments
s|for rural clinics with weak bandwidth|in low-connectivity areas|for remote communities|where the line is poor|for outposts on satellite links
s|for mental health sessions|during therapy appointments|with counselling services|for talk-based care|in psychology bookings
s|for patients covered by a public scheme|under the national programme|for people on state cover|for beneficiaries of the government plan|on subsidised care
@learning
t|LRN|CRS|STU
e|lesson player|video lecture viewer|the screen that plays classes|where students watch|the lecture page
e|quiz engine|assessment module|the tests at the end of a chapter|the multiple choice section|how we grade a unit
e|certificate generator|completion diploma maker|the pdf you get when finished|a badge after the last module|proof of passing
e|discussion forum|class message board|where learners ask each other|the comment thread under a lesson|student chatter area
e|progress tracker|completion meter|the bar showing how far along|percent done indicator|which units are ticked off
e|assignment submission|homework upload step|handing in work|the box for turning things in|dropping a file for the tutor
c|Resume playback where students left off in {e}|Remember the timestamp for {e}|{e} always begins at zero|learners rewatch ten minutes because {e} forgets|no bookmark inside {e}
c|Randomise order in {e}|Shuffle questions delivered by {e}|everyone sees the same sequence in {e}|neighbours copy answers from {e}|{e} is easy to cheat on
c|Allow retries with limits in {e}|Cap the attempts available in {e}|{e} lets people try forever|one failure locks a student out of {e}|teachers cannot configure retakes for {e}
c|Offer offline use of {e}|Cache content for {e} on the device|{e} needs a connection every time|students on trains cannot open {e}|nothing from {e} works without wifi
c|Moderate abusive content in {e}|Add reporting tools to {e}|rude posts stay up in {e}|{e} has no way to flag a bully|teachers cannot remove comments from {e}
c|Show deadlines clearly in {e}|Display due dates prominently in {e}|students miss cut-offs because {e} hides them|{e} buries the date|nobody can see when {e} closes
c|Export grades from {e}|Download marks produced by {e}|the registrar wants a sheet from {e}|{e} traps its scores inside|we cannot get results out of {e}
s|for corporate training cohorts|inside company academies|for employees on mandatory courses|on compliance modules|for staff onboarding programmes
s|for university partners|with the faculty portal|for academic institutions|in the campus deployment|for lecturers and departments
s|for language courses|on the spanish and french tracks|for vocabulary practice|in speaking classes|for learners of a second tongue
s|for self-paced subscribers|with no fixed start date|for people studying whenever|on the open enrolment plan|for the evergreen programmes
`);
