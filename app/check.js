import {analyze} from './model.js';
import {inspectLinks} from './links.js';
import {advice,topic} from './drill.js';

export const examples=[
  ['Delivery fee','package','peach','Mossparcel: your parcel is on hold. Pay the delivery fee today at mossparcel.desk-fern.example to release it.'],
  ['Account lock','landmark','blue','Quillbank: your account is locked. Verify your billing details at quil1bank-help.example to restore access.'],
  ['Prize draw','ticket','gold','Congratulations! You won a free cash prize. Claim your reward today at shortleaf.example/win. A fee is required.'],
  ['Family number','phone','mint','Hi mum, I dropped my phone in the toilet. This is my new number. Can you text me back when you see this? x'],
  ['Appointment','calendar-days','blue','Reminder: your dentist appointment is on Thursday at 3:30pm. Reply C to confirm.'],
  ['Everyday text','coffee','peach','Hi Gran, I left the blue cup by the kettle. Shall I come over after lunch?']
];

const reasons={
  payment:'Paying on the strength of a text can send money to the wrong person.',
  details:'Sharing private details or device access can let someone use your identity or account.',
  link:'The sender wants you to complete an action at a supplied address.',
  pressure:'A deadline or threat can rush you past an independent check.',
  secrecy:'Being asked to keep quiet makes it harder to check the story.',
  family:'The sender claims a familiar identity or gives a reason to trust a different phone.',
  boss:'A claimed work relationship can make an unusual instruction feel routine.',
  move:'Switching apps takes the conversation away from the original contact.'
};
// Match within a clause. Bounded modifiers allow amounts, recipients and named
// fees without letting a verb in one sentence turn another into an instruction.
const rx=String.raw;
const amount=rx`(?:(?:[$£€₹]|(?:GBP|USD|EUR|CAD|AUD)\s*)\s*\d[\d,]*(?:\.\d+)?|\d[\d,.]*\s*(?:pounds?|dollars?|euros?|bucks|quid|GBP|USD|EUR))`;
const money=rx`(?:fees?|tax(?:es)?|charges?|deposits?|fines?|postage|tolls?|fares?|bills?|lev(?:y|ies)|balances?|funds|cash|money|payments?|credits?|bitcoin|crypto(?:currency)?|coins?|vouchers?|gift[ -]?cards?)`;
const directAmount=rx`(?:send|pay|transfer|wire)(?:\s+(?:me|us|them|him|her))?\s+\d[\d,.]*(?=[?!]|\s*(?:please|today|now|back|to (?:my|this|the) account)\b|$)`;
const word=rx`[\w’'-]+`;
const between=(n)=>rx`(?:\s+${word}){0,${n}}?\s+`;
const paymentVerb=rx`(?:pay|send|settle|transfer|wire|top[ -]?up|remit|move|cover|buy|purchase|order)`;
const requestPattern=source=>new RegExp(rx`(?<!\w)(?:${source})(?!\w)`,'gi');
const obligation=rx`(?:outstanding|unpaid|overdue)`;
const debtGap=rx`(?:\s+${word}){0,5}?(?:\s*[:–—-]\s*|\s+)`;
const debt=requestPattern(rx`(?:${amount}|${money})${debtGap}${obligation}|${obligation}${debtGap}(?:${amount}|${money})`);
const telephone=/(?<!\w)(?:\+?\d[ ().-]*){6,14}\d(?!\w)/;
const privateDetail=rx`(?:codes?|pass(?:word|code)s?|PINs?|(?:card|billing|bank(?:ing)?)\s+(?:details|numbers?|info(?:rmation)?|photos?)|(?:six|\d)[ -]digits?|(?:photos?|pictures?|scans?|cop(?:y|ies)|images?|front|back|reverse)${between(5)}(?:cards?|IDs?|passports?|licen[sc]es?|documents?|vouchers?)|(?:ID|identity) documents?|passports?|CVVs?|CVCs?|remote (?:access|control)|screen[ -]?sharing|access to (?:your|the) (?:computer|device|screen|desktop))`;
const rules=[
  ['payment',requestPattern(directAmount)],
  ['payment',/\btop[ -]?up (?:my|your|the|this) (?:phone|account|wallet|balance)\b/gi],
  ['payment',requestPattern(rx`${paymentVerb}${between(5)}(?:${amount}(?:${between(3)}${money})?|${money})`)],
  ['payment',requestPattern(rx`(?:there(?:['’]s| is)|(?:we|they|the \w+) (?:needs?|wants?|require[sd]?))${between(3)}(?:${amount}${between(3)})?${money}`)],
  ['payment',requestPattern(rx`(?:${money}${between(2)}(?:is required|has to clear|must (?:clear|be paid)|holds? the (?:shift|place|booking))|${amount}${between(4)}to (?:pay|settle|release)|(?:pay|settle) (?:now|here)|(?:use|make)\s+(?:a |the )?(?:crypto|coin|wallet|wire)(?: wallet)? transfer|(?:get|pick up)${between(3)}(?:gift[ -]?cards?|bitcoin|crypto))`)],
  ['details',requestPattern(rx`(?:share|send|text|email|message|forward|read|tell|give|provide|enter|verify|confirm|include|upload|attach|show|allow|enable|grant|install|turn on|reply with|hand over|let me have|can I have|could I have)${between(14)}${privateDetail}`)],
  ['details',requestPattern(rx`(?:let|allow) (?:me|us|the technician) (?:to )?(?:access|control|connect to) (?:your|the) (?:computer|device|screen|desktop)`)],
  ['pressure',/\b(?:within (?:the next )?(?:\d+|one|two|ten|twenty-four) (?:minutes?|hours?|days?)|(?:avoid|prevent) (?:an? |the )?(?:suspension|late fee|penalty|arrest|closure)|(?:account|access|service) (?:will be |has been |is )(?:suspended|locked|terminated)|(?:or|otherwise) (?:you(?:’ll| will) lose|we(?:’ll| will) cancel))\b/gi],
  ['pressure',/\b(?:pay|respond|reply|act|claim|send (?:it|payment)) (?:by (?:noon|midnight|close of business|\d{1,2}(?::\d{2})?\s*(?:am|pm))|before (?:midnight|the deadline))\b|\b(?:or (?:we(?:['’]ll| will) (?:close|block|suspend)|you(?:['’]ll| will) be (?:fined|arrested))|(?:account|card|access) will be (?:closed|blocked|frozen))\b/gi],
  ['secrecy',/\b(?:keep (?:this|it) (?:a secret|secret|between us|to yourself)|(?:do not|don['’]t) (?:tell|mention (?:this|it) to) (?:anyone|anybody|your family)|just between (?:you and me|us))\b/gi],
  ['family',/\b(?:(?:(?:this|here)(?:['’]s| is)|I(?:['’]ve| have) got|I(?:['’]m| am) (?:on|using)) (?:my |a )?new (?:phone |mobile )?number|(?:save|use|text me (?:at|on)) (?:my |this )?new number|(?:mum|mom|dad|gran)[, !]+(?:it['’]s me|I (?:lost|broke|dropped) my phone)|this is your (?:son|daughter|nephew|grandson|granddaughter))\b/gi],
  ['family',/\b(?:borrowed (?:a |my |a friend's |someone else's )?(?:phone|handset|mobile)|(?:I(?:['’]m| am)|now) (?:on|using|calling from|texting from) (?:a |my |this |someone )?(?:(?:new|temporary|spare|borrowed) (?:phone|handset|mobile|number)|(?:friend|mate|someone else)['’]s(?: (?:phone|handset|mobile|number)|(?=[.,!?]|$)))|(?:my (?:phone|mobile|handset) (?:broke|died|was (?:lost|stolen))|(?:lost|broke|dropped) my (?:phone|mobile|handset)))\b/gi],
  ['family',/\b(?:using|on|from|borrowed) (?:my|a|our) [\w-]+['’]s (?:phone|handset|mobile|number)\b/gi],
  ['pressure',/\b(?:tell me|reply|respond|decide|pay|confirm) (?:in|within) (?:\d+|one|two|five|ten|fifteen|twenty|thirty) minutes?\b/gi],
  ['boss',/\b(?:(?:it['’]s|this is|I['’]m) your (?:boss|manager|director)|(?:your (?:boss|manager)|the CEO) (?:here|needs a favou?r))\b/gi],
  ['move',/\b(?:move|switch|continue|message|text|contact|reach|join|chat|talk|add)\b(?:\s+[\w’']+){0,6}?\s+(?:WhatsApp|Telegram|Signal|another app|private chat)\b/gi]
];
const protective=/\b(?:never|do not|don['’]t|must not|should not|won['’]t ask you to|will never ask you to)(?:\s+(?:ever|reply|and|to))*\s*$/i;
const codeNotice=/\b(?:verification|security|login|sign[- ]in|one[- ]time) (?:code|password)\b|\b(?:do not|never|don['’]t) share (?:this|the|your) code\b/i;

export function detectRequests(text,links=inspectLinks(text)){
  const findings=[];
  function add(type,match){
    findings.push({type,start:match.index,end:match.index+match[0].length,reason:reasons[type]});
  }
  const hasContact=links.length>0 || telephone.test(text);
  if(hasContact){
    for(const match of text.matchAll(debt)){
      if(!/\b(?:no|not|nothing|no longer)\b/i.test(match[0]) && !/\b(?:no|not)\s*$/i.test(text.slice(0,match.index))) add('payment',match);
    }
    if(findings.length){
      for(const match of text.matchAll(/\b(?:pay|settle|clear) (?:it|this|that|here|online)\b/gi)){
        if(!protective.test(text.slice(0,match.index)))add('payment',match);
      }
    }
  }
  // A request for the reverse side can refer back to a card or ID by name.
  if(/\b(?:card|passport|identity document|licen[cs]e)\b/i.test(text)){
    const otherSide=requestPattern(rx`(?:need|send|show|photograph|scan|include)${between(3)}(?:the |its )?(?:reverse|back|other side)(?: side)?`);
    for(const match of text.matchAll(otherSide)){
      if(!protective.test(text.slice(0,match.index)))add('details',match);
    }
  }
  for(const [type,pattern] of rules){
    for(const match of text.matchAll(pattern)){
      if(protective.test(text.slice(0,match.index))) continue;
      if(type==='payment' && /\b(?:receipt|invoice|confirmation|statement|breakdown|proof) (?:for|of)\b/i.test(match[0])) continue;
      if(type==='details' && /\b(?:without|omit|hide|obscure|redact(?:ed)?)\b/i.test(match[0])) continue;
      // “Reply C to confirm” is a scheduling response. Entering a code on
      // a sign-in screen the recipient opened is different from sending it.
      if(type==='details' && /^(?:enter|confirm)\b/i.test(match[0]) && /\b(?:own|usual) (?:app|screen)|screen you opened/i.test(text) && !links.length) continue;
      if(type==='payment' && /(?:\b(?:I|we|they)(?:['’](?:ll|d)| will| can| usually)?|nothing to|no need to)\s*$/i.test(text.slice(0,match.index))) continue;
      if(type==='family' && /borrowed|using|broke|died|lost|stolen|dropped|temporary|spare|texting from|calling from/i.test(match[0]) &&
         !/\b(?:mum|mom|dad|gran|friend|mate|boss|manager|it['’]s me|new number|son|daughter|cousin|aunt|uncle)\b/i.test(text) &&
         !findings.some(r=>r.type==='payment')) continue;
      add(type,match);
    }
  }
  for(const match of text.matchAll(/\b(?:verify|unlock|confirm|claim)(?:\s+(?!at\b|via\b|here\b|https?\b)[\w’'-]+){0,4}/gi)){
    const nearLink=links.some(link=>{
      const gap=link.start>=match.index ? text.slice(match.index+match[0].length,link.start) : text.slice(link.end,match.index);
      return gap.length<=75 && !/[.!?]\s+[A-Z]/.test(gap);
    });
    const namedLink=/\b(?:tap|open|click|follow|use) (?:on )?(?:(?:the|this|our) )?(?:link|here|button)(?: below)? to\s*$/i.test(text.slice(0,match.index));
    if((nearLink || namedLink) && !protective.test(text.slice(0,match.index)) &&
       !/\breply\s+[a-z0-9]\s+to\s*$/i.test(text.slice(0,match.index))) add('link',match);
  }
  const sorted=findings.sort((a,b)=>a.start-b.start || b.end-a.end);
  return sorted.filter((r,i)=>!sorted.slice(0,i).some(p=>p.type===r.type && p.start<=r.start && p.end>=r.end));
}

export function headline(wording,links,requests){
  return ['Looks ordinary','Worth a second look','Likely scam','Likely scam'][Number(wording)+Number(links)+Number(requests)];
}

export function assess(text,model){
  const prediction=analyze(text,model), links=inspectLinks(text), requests=detectRequests(text,links);
  const normalized=text.normalize('NFKC');
  const letters=normalized.match(/\p{L}/gu)?.length||0;
  const latin=normalized.match(/\p{Script=Latin}/gu)?.length||0;
  const supported=latin>0 && latin/letters>=.6 && prediction.tokens.some(t=>t.contribution!==0);
  const wording=supported && prediction.probability>=.5;
  const linkWarning=links.some(l=>l.reasons.length>0);
  const count=Number(wording)+Number(linkWarning)+Number(requests.length>0);
  const title=!supported && count===0?'Too little supported text to score':headline(wording,linkWarning,requests.length>0);
  let steps=advice[topic(text)];
  if(requests.some(r=>r.type==='family')) steps=advice.family;
  if(requests.some(r=>r.type==='family') && /\b(?:friend|mate)\b/i.test(text) && topic(text)!=='family') steps=['Call the person on the number you already have before acting.'];
  if(requests.some(r=>r.type==='boss')) steps=['Contact your manager on their usual work number before acting.'];
  if(codeNotice.test(text)) steps=['Never share the code with anyone. Use it only for a sign-in you started.'];
  if(count===0) steps=[supported?'Nothing stood out. If anything feels off, check with the sender another way.':'If anything feels off, check with the sender another way.'];
  return {prediction,links,requests,supported,wording,linkWarning,count,title,steps};
}
