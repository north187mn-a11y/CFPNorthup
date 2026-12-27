import {Fragment} from 'react';
import {requireUser} from '@/lib/auth';
import {supabaseAdmin} from '@/lib/supabase';
import LiveRefresh from '@/app/scoreboard/LiveRefresh';

import Link from 'next/link';
import {bowlScoreboardTotals,type BowlGame} from '@/lib/bowl-scoreboard';

type ServerClient=Awaited<ReturnType<typeof requireUser>>['supabase'];

async function BowlStandings({supabase,userId,leagueId,season}:{supabase:ServerClient;userId:string;leagueId:string|number;season:number}){
 const {data,error}=await supabase.from('bowl_games').select('event_id,bowl_name,round_number,kickoff_at,pick_deadline,away_team,home_team,away_team_id,home_team_id,favorite_team_id,spread,ready,status,away_score,home_score,winner_team_id').eq('league_id',leagueId).eq('season',season).in('round_number',[1,2,3]).lt('kickoff_at','2027-01-03T05:00:00Z').order('kickoff_at');
 const games:BowlGame[]=data??[];
 // Scores use the same locked point values as the bowl scoreboard.
 // Only finalized games are needed; never query unrevealed upcoming picks.
 const finals=games.filter(g=>g.status==='FINAL'&&g.ready&&g.winner_team_id);
 const admin=supabaseAdmin();
 const {data:entrants,error:entrantError}=await admin.from('bowl_entrants').select('player_id,display_name').eq('league_id',leagueId).eq('season',season).order('player_id');
 const picks=new Map<string,Map<string,string>>();
 let pickError=false;
 if(!error&&!entrantError&&finals.length){
  for(let start=0;;start+=1000){
   const {data:page,error:e}=await supabase.from('bowl_picks').select('event_id,player_id,selected_team_id').in('event_id',finals.map(g=>g.event_id)).order('event_id').order('player_id').range(start,start+999);
   if(e||!page){pickError=true;break;}
   for(const p of page){
    if(!picks.has(p.player_id))picks.set(p.player_id,new Map());
    picks.get(p.player_id)!.set(String(p.event_id),String(p.selected_team_id));
   }
   if(page.length<1000)break;
  }
 }
 const rounds=[1,2,3];
 const rows=(entrants??[]).map(e=>{
  const own=picks.get(e.player_id)??new Map<string,string>();
  const scores=rounds.map(round=>bowlScoreboardTotals(finals.filter(g=>g.round_number===round),own).earned);
  return {...e,scores,total:scores.reduce((sum,points)=>sum+points,0)};
 }).sort((a,b)=>Math.abs(b.total-a.total)>0.00001?b.total-a.total:a.display_name.localeCompare(b.display_name));
 const unavailable=!!error||!data||!!entrantError||!entrants||pickError;
 return <main className="container">
  <h1>2026–27 Bowl Standings</h1>
  <p className="muted">Overall points from completed bowl games · No eliminations</p>
  <p><Link href="/bowls">Bowl picks</Link> · <Link href="/scoreboard">Bowl scoreboard</Link> · <Link href="/archive">Regular-season archive</Link></p>
  {games.some(g=>g.status!=='FINAL'&&g.status!=='CANCELED')&&<LiveRefresh contest="bowls"/>}
  {unavailable?<p role="alert">Bowl standings could not be loaded. Please refresh to try again.</p>:
   <div className="card" style={{overflowX:'auto'}}>
    <h2>Overall Standings</h2>
    <p className="muted">{finals.length} of {games.length} bowls scored. Equal totals share the same rank.</p>
    {!games.length?<p className="muted">No bowl games are scheduled yet.</p>:!rows.length?<p className="muted">No bowl entrants yet.</p>:
     <table><thead><tr><th>Rank</th><th>Player</th><th>Total</th>{rounds.map(round=><th key={round}>R{round}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.player_id}><td>{1+rows.filter(other=>other.total>r.total+0.00001).length}</td><td style={{whiteSpace:'nowrap'}}>{r.display_name}{r.player_id===userId?' (you)':''}</td><td><strong>{r.total.toFixed(1)}</strong></td>{r.scores.map((points,i)=><td key={i}>{points.toFixed(1)}</td>)}</tr>)}</tbody>
     </table>}
   </div>}
 </main>;
}

