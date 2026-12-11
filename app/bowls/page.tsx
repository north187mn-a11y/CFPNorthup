import {locations,channels} from './locations';
import Link from 'next/link';
import {requireUser} from '@/lib/auth';
import {supabaseAdmin} from '@/lib/supabase';
import {saveBowls} from './actions';
import Refresh from './Refresh';
export default async function Bowls({searchParams}:{searchParams:Promise<{saved?:string}>}){
 const {saved}=await searchParams;
 const {supabase,user}=await requireUser();
 const {data:entry}=await supabase.from('bowl_entrants').select('league_id,season').eq('player_id',user.id).eq('season',2026).maybeSingle();
 if(!entry)return <main className="container"><h1>Bowl Challenge</h1><p>Use the invitation link from the commissioner to join.</p></main>;
 const admin=supabaseAdmin();
 const {data:games,error}=await supabase.from('bowl_games').select('*').eq('league_id',entry.league_id).eq('season',2026).in('round_number',[1,2,3]).lt('kickoff_at','2027-01-03T05:00:00Z').order('kickoff_at');
 if(error||!games)return <main className="container"><h1>Bowl Challenge</h1><p>Unable to load schedule.</p></main>;
 const {data:entrants}=await admin.from('bowl_entrants').select('player_id,display_name').eq('league_id',entry.league_id).eq('season',2026);
 const {data:own}=await supabase.from('bowl_picks').select('event_id,selected_team_id').eq('player_id',user.id);
 const picks:any[]=[];
 for(let start=0;;start+=1000){const {data,error}=await supabase.from('bowl_picks').select('event_id,player_id,selected_team_id').in('event_id',games.map(g=>g.event_id)).order('event_id').order('player_id').range(start,start+999);if(error)break;picks.push(...(data??[]));if(!data||data.length<1000)break;}
 const deadline=new Date(games[0]?.pick_deadline), now=Date.now();
 const score=(g:any,p:any)=>g.status==='FINAL'&&p?.selected_team_id===g.winner_team_id?(p.selected_team_id===g.favorite_team_id?1:1+0.2*Number(g.spread)):0;
 const rows=(entrants??[]).map(e=>({...e,points:games.reduce((sum,g)=>sum+score(g,picks.find(p=>p.event_id===g.event_id&&p.player_id===e.player_id)),0)})).sort((a,b)=>b.points-a.points||a.display_name.localeCompare(b.display_name));
 const fmt=(d:string)=>new Date(d).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 const open=(g:any)=>g.ready&&g.status==='SCHEDULED'&&now<new Date(g.pick_deadline).getTime();
 const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).maybeSingle();
 const {data:invite}=profile?.role==='COMMISSIONER'?await admin.from('bowl_join_links').select('token').eq('league_id',entry.league_id).eq('season',2026).maybeSingle():{data:null};
 return <main className="container"><h1>2026–27 Bowl Challenge</h1><p className="muted">Just for fun · No eliminations · All scores start at zero</p>
 <div className="card"><h2>Three bowl rounds</h2><p>Choose picks for each round and edit until its deadline. Quarterfinal matchups open when the teams and spreads are known. The semifinals and championship are excluded.</p><p>Correct favorite: 1 point. Correct underdog: 1 + 0.2 × spread. Incorrect: 0.</p>{invite&&<p><Link href={'/bowls/join?code='+invite.token}>Quick-add invitation link for family and friends</Link> — copy and share this link.</p>}</div>
 <div className="card"><h2>Leaderboard</h2><Refresh active={now>=deadline.getTime()}/><table><thead><tr><th>Rank</th><th>Player</th><th>Points</th></tr></thead><tbody>{rows.map((r,i)=><tr key={r.player_id}><td>{1+rows.filter(x=>x.points>r.points+0.00001).length}</td><td>{r.display_name}{r.player_id===user.id?' (you)':''}</td><td>{r.points.toFixed(1)}</td></tr>)}</tbody></table></div>
 <h2>My picks & results</h2>{[1,2,3].map(round=>{const roundGames=games.filter(g=>g.round_number===round);if(!roundGames.length)return null;return <form action={saveBowls} key={round} id={'round-'+round}><input type="hidden" name="round" value={round}/><div className="card"><h2>Round {round} — {["Early Bowls & CFP First Round","December 26–29 Bowls","New Year’s Bowls & CFP Quarterfinals"][round-1]}</h2><p>Deadline: {fmt(roundGames[0].pick_deadline)} · {(own??[]).filter(p=>roundGames.some(g=>g.event_id===p.event_id)).length} / {roundGames.length} picks saved.</p>{saved===String(round)&&<p role="status"><strong>Picks saved successfully!</strong></p>}</div>{roundGames.map(g=>{const pick=(own??[]).find(p=>p.event_id===g.event_id);const isOpen=open(g);return <section className="card" key={g.event_id} style={{marginBottom:10}}><strong>{g.bowl_name}</strong>{locations[g.event_id]&&<div style={{marginTop:4,fontSize:"0.95rem"}}>{locations[g.event_id]}</div>}<p className="muted">{fmt(g.kickoff_at)} · <strong>TV: {channels[g.event_id] ?? "TBA"}</strong> · {g.ready?(isOpen?'Open':'Locked'):'Awaiting CFP matchup and spread'}</p>{g.status==='FINAL'&&<p><strong>Final: {g.away_score} – {g.home_score}</strong> · Your points: {score(g,pick).toFixed(1)}</p>}{isOpen?<div className="grid grid-2">{[[g.away_team_id,g.away_team],[g.home_team_id,g.home_team]].map(([id,name])=><label key={id} style={{display:'flex',alignItems:'center',gap:8,padding:8,border:'1px solid #cbd5e1',borderRadius:8}}><input style={{width:'auto'}} type="radio" name={'pick_'+g.event_id} value={id} defaultChecked={pick?.selected_team_id===id} required/><span>{name} ({id===g.favorite_team_id?'1.0':(1+.2*Number(g.spread)).toFixed(1)} pts)</span></label>)}</div>:<p>{g.away_team} vs {g.home_team}{pick&&<> · Your pick: {pick.selected_team_id===g.away_team_id?g.away_team:g.home_team}</>}</p>}{!isOpen&&g.ready&&now>=new Date(g.pick_deadline).getTime()&&<details><summary>Player picks</summary>{picks.filter(p=>p.event_id===g.event_id).map(p=><p key={p.player_id}>{entrants?.find(e=>e.player_id===p.player_id)?.display_name}: {p.selected_team_id===g.away_team_id?g.away_team:g.home_team}</p>)}</details>}</section>})}{roundGames.some(open)&&<button type="submit">Save Round {round} Picks</button>}</form>})}
 </main>;
}

