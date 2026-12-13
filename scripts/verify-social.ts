import assert from 'node:assert/strict';
import {shortSchoolName,rivalCaption,resultShare} from '../src/social.ts';
import type {Rankings,RankSchool} from '../src/api.ts';
const own:RankSchool={id:'B000002124',name:'서울가락초등학교',level:'초등학교',province:'서울특별시',district:'송파구',address:'',source_date:'',score:100,hits:10,rank:3};
const rival={...own,id:'other',name:'서울가원초등학교',rank:2};
const ranks:Rankings={school:own,week:'test',groups:[{id:'local-level',rank:3,total:4,score:100,gap:1,leaderboard:[rival],rivals:[]}]};
assert.equal(shortSchoolName(own.name),'가락초');assert.equal(shortSchoolName('구리중학교'),'구리중');assert.equal(shortSchoolName('서울예술고등학교'),'예술고');assert.equal(shortSchoolName('Branksome Hall Asia'),'Branksome Hall Asia');
assert.deepEqual(rivalCaption(rival,ranks),{rankText:'동네 초 · 2위',relation:'바로 앞'});
rival.rank=4;assert.equal(rivalCaption(rival,ranks).relation,'바로 뒤');
rival.rank=1;assert.equal(rivalCaption(rival,ranks).relation,'1등 학교');
rival.rank=3;assert.equal(rivalCaption(rival,ranks).relation,'공동 순위');
const unranked={...rival,rank:null};assert.equal(rivalCaption(unranked,ranks).relation,'첫 기록 대기');
for(const mode of ['help','tease'] as const){const data=resultShare(own,1234,mode,'https://gr-click.vercel.app');const url=new URL(data.url);assert.equal(url.searchParams.get('school'),own.id);assert.equal(url.searchParams.get('invite'),mode);assert(data.text.includes('1,234'));assert(data.text.includes(own.name));assert(!data.url.includes('token'))}
console.log('PASS compact names, truthful rank relations, school invitation links and share text');
