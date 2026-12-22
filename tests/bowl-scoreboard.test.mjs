import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bowlPickValue,bowlPickResult,bowlScoreboardTotals,compareBowlGames} from '../lib/bowl-scoreboard.ts';

const game=(override={})=>({event_id:'1',bowl_name:'Example Bowl',round_number:1,kickoff_at:'2026-12-22T20:00:00Z',pick_deadline:'2026-12-22T20:00:00Z',away_team:'Example',home_team:'Other',away_team_id:'a',home_team_id:'b',favorite_team_id:'a',spread:7.5,ready:true,status:'SCHEDULED',away_score:null,home_score:null,winner_team_id:null,...override});

test('bowl scoreboard uses the locked values for favorite and underdog',()=>{
 assert.equal(bowlPickValue(game(),'a'),1);
 assert.equal(bowlPickValue(game(),'b'),2.5);
 assert.equal(bowlPickValue(game({ready:false}),'b'),null);
 assert.equal(bowlPickValue(game(),'not-playing'),null);
});
test('only final winners earn points; live or scheduled saved picks retain potential',()=>{
 assert.deepEqual(bowlPickResult(game({status:'FINAL',winner_team_id:'b'}),'b'),{earned:2.5,remaining:0,won:true,lost:false});
 assert.deepEqual(bowlPickResult(game({status:'FINAL',winner_team_id:'a'}),'b'),{earned:0,remaining:0,won:false,lost:true});
 assert.deepEqual(bowlPickResult(game({status:'IN_PROGRESS'}),'b'),{earned:0,remaining:2.5,won:false,lost:false});
 assert.deepEqual(bowlPickResult(game({status:'CANCELED'}),'b'),{earned:0,remaining:0,won:false,lost:false});
});
test('summary excludes unpicked, canceled and unready bowls',()=>{
 const games=[game({status:'FINAL',winner_team_id:'b'}),game({event_id:'2',status:'IN_PROGRESS'}),game({event_id:'3',status:'CANCELED'}),game({event_id:'4',ready:false}),game({event_id:'5'})];
 assert.deepEqual(bowlScoreboardTotals(games,new Map([['1','b'],['2','a'],['3','a'],['4','a']])),{earned:2.5,remaining:1});
});
test('live bowls are first, upcoming by kickoff next, completed last',()=>{
 const games=[game({event_id:'1',status:'FINAL'}),game({event_id:'2',status:'SCHEDULED',kickoff_at:'2026-12-25T00:00:00Z'}),game({event_id:'3',status:'IN_PROGRESS'}),game({event_id:'4'})];
 assert.deepEqual(games.sort(compareBowlGames).map(g=>g.event_id),['3','4','2','1']);
});
test('Scores defaults to postseason for enrolled users and retains survivor view',()=>{
 const page=readFileSync(new URL('../app/scoreboard/page.tsx',import.meta.url),'utf8');
 assert.match(page,/view!=='survivor'/);
 assert.match(page,/from\('bowl_entrants'\)/);
 assert.match(page,/return <BowlScoreboard/);
 assert.match(page,/officialWeekly\?\.points/);
});
test('bowl scoreboard scopes queries to the three contest rounds and its own picks',()=>{
 const page=readFileSync(new URL('../app/scoreboard/BowlScoreboard.tsx',import.meta.url),'utf8');
 assert.match(page,/\.in\('round_number',\[1,2,3\]\)/);
 assert.match(page,/\.lt\('kickoff_at','2027-01-03T05:00:00Z'\)/);
 assert.match(page,/\.eq\('player_id',userId\)/);
});