export default async function Standings({searchParams}:{searchParams:Promise<{projected?:string;view?:string}>}){
 const params=await searchParams;
 const {supabase,user}=await requireUser();
 if(params.view!=='survivor'){
  const {data:entry,error}=await supabase.from('bowl_entrants').select('league_id,season').eq('player_id',user.id).eq('season',2026).maybeSingle();
  if(entry)return <BowlStandings supabase={supabase} userId={user.id} leagueId={entry.league_id} season={entry.season}/>;
  if(error)return <main className="container"><h1>Bowl Standings</h1><p role="alert">Unable to load Bowl Challenge membership. Please try again.</p></main>;
 }
 const {data:m}=await supabase.from('league_members').select('league_id').eq('user_id',user.id).limit(1).single();
 if(params.view!=='survivor'){
  const {data:archive,error}=m?await supabase.from('season_archives').select('season').eq('league_id',m.league_id).eq('season',2026).maybeSingle():{data:null,error:null};
  if(error)return <main className="container"><h1>Bowl Standings</h1><p role="alert">Unable to load season information. Please try again.</p></main>;
  if(archive||!m)return <main className="container"><h1>Bowl Standings</h1><p>Use the Bowl Challenge invitation from the commissioner to join and see the standings.</p><p><Link href="/bowls">Bowl Challenge</Link> · <Link href="/archive">Regular-season archive</Link></p></main>;
 }
 if(!m)return <main className="container"><h1>Standings</h1><p className="muted">You are not attached to a league.</p></main>;

 const {data:weeks}=await supabase.from('weeks').select('id,week_number,status,pick_deadline').eq('league_id',m.league_id).order('week_number');
 const {data:members}=await supabase.from('league_members').select('user_id,status').eq('league_id',m.league_id);
 // Read raw picks server-side only to calculate the standings shown below.
 const scoringClient=supabaseAdmin();
 const weekIds=(weeks??[]).map((w:any)=>w.id);
 const {data:liveScores}=weekIds.length?await supabase.from('weekly_scores').select('week_id,player_id,points').in('week_id',weekIds):{data:[] as any[]};
 const ids=(members??[]).map((x:any)=>x.user_id);
 const {data:profiles}=ids.length?await supabase.from('profiles').select('id,full_name,role').in('id',ids):{data:[] as any[]};

 const {data:historicalPlayers}=await supabase.from('historical_players').select('id,user_id,display_name').eq('league_id',m.league_id).order('display_name');
 const historicalIds=(historicalPlayers??[]).map((p:any)=>p.id);
 const {data:historicalScores}=historicalIds.length&&weekIds.length?await supabase.from('historical_week_scores').select('week_id,historical_player_id,points').in('historical_player_id',historicalIds).in('week_id',weekIds):{data:[] as any[]};
 const week5=(weeks??[]).find((w:any)=>w.week_number===5);
 const {data:week5Games}=week5?await supabase.from('games').select('game_number,away_team,home_team,favorite_team_name,favorite_points,underdog_points,status,away_score,home_score').eq('week_id',week5.id):{data:[] as any[]};
 const {data:week5HistoricalPicks}=week5&&historicalIds.length?await scoringClient.from('historical_picks').select('historical_player_id,game_number,selected_team_name').eq('week_id',week5.id).in('historical_player_id',historicalIds):{data:[] as any[]};

 const importedWeek5Score=(hpId:number)=>{
  return (week5HistoricalPicks??[]).filter((p:any)=>p.historical_player_id===hpId).reduce((sum:number,p:any)=>{
   const g=(week5Games??[]).find((x:any)=>x.game_number===p.game_number);
   if(!g||g.status!=='FINAL'||g.away_score===g.home_score)return sum;
   const winner=g.away_score>g.home_score?g.away_team:g.home_team;
   if(p.selected_team_name!==winner)return sum;
   return sum+Number(p.selected_team_name===g.favorite_team_name?g.favorite_points:g.underdog_points);
  },0);
 };

 const rankingWeek=[...(weeks??[])].reverse().find((w:any)=>['OPEN','LOCKED','SCORING','COMPLETE'].includes(w.status));
 const projectionAvailable=!!rankingWeek?.pick_deadline&&Date.now()>=new Date(rankingWeek.pick_deadline).getTime();
 const projected=projectionAvailable&&params.projected==='1'&&!!rankingWeek&&rankingWeek.status!=='COMPLETE';
 const {data:projectionGames,error:gamesError}=projected?await supabase.from('games').select('id,game_number,away_team_id,home_team_id,away_team,home_team,favorite_team_name,favorite_points,underdog_points,status,away_score,home_score,commissioner_override,override_winner_team_id').eq('week_id',rankingWeek!.id):{data:[],error:null};
 const projectionGameIds=(projectionGames??[]).map((g:any)=>g.id);
 const {data:projectionPicks,error:picksError}=projected&&projectionGameIds.length?await scoringClient.from('picks').select('player_id,game_id,selected_team_id').eq('week_id',rankingWeek!.id).in('game_id',projectionGameIds):{data:[],error:null};
 const {data:projectionHistoricalPicks,error:historicalPicksError}=projected&&historicalIds.length?await scoringClient.from('historical_picks').select('historical_player_id,game_number,selected_team_name').eq('week_id',rankingWeek!.id).in('historical_player_id',historicalIds):{data:[],error:null};
 const projectionReady=projected&&!gamesError&&!picksError&&!historicalPicksError&&projectionGameIds.length>0;
 const projectedPoints=(hp:any)=>(projectionGames??[]).reduce((sum:number,g:any)=>{
  if(!['FINAL','IN_PROGRESS'].includes(g.status))return sum;
  if(!(g.status==='FINAL'&&g.commissioner_override&&g.override_winner_team_id)&&(g.away_score==null||g.home_score==null||Number(g.away_score)===Number(g.home_score)))return sum;
  const awayWins=g.status==='FINAL'&&g.commissioner_override&&g.override_winner_team_id?g.override_winner_team_id===g.away_team_id:Number(g.away_score)>Number(g.home_score);
  const winner=awayWins?g.away_team:g.home_team;
  const winnerId=awayWins?g.away_team_id:g.home_team_id;
  const livePick=hp.user_id?(projectionPicks??[]).find((p:any)=>p.player_id===hp.user_id&&p.game_id===g.id):undefined;
  const historicalPick=(projectionHistoricalPicks??[]).find((p:any)=>p.historical_player_id===hp.historical_id&&p.game_number===g.game_number);
  const won=livePick?livePick.selected_team_id===winnerId:historicalPick?.selected_team_name===winner;
  return sum+(won?Number(winner===g.favorite_team_name?g.favorite_points:g.underdog_points):0);
 },0);
 const rankByWeek=!!rankingWeek&&rankingWeek.week_number>=8;
 const officialRows=(historicalPlayers??[]).map((hp:any)=>{
  const member=hp.user_id?(members??[]).find((x:any)=>x.user_id===hp.user_id):undefined;
  const profile=hp.user_id?(profiles??[]).find((p:any)=>p.id===hp.user_id):undefined;
  const ps=(weeks??[]).map((w:any)=>{
   if(w.week_number===5){
    if(hp.user_id){
     const live=(liveScores??[]).find((s:any)=>s.player_id===hp.user_id&&s.week_id===w.id);
     return {week_id:w.id,week_number:w.week_number,points:Number(live?.points??0)};
    }
    return {week_id:w.id,week_number:w.week_number,points:importedWeek5Score(hp.id)};
   }
   const historical=(historicalScores??[]).find((s:any)=>s.historical_player_id===hp.id&&s.week_id===w.id);
   const live=hp.user_id?(liveScores??[]).find((s:any)=>s.player_id===hp.user_id&&s.week_id===w.id):undefined;
   const source=historical??live;
   return source?{week_id:w.id,week_number:w.week_number,points:Number(source.points)}:null;
  }).filter(Boolean) as {week_id:number,week_number:number,points:number}[];
  return {user_id:hp.user_id,historical_id:hp.id,status:member?.status??'ACTIVE',name:profile?.full_name??hp.display_name,ytd:ps.reduce((a:number,s:any)=>a+s.points,0),ps};
 }).sort((a:any,b:any)=>{
  const weeklyDifference=rankByWeek
   ?(b.ps.find((s:any)=>s.week_id===rankingWeek.id)?.points??0)-(a.ps.find((s:any)=>s.week_id===rankingWeek.id)?.points??0)
   :0;
  return weeklyDifference||b.ytd-a.ytd||a.name.localeCompare(b.name);
 });

 // Substitute the current week only; never persist simulated scores.
 const rows=projectionReady?officialRows.map((r:any)=>{
  const points=projectedPoints(r);
  const previous=r.ps.find((p:any)=>p.week_id===rankingWeek!.id)?.points??0;
  return {...r,ytd:r.ytd-previous+points,ps:[...r.ps.filter((p:any)=>p.week_id!==rankingWeek!.id),{week_id:rankingWeek!.id,week_number:rankingWeek!.week_number,points}]};
 }).sort((a:any,b:any)=>{
  const weeklyDifference=rankByWeek?(b.ps.find((p:any)=>p.week_id===rankingWeek!.id)?.points??0)-(a.ps.find((p:any)=>p.week_id===rankingWeek!.id)?.points??0):0;
  return weeklyDifference||b.ytd-a.ytd||a.name.localeCompare(b.name);
 }):officialRows;

 const overallRows=[...rows].sort((a:any,b:any)=>b.ytd-a.ytd||a.name.localeCompare(b.name));

 const completed=(weeks??[]).filter((w:any)=>w.status==='COMPLETE');
 const lastWeek=completed.length?completed[completed.length-1]:null;
 const postCut=!!lastWeek&&lastWeek.week_number>=7;
 const {data:eliminations}=postCut?await supabase.from('eliminations').select('player_id').eq('league_id',m.league_id).eq('week_id',lastWeek.id):{data:[] as any[]};
 const eliminatedIds=(eliminations??[]).map((e:any)=>e.player_id);
 const survivorResults=postCut?[...officialRows].sort((a:any,b:any)=>{
   const aw=a.ps.find((p:any)=>p.week_id===lastWeek.id)?.points??0,bw=b.ps.find((p:any)=>p.week_id===lastWeek.id)?.points??0;
   return lastWeek.week_number===7?b.ytd-a.ytd:(bw-aw)||(b.ytd-a.ytd);
 }):[];


 const cutCount=rankingWeek&&rankingWeek.week_number>=8&&rankingWeek.week_number<=13
  ?(rankingWeek.week_number<=11?2:1):0;
 const cutFinal=rankingWeek?.status==='COMPLETE';
 const finalCutIds=cutFinal&&lastWeek?.id===rankingWeek?.id?eliminatedIds:[];
 // Include this week's eliminated players in final results, but exclude earlier cuts.
 const activeStandings=rows.filter((r:any)=>['ACTIVE','FINALIST','CHAMPION'].includes(r.status)||(r.user_id&&finalCutIds.includes(r.user_id)));
 const cutIndex=Math.max(0,activeStandings.length-cutCount);
 const cutBoundary=activeStandings[cutIndex];
 const weeklyPoints=(r:any)=>r.ps.find((p:any)=>p.week_id===rankingWeek?.id)?.points??0;
 const cutTied=!cutFinal&&cutIndex>0&&!!cutBoundary
  &&weeklyPoints(activeStandings[cutIndex-1])===weeklyPoints(cutBoundary)
  &&activeStandings[cutIndex-1].ytd===cutBoundary.ytd;
 const belowCut=(r:any,i:number)=>cutFinal
  ?!!r.user_id&&finalCutIds.includes(r.user_id)
  :i>=cutIndex||cutTied&&weeklyPoints(r)===weeklyPoints(cutBoundary)&&r.ytd===cutBoundary.ytd;
 const firstBelowCut=activeStandings.findIndex(belowCut);
 // Players cut this week competed as survivors; consolation starts the next week.
 const consolationStandings=rows.filter((r:any)=>r.status==='ELIMINATED'&&!(r.user_id&&finalCutIds.includes(r.user_id)))
  .sort((a:any,b:any)=>weeklyPoints(b)-weeklyPoints(a)||b.ytd-a.ytd||a.name.localeCompare(b.name));
 const consolationLead=consolationStandings.length?weeklyPoints(consolationStandings[0]):null;
 const isConsolationLeader=(r:any)=>consolationLead!==null&&Math.abs(weeklyPoints(r)-consolationLead)<0.000001;
 const consolationLeaderCount=consolationStandings.filter(isConsolationLeader).length;
 const leaderLabel=projectionReady?'Projected Weekly Leader':cutFinal?'Weekly Winner':'Weekly Leader';


 return <main className="container"><h1>Standings</h1><p className="muted">Season totals and weekly scores.</p>
 {projectionAvailable&&rankingWeek&&rankingWeek.status!=='COMPLETE'&&<LiveRefresh weekId={rankingWeek.id}/>}
 {projectionAvailable&&rankingWeek&&rankingWeek.status!=='COMPLETE'&&<div className="card" style={{marginBottom:16}}>
  <form action="/standings" method="get">
   <input type="hidden" name="view" value="survivor"/>
   <button type="submit" role="switch" aria-checked={projected} name="projected" value={projected?'0':'1'} aria-describedby="projection-note">
    Show projected standings: {projected?'ON':'OFF'}
   </button>
  </form>
  <p id="projection-note" className="muted">{projectionReady?'UNOFFICIAL — ':''}Treats current game leaders as winners. Tied and unstarted games are unscored. Official results and eliminations are unchanged.</p>
  {projected&&!projectionReady&&<p role="alert">Projected scores could not be loaded. Showing official standings. Please refresh to try again.</p>}
 </div>}
 {projectionReady&&<p role="status"><strong>Unofficial projected standings — Week {rankingWeek!.week_number}</strong>. Weekly scores, YTD totals, rankings, and the cut line below assume current leaders win.</p>}

 {rankingWeek&&rankingWeek.week_number>=8&&(activeStandings.length>0||consolationStandings.length>0)&&<div className="card" style={{overflowX:'auto',marginBottom:16}}>
  <h2>Week {rankingWeek.week_number} Standings</h2>
  <p className="muted">Survivors and consolation players are ranked separately by weekly score. Survivor ties use YTD.{cutCount>0&&<> {cutFinal?'Final cut':'Projected cut'}: {cutCount} {cutCount===1?'player':'players'}.</>}</p>
  {cutTied&&<p role="status">Tie at the cut line: weekly score and YTD are equal. The highlighted tied players need a tiebreaker before the cut is final.</p>}
  <table><thead><tr><th>Rank</th><th>Player</th><th>Week {rankingWeek.week_number}</th><th>YTD</th><th>Status</th></tr></thead>
   <tbody><tr><th colSpan={5} scope="rowgroup" style={{textAlign:'left'}}>Survivor Competition</th></tr>{activeStandings.map((r:any,i:number)=>{
    const atRisk=cutCount>0&&belowCut(r,i);
    return <Fragment key={r.historical_id}>
     {cutCount>0&&i===firstBelowCut&&<tr><td colSpan={5} style={{borderTop:'3px solid #b91c1c',color:'#991b1b',fontWeight:700}}>{cutFinal?'Final cut':cutTied?'Projected cut — tied at boundary':'Projected cut'}</td></tr>}
     <tr style={atRisk?{backgroundColor:'#fef2f2',color:'#991b1b'}:undefined}>
      <td>{i+1}</td><td>{r.name}</td><td><strong>{weeklyPoints(r).toFixed(1)}</strong></td><td>{r.ytd.toFixed(1)}</td>
      <td>{cutCount===0?r.status:atRisk?(cutFinal?'ELIMINATED':cutTied&&weeklyPoints(r)===weeklyPoints(cutBoundary)&&r.ytd===cutBoundary.ytd?'Tied at cut':'Currently below cut'):(cutFinal?'SAFE':'Currently above cut')}</td>
     </tr>
    </Fragment>;
   })}</tbody>
   {consolationStandings.length>0&&<tbody>
    <tr><th colSpan={5} scope="colgroup" style={{borderTop:'4px solid #64748b',paddingTop:20,textAlign:'left'}}>
     Consolation — Previously Eliminated Players
     <div className="muted" style={{fontWeight:400}}>Separate weekly competition. Gold highlights the {consolationLeaderCount>1?'tied leaders':'leader'}.</div>
    </th></tr>
    {consolationStandings.map((r:any)=>{
     const leader=isConsolationLeader(r);
     const rank=1+consolationStandings.filter((p:any)=>weeklyPoints(p)>weeklyPoints(r)+0.000001).length;
     return <tr key={r.historical_id} style={leader?{backgroundColor:'#fef3c7',color:'#78350f'}:undefined}>
      <td>{rank}</td><td>{r.name}</td><td><strong>{weeklyPoints(r).toFixed(1)}</strong></td><td>{r.ytd.toFixed(1)}</td>
      <td>{leader?<strong>{consolationLeaderCount>1?'Tied — ':''}{leaderLabel}</strong>:'Consolation'}</td>
     </tr>;
    })}
   </tbody>}
  </table>
 </div>}

 <details open={!rankByWeek} style={{marginTop:16}}><summary>Season totals and previous results</summary>
 <div className="card" style={{overflowX:'auto'}}><h2>Overall Standings</h2><p className="muted">Ranked by YTD score.</p>{overallRows.length?<table><thead><tr><th style={{width:1,whiteSpace:'nowrap'}}></th><th style={{whiteSpace:'nowrap',minWidth:'max-content'}}>Player</th><th>YTD</th>{[...(weeks??[])].reverse().map((w:any)=><th key={w.id}>W{w.week_number}</th>)}<th>Survivor Status</th></tr></thead><tbody>{overallRows.map((r:any,i:number)=><tr key={r.historical_id}><td style={{width:1,whiteSpace:'nowrap'}}>{i+1}</td><td style={{whiteSpace:'nowrap',minWidth:'max-content'}}>{r.name}</td><td><strong>{r.ytd.toFixed(1)}</strong></td>{[...(weeks??[])].reverse().map((w:any)=><td key={w.id}>{(r.ps.find((s:any)=>s.week_id===w.id)?.points??0).toFixed(1)}</td>)}<td>{r.status}</td></tr>)}</tbody></table>:<p className="muted">Standings will appear when league scores are loaded.</p>}</div>

 {postCut&&<><div className="card" style={{marginTop:16,overflowX:'auto'}}><h2>Week {lastWeek.week_number} Survivor Results</h2><p className="muted">{lastWeek.week_number===7?'Cut based on YTD score.':'Cut based on weekly score, with YTD as the tiebreaker.'}</p><table><thead><tr><th>Rank</th><th>Player</th><th>Week {lastWeek.week_number}</th><th>YTD</th><th>Result</th></tr></thead><tbody>{survivorResults.map((r:any,i:number)=><tr key={r.historical_id}><td>{i+1}</td><td>{r.name}</td><td>{r.ps.find((p:any)=>p.week_id===lastWeek.id)?.points??'—'}</td><td>{r.ytd.toFixed(1)}</td><td><strong>{r.user_id&&eliminatedIds.includes(r.user_id)?'ELIMINATED':'SAFE'}</strong></td></tr>)}</tbody></table></div>
 </>}
 </details>
 </main>;
}