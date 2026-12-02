CREATE OR REPLACE FUNCTION public.submit_week_picks_atomic(p_week_id bigint, p_picks jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); w public.weeks%rowtype; g public.games%rowtype; t text; n int:=0; required_picks integer; started timestamptz:=clock_timestamp();
begin
if u is null then raise exception 'Sign in'; end if;
select * into w from public.weeks where id=p_week_id for share;
if not found or w.status<>'OPEN' or (w.pick_deadline is not null and started>=w.pick_deadline) then raise exception 'Week closed'; end if;
if not exists(select 1 from public.league_members where league_id=w.league_id and user_id=u) then raise exception 'Not a member'; end if;
required_picks := case when w.week_number = 14 then 10 else 15 end;
if jsonb_typeof(p_picks) is distinct from 'object'
  or (select count(*) from jsonb_object_keys(p_picks)) <> required_picks
  or (select count(*) from public.games where week_id=p_week_id) <> required_picks
then
  raise exception 'Need % valid picks', required_picks;
end if;
for g in select * from public.games where week_id=p_week_id order by id for share loop
 t:=p_picks->>g.id::text;
 if g.status<>'SCHEDULED' or (g.kickoff_at is not null and g.kickoff_at<=started) or t is null or (t is distinct from g.away_team_id and t is distinct from g.home_team_id) then raise exception 'Invalid or started game'; end if;
 insert into public.picks(week_id,game_id,player_id,selected_team_id,selected_team_name,submitted_at) values(p_week_id,g.id,u,t,case when t=g.away_team_id then g.away_team else g.home_team end,started)
 on conflict(game_id,player_id) do update set selected_team_id=excluded.selected_team_id,selected_team_name=excluded.selected_team_name,submitted_at=excluded.submitted_at;
 n:=n+1;
end loop;
if w.pick_deadline is not null and clock_timestamp()>=w.pick_deadline then raise exception 'Deadline passed'; end if;
return n;
end $function$;
