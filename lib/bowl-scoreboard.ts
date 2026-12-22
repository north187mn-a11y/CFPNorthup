export type BowlGame = {
 event_id:string;
 bowl_name:string;
 round_number:number;
 kickoff_at:string;
 pick_deadline:string;
 away_team:string;
 home_team:string;
 away_team_id:string|null;
 home_team_id:string|null;
 favorite_team_id:string|null;
 spread:number|string|null;
 ready:boolean;
 status:string;
 away_score:number|null;
 home_score:number|null;
 winner_team_id:string|null;
};

export function bowlPickValue(game:BowlGame, teamId:string|null|undefined):number|null {
 if(!game.ready || !teamId || (teamId!==game.away_team_id && teamId!==game.home_team_id))return null;
 const spread=Number(game.spread);
 if(game.spread===null || !Number.isFinite(spread) || spread<0 || !game.favorite_team_id)return null;
 return teamId===game.favorite_team_id?1:1+0.2*spread;
}

export function bowlPickResult(game:BowlGame,teamId:string|null|undefined) {
 const value=bowlPickValue(game,teamId);
 const won=game.status==='FINAL' && !!teamId && teamId===game.winner_team_id;
 return {
  earned:won?(value??0):0,
  remaining:['SCHEDULED','IN_PROGRESS'].includes(game.status)?value??0:0,
  won,
  lost:game.status==='FINAL' && !!game.winner_team_id && !!teamId && !won
 };
}

export function bowlScoreboardTotals(games:BowlGame[],picks:ReadonlyMap<string,string>) {
 return games.reduce((total,game)=>{
  const result=bowlPickResult(game,picks.get(game.event_id));
  return {earned:total.earned+result.earned,remaining:total.remaining+result.remaining};
 },{earned:0,remaining:0});
}

export function compareBowlGames(a:BowlGame,b:BowlGame) {
 const priority=(game:BowlGame)=>game.status==='IN_PROGRESS'?0:game.status==='SCHEDULED'?1:2;
 return priority(a)-priority(b)||Date.parse(a.kickoff_at)-Date.parse(b.kickoff_at);
}
