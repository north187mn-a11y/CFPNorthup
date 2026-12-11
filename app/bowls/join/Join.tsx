'use client';
import {useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';
export default function Join({code}:{code:string}){
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[pw,setPw]=useState(''),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[existing,setExisting]=useState(false);
 async function go(e:React.FormEvent){e.preventDefault();setBusy(true);setMsg('');try{
 const s=createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
 let result=existing?await s.auth.signInWithPassword({email,password:pw}):await s.auth.signUp({email,password:pw,options:{data:{full_name:name}}});
 if(result.error)throw result.error;
 if(!result.data.session)throw new Error('Confirm your email, then return to this link and choose Existing account.');
 const res=await fetch('/api/bowls/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,name})});
 const j=await res.json();if(!res.ok)throw new Error(j.error);window.location.href='/bowls';
 }catch(e){setMsg(e instanceof Error?e.message:'Unable to join')}finally{setBusy(false)}}
 return <main className="container narrow"><div className="card"><h1>Join the Bowl Challenge</h1><p>Free, just for fun. Create an account or use an existing account. This will not add you to the Survivor season.</p><form className="form-stack" onSubmit={go}><label>Display name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label><label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" minLength={8} required value={pw} onChange={e=>setPw(e.target.value)}/></label><label style={{display:'flex',gap:8,alignItems:'center'}}><input type="checkbox" style={{width:'auto'}} checked={existing} onChange={e=>setExisting(e.target.checked)}/> I already have an account</label><button disabled={busy||!code}>{busy?'Joining…':'Join Bowl Challenge'}</button></form>{msg&&<p className="error">{msg}</p>}</div></main>
}
