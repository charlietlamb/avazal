CREATE FUNCTION public.gmail_in_avazal_can_settle(
  p_org_id text,
  p_user_id text,
  p_mailbox_id text,
  p_oauth_row_id text,
  p_grant_generation uuid,
  p_email text,
  p_provider_message_id text,
  p_history_floor text,
  p_armed_at timestamptz,
  p_credential_version uuid DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_cursor jsonb;
  v_history_pattern constant text := '^[1-9][0-9]{0,19}$';
  v_mail_scope constant text := 'https://www.googleapis.com/auth/gmail.modify';
BEGIN
  IF p_history_floor IS NULL OR p_history_floor !~ v_history_pattern
    OR p_armed_at IS NULL OR NOT isfinite(p_armed_at)
    OR p_provider_message_id = '' THEN
    RETURN false;
  END IF;

  PERFORM 1 FROM public.account a
  WHERE a.id = p_oauth_row_id
    AND EXISTS (
      SELECT 1 FROM public.mail_accounts m
      WHERE m.id = p_mailbox_id AND m.organization_id = p_org_id
        AND m.user_id = p_user_id AND m.auth_account_id = a.id
    )
    AND a.user_id = p_user_id AND a.provider_id = 'gmail'
    AND a.gmail_grant_generation = p_grant_generation
    AND a.gmail_credential_version IS NOT NULL
    AND (p_credential_version IS NULL OR a.gmail_credential_version = p_credential_version)
    AND v_mail_scope = ANY(regexp_split_to_array(a.scope, '[[:space:],]+'))
  FOR SHARE OF a;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT m.sync_cursor INTO v_cursor
  FROM public.mail_accounts m
  WHERE m.id = p_mailbox_id AND m.organization_id = p_org_id AND m.user_id = p_user_id
    AND m.auth_account_id = p_oauth_row_id AND m.provider = 'gmail'
    AND m.email <> '' AND lower(m.email) = lower(p_email)
    AND m.status = 'Live' AND m.disconnect_started_at IS NULL
    AND m.backfill_completed_at IS NOT NULL
    AND v_mail_scope = ANY(regexp_split_to_array(m.scope, '[[:space:],]+'))
    AND m.sync_cursor->>'_tag' = 'Gmail'
    AND jsonb_typeof(m.sync_cursor->'historyId') = 'string'
    AND m.sync_cursor->>'historyId' ~ v_history_pattern
  FOR SHARE OF m;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  PERFORM 1 FROM public.member m
  WHERE m.organization_id = p_org_id AND m.user_id = p_user_id
  FOR SHARE OF m;

  IF NOT FOUND OR EXISTS (
    SELECT 1 FROM public.member_departures d
    WHERE d.organization_id = p_org_id AND d.user_id = p_user_id
  ) THEN
    RETURN false;
  END IF;

  IF p_provider_message_id IS NULL THEN
    RETURN (v_cursor->>'historyId')::numeric <= p_history_floor::numeric;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.mail_messages r
    WHERE r.organization_id = p_org_id AND r.account_id = p_mailbox_id
      AND r.provider_message_id = p_provider_message_id
      AND r.gmail_added_grant_generation = p_grant_generation
      AND r.internal_date > p_armed_at
      AND CASE WHEN r.gmail_added_history_id ~ v_history_pattern THEN
        r.gmail_added_history_id::numeric > p_history_floor::numeric
        AND r.gmail_added_history_id::numeric <= (v_cursor->>'historyId')::numeric
      ELSE false END
  );
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gmail_in_avazal_can_settle(text, text, text, text, uuid, text, text, text, timestamptz, uuid) FROM PUBLIC;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'ledger_runtime') THEN
    GRANT EXECUTE ON FUNCTION public.gmail_in_avazal_can_settle(text, text, text, text, uuid, text, text, text, timestamptz, uuid) TO ledger_runtime;
  END IF;
END;
$$;
