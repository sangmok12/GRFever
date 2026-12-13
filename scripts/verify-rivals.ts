import assert from 'node:assert/strict';
import {selectRivals} from '../src/rivals.ts';
import type {Rankings, RankSchool} from '../src/api.ts';
const school=(id:string,rank:number|null=1,score=100):RankSchool=>({id,name:id,rank,score,hits:0,province:'서울특별시',district:'송파구',level:'초등학교',address:'',source_date:''});
const own=school('ours');
function ranks(lists:RankSchool[][]):Rankings{return {school:own,week:'2026-12-07',groups:['local-level','local-all','national-level','national-all'].map((id,i)=>({id,rank:1,total:20,score:100,gap:0,leaderboard:lists[i]??[],rivals:[school('wrong-nearby-score')]}))}}
const ids=(r:Rankings)=>selectRivals(r,'ours').map(s=>s.id);
// Rank order, own-school exclusion, four-slot cap, and score-neighbor independence.
assert.deepEqual(ids(ranks([[school('b',2),own,school('d',4),school('a',1),school('c',3),school('e',5)],[school('later')]])),['a','b','c','d']);
// Fill remaining slots from each tier, without repeating schools across groups.
assert.deepEqual(ids(ranks([[own,school('a')],[school('a'),school('b')],[school('a'),school('c')],[school('b'),school('c'),school('d')]])),['a','b','c','d']);
assert.deepEqual(ids(ranks([[],[],[school('national-level')],[school('national-level'),school('national-all')]])),['national-level','national-all']);
// Recorded ranks precede unranked schools; tied ranks are retained.
const tied=ranks([[school('unranked',null,0),school('tie-b',1),school('tie-a',1),school('third',3)]]);
assert.deepEqual(ids(tied),['tie-a','tie-b','third']);
assert.deepEqual(selectRivals(tied,'new-school'),[]);
assert.deepEqual(selectRivals(null,'ours'),[]);
assert.deepEqual(ids(ranks([[own],[],[],[]])),[]);
console.log('PASS rival priority, ranked order, fallback, ties, deduplication, school switch');

assert.deepEqual(ids(ranks([[school('zero',null,0),school('local')],[school('zero2',null,0),school('local'),school('other-level')],[school('country-level')],[school('country-all')]])),['local','other-level','country-level','country-all']);
