import Join from './Join';
export default async function JoinPage({searchParams}:{searchParams:Promise<{code?:string}>}){const {code}=await searchParams;return <Join code={code??''}/>;}
