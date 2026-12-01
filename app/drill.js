import {scenarios} from './scenarios.js';
export const flagNames={identity:'Changed identity or number',fee:'Upfront fees',secrets:'Requests for private details',channel:'Unusual payment methods',urgency:'Time pressure',link:'Unfamiliar links',reward:'Unlikely rewards',secrecy:'Pressure to keep quiet'};
export const flagTips={
  fee:'Check an unexpected fee against the original order or agreement before paying.',
  secrets:'Codes, PINs and card photos can give another person access to your account.',
  channel:'Gift vouchers and wallet transfers can be difficult to recover once sent.',
  urgency:'Use a separate channel to check a deadline before acting on it.',
  link:'Open the service from a saved address and check the notice there.',
  reward:'Check your entry and the original terms before accepting a reward.',
  secrecy:'Talk it over with someone outside the conversation before acting.',
  identity:'Call the person on the number you already have before saving a replacement.'
};
export const deck=scenarios.map(([category,difficulty,sender,time,source],id)=>{
  let text='';
  const spans=[...source.matchAll(/\[([^\]]+)\]/g)].map(match=>{
    const parts=match[1].split('|'), phrase=parts.at(-1);
    if(text) text+=' ';
    const start=text.length;
    text+=phrase;
    return {start,end:text.length,type:parts.length===2?parts[0]:null};
  });
  return {id,text,sender,time,category,difficulty,spans,scam:category!=='ordinary'};
});

export function newRound(target=null,rng=Math.random) {
  const pattern=[true,false,true,false,true];
  // Shuffle labels while guaranteeing both classes in every five-card round.
  for(let i=pattern.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[pattern[i],pattern[j]]=[pattern[j],pattern[i]];}
  if(target && !pattern[0]) {const first=pattern.indexOf(true);[pattern[0],pattern[first]]=[true,false];}
  return {started:Date.now(),pattern,target,rng,level:1,history:[],tallies:{},current:null};
}
export function draw(round) {
  const used=new Set(round.history.map(h=>h.card.id));
  const candidates=deck.filter(c=>!used.has(c.id)&&c.scam===round.pattern[round.history.length]);
  const targeted=candidates.filter(c=>c.spans.some(s=>s.type===round.target && s.type));
  const pool=targeted.length?targeted:candidates;
  const distance=Math.min(...pool.map(c=>Math.abs(c.difficulty-round.level)));
  const nearest=pool.filter(c=>Math.abs(c.difficulty-round.level)===distance);
  return round.current=nearest[Math.floor(round.rng()*nearest.length)];
}
export function answer(round,decision,selected) {
  const card=round.current;
  const correct=card.scam===decision;
  const hits=[], missed=[], extra=[];
  card.spans.forEach((s,i)=>{
    if(s.type){
      const tally=round.tallies[s.type]??={seen:0,caught:0};
      tally.seen++;
      if(selected.has(i)){hits.push(s);tally.caught++;} else missed.push(s);
    } else if(selected.has(i)) extra.push(s);
  });
  const result={card,decision,correct,hits,missed,extra};
  round.history.push(result);
  if(round.history.length===round.pattern.length) round.finished=Date.now();
  round.level=Math.max(1,Math.min(3,round.level+(correct?1:-1)));
  return result;
}
export function weakest(round) {
  return Object.entries(round.tallies).sort((a,b)=>a[1].caught/a[1].seen-b[1].caught/b[1].seen || b[1].seen-a[1].seen);
}
export const advice = {
  delivery:['Check the tracking number on your original order.','Ask the courier about any fee through its usual app or phone number.'],
  account:['Open your banking app yourself to check the alert.','Call the number on your card before sharing details or moving money.'],
  prize:['Check whether you entered the draw.','Contact the organizer independently before paying a fee or sharing details.'],
  investment:['Pause any transfer, including withdrawal fees.','Discuss the offer with someone independent of the person who sent it.'],
  family:['Call your relative on a number you already know.','If they are unreachable, check with another family member before sending money.'],
  job:['Find the employer through its own directory.','Verify the role before paying for equipment or sending banking details.'],
  tax:['Look up the office on a previous letter or an official directory.','Ask the office to confirm the notice before making a payment.'],
  general:['Pause before replying or opening a link.','Check with the sender using a number or app you already trust.']
};
const topics={delivery:/\b(parcel|delivery|courier|postage|depot|locker|package)\b/i,account:/\b(bank|banking|account|card|quillbank|login|transfer)\b/i,prize:/\b(prize|won|draw|raffle|award|winner)\b/i,investment:/\b(investment|dividend|savings|trading|fund|withdrawal)\b/i,family:/\b(mum|mom|dad|gran|nephew|family|flatmate|borrowed .*phone)\b/i,job:/\b(job|interview|payroll|shift|employer|application|work account)\b/i,tax:/\b(tax|council|permit|rebate|government)\b/i};
export function topic(text) {
  return ['family','job','tax','investment','delivery','prize','account'].find(k=>topics[k].test(text))||'general';
}
