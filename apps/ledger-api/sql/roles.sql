\set ON_ERROR_STOP on

select format('create role %I login', role)
from unnest(array['ledger_agent', 'ledger_migrator', 'ledger_runtime']) as role
where not exists (select from pg_roles where rolname = role) \gexec

grant ledger_migrator to current_user;
select format('grant create on database %I to ledger_migrator, ledger_agent', current_database()) \gexec

select 'alter schema ledger owner to ledger_migrator'
where exists (select from pg_namespace where nspname = 'ledger') \gexec

create schema if not exists drizzle;
grant usage, create on schema drizzle to ledger_migrator;

grant usage on schema public to ledger_migrator;
grant usage, create on schema public to ledger_agent;
grant references on public."user", public.session to ledger_migrator;

select format(
  'alter %s %s owner to ledger_migrator',
  case c.relkind when 'S' then 'sequence' else 'table' end,
  c.oid::regclass
)
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relowner <> 'ledger_migrator'::regrole
  and (
    (n.nspname = 'ledger' and c.relkind in ('r', 'p', 'S'))
    or (n.nspname = 'drizzle' and c.relname = '__ledger_migrations')
  )
  and not exists (
    select from pg_depend d
    where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype in ('a', 'i')
  ) \gexec

