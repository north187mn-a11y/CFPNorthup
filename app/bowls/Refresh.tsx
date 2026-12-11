'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
export default function Refresh({active}:{active:boolean}){
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function refresh(){setBusy(true);setError('');try{const r=await fetch('/api/bowls/refresh',{method:'POST'});if(!r.ok)throw new Error('Refresh unavailable');router.refresh()}catch(e){setError('Scores could not refresh. Try again.')}finally{setBusy(false)}}
 useEffect(()=>{if(!active)return;void refresh();const id=setInterval(()=>void refresh(),120000);return()=>clearInterval(id)},[active]);
 return <><button type="button" disabled={busy} onClick={refresh}>{busy?'Refreshing…':'Refresh scores & CFP matchups'}</button>{error&&<p>{error}</p>}</>;
}
