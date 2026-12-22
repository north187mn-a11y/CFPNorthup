import {NextResponse} from 'next/server';
import {requireUser} from '@/lib/auth';
import {supabaseAdmin} from '@/lib/supabase';
export async function POST(){
 try{
 const {supabase,user}=await requireUser();
 const {data:entry}=await supabase.from('bowl_entrants').select('league_id,season').eq('player_id',user.id).eq('season',2026).maybeSingle();
 if(!entry)return NextResponse.json({error:'Not authorized'},{status:403});
 const admin=supabaseAdmin();
 const {data:games,error}=await admin.from('bowl_games').select('*').eq('league_id',entry.league_id).eq('season',2026).in('round_number',[1,2,3]).lt('kickoff_at','2027-01-03T05:00:00Z');
 if(error||!games)throw new Error('Schedule unavailable');
 const r=await fetch('https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates=2026&seasontype=3&week=1&groups=80&limit=100',{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw new Error('ESPN unavailable');
 const j=await r.json(),events=j.events??[];
 for(const g of games){
  if(g.status==='FINAL'||g.status==='CANCELED')continue;
  const e=events.find((v:any)=>String(v.id)===g.event_id),c=e?.competitions?.[0];if(!c)continue;
  const a=c.competitors?.find((x:any)=>x.homeAway==='away'),h=c.competitors?.find((x:any)=>x.homeAway==='home');if(!a||!h)continue;
  const typ=c.status?.type??e.status?.type;
  const status=/cancel/i.test(typ?.name??'')?'CANCELED':typ?.completed?'FINAL':typ?.state==='in'?'IN_PROGRESS':'SCHEDULED';
  const update:any={status,away_score:a.score!=null?Number(a.score):null,home_score:h.score!=null?Number(h.score):null};
  if(status==='FINAL'){const w=c.competitors.find((x:any)=>x.winner===true);if(!w)continue;update.winner_team_id=String(w.team.id)}
  if(g.phase==='LATER'&&!g.ready&&status==='SCHEDULED'&&Date.now()<new Date(g.pick_deadline).getTime()){
   const odds=c.odds?.[0],fav=odds?.awayTeamOdds?.favorite?a:odds?.homeTeamOdds?.favorite?h:null;
   if(fav&&typeof odds.spread==='number'&&a.team.displayName!=='TBD'&&h.team.displayName!=='TBD'){
    Object.assign(update,{away_team:a.team.displayName,away_team_id:String(a.team.id),home_team:h.team.displayName,home_team_id:String(h.team.id),favorite_team_id:String(fav.team.id),spread:Math.abs(odds.spread),ready:true});
   }
  }
  // Keep frequent live refreshes read-only when ESPN has not changed anything.
  if(Object.entries(update).every(([key,value])=>g[key]===value))continue;
  let q=admin.from('bowl_games').update(update).eq('league_id',entry.league_id).eq('season',entry.season).eq('event_id',g.event_id).neq('status','FINAL').neq('status','CANCELED');if(update.ready)q=q.eq('ready',false);
  const {error}=await q;if(error)throw error;
 }
 return NextResponse.json({ok:true});
 }catch(e){return NextResponse.json({error:'Could not refresh bowl scores'},{status:500})}
}

