import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query("begin read only");
const { rows } = await client.query(`
  select
    (select count(*)::int from ledger.fires where state = 'done' and outcome = 'sent' and settled_at >= now() - interval '8 days') as fires_sent,
    (select count(*)::int from ledger.fires where state = 'done' and outcome = 'sent' and settled_at >= now() - interval '8 days' and starts_with(destination, 'C')) as fires_to_channels,
    (select count(*)::int from ledger.bot_messages where sent_at >= now() - interval '8 days') as bot_messages,
    (select count(*)::int from ledger.bot_messages where sent_at >= now() - interval '8 days' and person_id is not null) as bot_dms,
    (select count(*)::int from ledger.bot_messages where sent_at >= now() - interval '8 days' and reason = 'trigger') as bot_trigger_messages,
    (select max(sent_at) from ledger.bot_messages) as last_bot_message,
    (select max(settled_at) from ledger.fires where outcome = 'sent') as last_sent_fire
`);
await client.query("rollback");
await client.end();
console.log(JSON.stringify(rows[0], null, 2));
