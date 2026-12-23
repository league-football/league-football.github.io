const assert=require('node:assert/strict'),K=require('../league-knockout.js');let n=0;for(const size of [3,5,6,7,8,16]){const t=Array.from({length:size},(_,i)=>'t'+i),r=K.firstRound(t);assert.equal(r.byes+r.entries.filter(x=>!x.bye).length*2,size);assert.equal(r.bracketSize,2**Math.ceil(Math.log2(size)));n+=2;}
assert.throws(()=>K.firstRound(['a','a']),/Invalid/);n++;
const base={home:'a',away:'b',status:'played',official:true,homeScore:1,awayScore:1};
for(const m of [{...base,official:false},{...base,status:'scheduled'},base]){assert.equal(K.winner(m),null);n++}
assert.equal(K.winner({...base,homeScore:2}), 'a');n++;
assert.equal(K.winner({...base,awayScore:2}), 'b');n++;
assert.equal(K.winner({...base,penalties:{home:4,away:3}}),'a');n++;
assert.equal(K.winner({...base,penalties:{home:3,away:4}}),'b');n++;
assert.equal(K.winner({...base,penalties:{home:3,away:3}}),null);n++;
console.log('PASS isolated knockout byes and winner resolution',n,'assertions');