-- =============================================================================
-- QuizRush — submit_statements: report length problems as invalid_statements
-- -----------------------------------------------------------------------------
-- Before this change, a too-short or too-long statement failed inside the
-- shared private.require_text_array check, which raises a generic
-- `invalid_content: every item in "statements" ...` message. Players then saw
-- that internal wording instead of the app's message for invalid_statements
-- ("Write three different statements (3–160 characters each).").
--
-- The validation itself is unchanged: the same check runs, and its error is
-- mapped to the `invalid_statements` code that the client already handles.
-- `create or replace` keeps the existing EXECUTE grants.
-- =============================================================================

create or replace function public.submit_statements(
  p_session_id uuid, p_player_id uuid, p_token text, p_statements jsonb, p_lie_index int)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.players;
  s public.sessions;
  v_clean jsonb;
begin
  p := private.auth_player(p_session_id, p_player_id, p_token);
  select * into s from public.sessions where id = p_session_id;
  if s.status <> 'in_progress' or s.phase <> 'submissions' then
    raise exception 'submissions_closed' using errcode = 'P0001';
  end if;
  if s.submissions_deadline is not null and now() > s.submissions_deadline + interval '2 seconds' then
    raise exception 'time_up' using errcode = 'P0001';
  end if;
  if p_lie_index is null or p_lie_index not between 0 and 2 then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  if jsonb_typeof(p_statements) is distinct from 'array' or jsonb_array_length(p_statements) <> 3 then
    raise exception 'invalid_statements' using errcode = '22023';
  end if;

  select jsonb_agg(btrim(regexp_replace(e.value #>> '{}', '[[:cntrl:]]', '', 'g')) order by e.ord)
  into v_clean
  from jsonb_array_elements(p_statements) with ordinality as e(value, ord);

  begin
    perform private.require_text_array(jsonb_build_object('statements', v_clean), 'statements', 3, 3, 3, 160);
  exception when sqlstate '22023' then
    raise exception 'invalid_statements' using errcode = '22023';
  end;

  if (select count(distinct lower(x)) from jsonb_array_elements_text(v_clean) x) < 3 then
    raise exception 'invalid_statements' using errcode = '22023';
  end if;

  insert into public.submissions (session_id, player_id, statements, lie_index)
  values (s.id, p.id, v_clean, p_lie_index)
  on conflict (session_id, player_id) do update
  set statements = excluded.statements, lie_index = excluded.lie_index, created_at = now();

  return jsonb_build_object('ok', true);
end;
$$;
