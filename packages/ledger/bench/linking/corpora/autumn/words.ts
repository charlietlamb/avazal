const SPACES = /\s+/u;
const list = (words: string) => new Set(words.trim().split(SPACES));

export const COMMON_WORDS = list(`
a about above after again all also am an and any are as ask at back be because
been before being below between both but by can could did do does doing done
down during each few for from further get got had has have having he her here
hers him his how i if in into is it its just let me more most my no nor not now
of off on once only or other our out over own same she should so some such than
that the their them then there these they this those through to too under until
up us very was we were what when where which while who whom why will with would
yes yet you your all everyone team folks guys both anyone someone
new next last first good great nice cool sure ok okay thanks thank please sorry
hi hey hello morning today tomorrow yesterday week month year
will bill mark grace hope faith joy rose jack frank ray max pat sue art bob rob
don dawn summer april may june august autumn rich chase gene lily iris holly ivy
victor earl sage river reed cliff glen wade lane stone price page bell hall long
young king love grant kit nick herb dot penny carol guy dean bud pearl crystal
dash ace duke rocky sunny harmony melody rusty woody basil forest ash gray grey
brook brooks hale ward day west north south east little small hill wood woods
green brown white black gold silver mason baker cook taylor carter walker turner
porter parker cooper fisher hunter archer bishop butler clay cole major royal
sterling noble sandy mercy star moon sun rain snow storm winter spring fall bay
dale field heath lake park shaw drew miles amber ruby jade sky
github linear slack stripe notion google figma vercel jira zoom bot app admin
support test dev ops sales billing eng product design data api help bugs alerts
deploy release standup general random docs infra growth marketing
`);

export const CUSTOMER_CHANNEL_PREFIXES = list(`
cust customer customers client clients ext external shared partner partners
connect sc acct account prospect deal
`);

export const LEGAL_SUFFIXES = list(`
inc inc. llc ltd ltd. corp corp. corporation co co. company gmbh sas sa bv plc
limited technologies technology labs hq group holdings ag pty oy ab
`);

export const KEPT_ORGS = list("autumn avazal useautumn");

export const BROADCASTS = list("here channel everyone");

export const LINK_HOSTS = list("github.com www.github.com linear.app");

export const DOMAIN_ENDINGS =
  "com|io|co|net|org|app|dev|ai|xyz|us|uk|de|fr|ca|au|me|ly|gg|tech|cloud|so";

export const SENSITIVE_NAMES =
  "password|passwd|pwd|passphrase|secret|token|key|credentials?|creds|auth|otp|session|cookie|signature";

export const SECRET_CUES =
  "password|passphrase|passwd|pwd|pw|pass|secret|token|api[ _-]?key|apikey|access[ _-]?key|client[ _-]?secret|credentials?|creds|pin|otp";
