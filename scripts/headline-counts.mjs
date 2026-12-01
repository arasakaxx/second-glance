// Read the reserved rows over stdin. Only aggregate counts leave this process.
import {readFileSync} from 'node:fs';
import {assess} from '../app/check.js';
import {deck} from '../app/drill.js';
import {missedDrillScam} from '../app/evidence.js';

const model=JSON.parse(readFileSync(new URL('../app/data/model.json',import.meta.url)));
const {historical,transactional}=JSON.parse(readFileSync(0,'utf8'));
const outcomes=['Likely scam','Worth a second look','Looks ordinary','Too little supported text to score'];
const rows=[];
let drillMisses=0;
for(const [set,messages] of [
  ['Drill (development)',deck.map(card=>[card.text,card.scam])],
  ['Historical held-out',historical],
  ['Transactional held-out',transactional]
]){
  const counts=[Array(outcomes.length).fill(0),Array(outcomes.length).fill(0)];
  for(const [text,positive] of messages){
    const check=assess(text,model);
    const i=outcomes.indexOf(check.title);
    if(i<0)throw new Error('Unrecognized headline: '+check.title);
    counts[Number(positive)][i]++;
    if(set==='Drill (development)' && missedDrillScam({scam:positive},check))drillMisses++;
  }
  for(const label of [1,0]){
    rows.push({set,label:label?'Scam / positive':'Legitimate',counts:counts[label]});
  }
}
console.log(JSON.stringify({outcomes,rows,drillMisses}));
