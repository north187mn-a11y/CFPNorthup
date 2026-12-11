import Link from 'next/link';
import {requireUser} from '@/lib/auth';
export default async function Archive(){
 const {supabase}=await requireUser();
 const {data:a,error}=await supabase.from('season_archives').select('season,archived_at,snapshot').eq('season',2026).maybeSingle();
 if(error||!a)return <main className="container"><h1>Season archive</h1><p>Available to members of the original Survivor league.</p><Link href="/bowls">Bowl Challenge</Link></main>;
 const s=a.snapshot, weeks=s.weeks as any[];
 const rows=(s.players as any[]).map(p=>{
  const scores=weeks.map(w=>{
   const live=s.weekly_scores.find((x:any)=>x.week_id===w.id&&x.player_id===p.user_id);
   const past=s.historical_scores.find((x:any)=>x.week_id===w.id&&x.historical_player_id===p.id);
   return Number((w.week_number===5&&p.user_id?live:past??live)?.points??0);
  });
  return {...p,scores,total:scores.reduce((a:number,b:number)=>a+b,0)};
 });
 const overall=[...rows].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
 const finalists=rows.filter(r=>['ACTIVE','FINALIST','CHAMPION'].includes(r.status)).sort((a,b)=>b.scores.at(-1)-a.scores.at(-1)||b.total-a.total);
 const eliminated=rows.filter(r=>r.status==='ELIMINATED').sort((a,b)=>b.scores.at(-1)-a.scores.at(-1)||b.total-a.total);
 return <main className="container"><h1>2026 Survivor Archive</h1><p className="muted">Final, read-only season results · {weeks.length} weeks · {s.games.length} games</p>
 <div className="grid grid-2">
 <div className="card"><h2>Survivor Champion</h2><strong>{finalists[0]?.name}</strong><p>{finalists[0]?.scores.at(-1)?.toFixed(1)} final-week points</p></div>
 <div className="card"><h2>Total Points Champion</h2><strong>{overall[0]?.name}</strong><p>{overall[0]?.total.toFixed(1)} season points</p></div>
 </div>
 <div className="card" style={{overflowX:'auto'}}><h2>Survivor Final</h2><table><thead><tr><th>Place</th><th>Player</th><th>Week 14</th><th>YTD</th></tr></thead><tbody>{finalists.map((r,i)=><tr key={r.id}><td>{i+1}</td><td>{r.name}</td><td>{r.scores.at(-1).toFixed(1)}</td><td>{r.total.toFixed(1)}</td></tr>)}</tbody></table><p>Final-week consolation: {eliminated[0]?.name} ({eliminated[0]?.scores.at(-1).toFixed(1)})</p></div>
 <div className="card" style={{overflowX:'auto'}}><h2>Season standings</h2><table><thead><tr><th>#</th><th>Player</th><th>Total</th>{weeks.map(w=><th key={w.id}>W{w.week_number}</th>)}</tr></thead><tbody>{overall.map((r,i)=><tr key={r.id}><td>{i+1}</td><td>{r.name}</td><td><strong>{r.total.toFixed(1)}</strong></td>{r.scores.map((p:number,i:number)=><td key={i}>{p.toFixed(1)}</td>)}</tr>)}</tbody></table></div>
 <div className="card"><h2>Weekly results and picks</h2>{weeks.map(w=><details key={w.id}><summary>Week {w.week_number}</summary><div style={{overflowX:'auto'}}><table><thead><tr><th>Player</th><th>Points</th>{s.games.filter((g:any)=>g.week_id===w.id).map((g:any)=><th key={g.id}>{g.away_team} / {g.home_team}<div>{g.away_score}–{g.home_score}</div></th>)}</tr></thead><tbody>{[...rows].sort((a,b)=>b.scores[w.week_number-1]-a.scores[w.week_number-1]).map(r=><tr key={r.id}><td>{r.name}{s.eliminations.some((e:any)=>e.week_id===w.id&&e.player_id===r.user_id)?' (eliminated)':''}</td><td>{r.scores[w.week_number-1].toFixed(1)}</td>{s.games.filter((g:any)=>g.week_id===w.id).map((g:any)=>{const live=s.picks.find((p:any)=>p.game_id===g.id&&p.player_id===r.user_id);const past=s.historical_picks.find((p:any)=>p.week_id===w.id&&p.game_number===g.game_number&&p.historical_player_id===r.id);const pick=live??past;return <td key={g.id}>{pick?.selected_team_name??'—'}{pick&&<div>{Number(pick.points??0).toFixed(1)} pt</div>}</td>})}</tr>)}</tbody></table></div></details>)}</div>
 </main>;
}
