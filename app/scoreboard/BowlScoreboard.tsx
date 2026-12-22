import Link from 'next/link';
import {requireUser} from '@/lib/auth';
import {bowlPickResult,bowlPickValue,bowlScoreboardTotals,compareBowlGames,type BowlGame} from '@/lib/bowl-scoreboard';
import {channels,locations} from '../bowls/locations';
import LiveRefresh from './LiveRefresh';
import GameDetails from './GameDetails';

type ServerClient=Awaited<ReturnType<typeof requireUser>>['supabase'];

export default async function BowlScoreboard({supabase,userId,leagueId,season}:{supabase:ServerClient;userId:string;leagueId:string;season:number}){
 const {data,error}=await supabase.from('bowl_games').select('event_id,bowl_name,round_number,kickoff_at,pick_deadline,away_team,home_team,away_team_id,home_team_id,favorite_team_id,spread,ready,status,away_score,home_score,winner_team_id').eq('league_id',leagueId).eq('season',season).in('round_number',[1,2,3]).lt('kickoff_at','2027-01-03T05:00:00Z').order('kickoff_at');
 if(error||!data)return <main className="container"><h1>Bowl Scoreboard</h1><p role="alert">Unable to load bowl games. Please try again.</p><Link href="/bowls">Bowl Challenge</Link></main>;
 const games:BowlGame[]=data;
 const {data:own,error:pickError}=games.length?await supabase.from('bowl_picks').select('event_id,selected_team_id').eq('player_id',userId).in('event_id',games.map(g=>g.event_id)):{data:[],error:null};
 const picks=new Map<string,string>((own??[]).map(p=>[String(p.event_id),String(p.selected_team_id)]));
 const {earned,remaining}=bowlScoreboardTotals(games,picks);
 const formatKickoff=(time:string)=>new Date(time).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 const showPoints=(value:number|null)=>value===null?'—':value.toFixed(1)+' pts';
 return <main className="container">
  <div className="page-head"><div><h1>2026–27 Bowl Scoreboard</h1><p className="muted">Bowl Challenge · Rounds 1–3 · Live scores</p></div></div>
  <p><Link href="/bowls">Bowl picks &amp; leaderboard</Link> · <Link href="/archive">Regular-season archive</Link></p>
  {games.length>0&&<LiveRefresh contest="bowls" />}
  {pickError?<p role="alert">Your picks could not load. Point totals and pick highlights are unavailable.</p>:<div className="grid scoreboard-summary" style={{marginTop:16}}>
   {[
    {label:'Bowl Total',value:earned,detail:'points earned'},
    {label:'Remaining',value:remaining,detail:'possible from saved picks'},
    {label:'Max Total',value:earned+remaining,detail:'if remaining picks win'}
   ].map(s=><div className="card" key={s.label} style={{textAlign:'center'}}><div className="muted">{s.label}</div><div style={{fontSize:'2rem',fontWeight:700}}>{s.value.toFixed(1)}</div><div className="muted">{s.detail}</div></div>)}
  </div>}
  {!games.length&&<p className="muted">No bowl games are scheduled yet.</p>}
  <div className="grid" style={{marginTop:16}}>{[...games].sort(compareBowlGames).map(g=>{
   const pick=picks.get(g.event_id);
   const result=bowlPickResult(g,pick);
   const live=g.status==='IN_PROGRESS';
   const showScore=live||g.status==='FINAL';
   const detail=g.status==='FINAL'?'Final':g.status==='CANCELED'?'Canceled':live?'In progress':formatKickoff(g.kickoff_at);
   const label=pickError?'Your pick unavailable':g.status==='CANCELED'?'No points — canceled':!g.ready?'Awaiting matchup and spread':!pick?'No pick submitted':result.won?'Your pick won · +'+result.earned.toFixed(1)+' pts':result.lost?'Your pick lost':g.status==='FINAL'?'Result pending verification':'Potential +'+result.remaining.toFixed(1)+' pts';
   return <article className="card scoreboard-game" key={g.event_id}>
    <GameDetails contest="bowls" gameId={g.event_id} eventId={g.event_id}>
     <div className="scoreboard-game-header"><div><strong>{g.bowl_name}</strong><div className="muted" style={{fontSize:12}}>Round {g.round_number}</div></div><span className="badge">{live&&<strong style={{color:'#b7f7bf'}}>● LIVE · </strong>}{detail}</span></div>
     <div className="scoreboard-teams">
      {([{id:g.away_team_id,name:g.away_team,score:g.away_score},{id:g.home_team_id,name:g.home_team,score:g.home_score}]).map((team,i)=>{
       const picked=!!pick&&pick===team.id;
       return <div key={i} className={picked?'scoreboard-team is-picked':'scoreboard-team'}><span className="scoreboard-team-name">{picked&&<span aria-label="Your pick">★ </span>}{team.name}</span><strong className="scoreboard-team-score">{showScore?(team.score??'—'):'—'}</strong><span className="scoreboard-team-points">{showPoints(bowlPickValue(g,team.id))}</span></div>;
      })}
     </div>
     <div className="scoreboard-game-footer"><strong className={result.lost?'scoreboard-pick-lost':'scoreboard-pick-status'}>{label}</strong><span>{channels[g.event_id]||'Network TBD'}</span>{locations[g.event_id]&&<span>{locations[g.event_id]}</span>}</div>
    </GameDetails>
   </article>;
  })}</div>
 </main>;
}
