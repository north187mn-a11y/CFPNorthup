'use server';
import {requireUser} from '@/lib/auth';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
export async function saveBowls(form:FormData){
 const {supabase,user}=await requireUser();
 const {data:entry}=await supabase.from('bowl_entrants').select('league_id,season').eq('player_id',user.id).eq('season',2026).maybeSingle();
 if(!entry)throw new Error('Join the Bowl Challenge first.');
 const round=Number(form.get('round'));
 if(![1,2,3].includes(round))throw new Error('Invalid round');
 const {data:games,error}=await supabase.from('bowl_games').select('*').eq('league_id',entry.league_id).eq('season',entry.season).eq('round_number',round).lt('kickoff_at','2027-01-03T05:00:00Z');
 if(error||!games)throw new Error('Could not load games');
 const open=games.filter(g=>g.ready&&g.status==='SCHEDULED'&&Date.now()<new Date(g.pick_deadline).getTime());
 const rows=open.map(g=>{
  const selected=String(form.get('pick_'+g.event_id)??'');
  if(![g.away_team_id,g.home_team_id].includes(selected))throw new Error('Select a winner for every available game in this round.');
  return {event_id:g.event_id,player_id:user.id,selected_team_id:selected,submitted_at:new Date().toISOString()};
 });
 if(!rows.length)throw new Error('No open picks to save');
 const {error:e}=await supabase.from('bowl_picks').upsert(rows,{onConflict:'event_id,player_id'});
 if(e)throw new Error('Could not save picks: '+e.message);
 revalidatePath('/bowls');
 redirect('/bowls?saved='+round+'#round-'+round);
}
