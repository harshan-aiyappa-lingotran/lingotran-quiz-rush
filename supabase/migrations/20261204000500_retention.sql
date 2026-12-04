-- =============================================================================
-- QuizRush — expiry and data retention
-- -----------------------------------------------------------------------------
--  * Sessions not finished within 24h of creation are closed as 'expired'
--    (also enforced lazily whenever anyone reads the session).
--  * Game data is deleted 180 days after a session was created
--    (cascades to players, rounds, votes, responses, scores, results).
--  * Rate-limit buckets are kept for one day.
-- Scheduled hourly with pg_cron when the extension is available (it is on
-- Supabase, including the Free plan). If it is not, run
--   select private.cleanup();
-- from the SQL editor periodically.
-- =============================================================================

create or replace function private.cleanup()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_expired int := 0;
  v_deleted int;
begin
  for v_id in
    select id from public.sessions
    where status <> 'completed' and expires_at < now()
    limit 500
  loop
    perform private.finalize_session(v_id, 'expired');
    v_expired := v_expired + 1;
  end loop;

  delete from public.sessions where created_at < now() - interval '180 days';
  get diagnostics v_deleted = row_count;

  delete from private.rate_limits where window_start < now() - interval '1 day';

  return jsonb_build_object('expired', v_expired, 'deleted', v_deleted);
end;
$$;

revoke execute on function private.cleanup() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('quizrush-cleanup', '17 * * * *', 'select private.cleanup()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled (%). Run select private.cleanup() manually.', sqlerrm;
end;
$$;
