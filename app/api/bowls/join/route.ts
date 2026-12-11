import {NextResponse} from 'next/server';
import {supabaseServer} from '@/lib/supabase-server';
import {supabaseAdmin} from '@/lib/supabase';
export async function POST(req:Request){
 const s=await supabaseServer();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in or create an account first.'},{status:401});
 const body=await req.json().catch(()=>({})),code=String(body.code??''),name=String(body.name??'').trim();
 if(!/^[0-9a-f-]{36}$/i.test(code)||!name||name.length>80)return NextResponse.json({error:'Invalid invite or name'},{status:400});
 const a=supabaseAdmin();const {data:link}=await a.from('bowl_join_links').select('league_id,season').eq('token',code).eq('enabled',true).maybeSingle();
 if(!link)return NextResponse.json({error:'Invitation invalid or closed.'},{status:403});
 const {data:existing}=await a.from('bowl_entrants').select('player_id').eq('league_id',link.league_id).eq('season',link.season).eq('player_id',user.id).maybeSingle();
 if(existing)return NextResponse.json({ok:true});
 const {data:games}=await a.from('bowl_games').select('pick_deadline').eq('league_id',link.league_id).eq('season',link.season).order('pick_deadline').limit(1);
 if(!games?.length||Date.now()>=new Date(games[0].pick_deadline).getTime())return NextResponse.json({error:'New entries closed at the first cutoff.'},{status:403});
 const {error:profile}=await a.from('profiles').upsert({id:user.id,full_name:name,email:user.email??null},{onConflict:'id',ignoreDuplicates:true});
 if(profile)return NextResponse.json({error:'Could not create profile'},{status:500});
 const {error}=await a.from('bowl_entrants').insert({...link,player_id:user.id,display_name:name});
 if(error&&error.code!=='23505')return NextResponse.json({error:'Could not join contest'},{status:500});
 return NextResponse.json({ok:true});
}
