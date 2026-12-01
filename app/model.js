// Offsets always point into the original UTF-16 input, even for compatibility
// expansions, invisible characters and groups such as "f r e e".
const confusables = new Map([...('аесорхуікјѕΑΒΕΖΗΙΚΜΝΟΡΤΥΧ')].map((c,i) => [c,'aecopxyikjsabezhikmnoptyx'[i]]));
const segmenter = new Intl.Segmenter('en', {granularity:'grapheme'});
const leet = {'0':'o','3':'e','4':'a','5':'s','7':'t'};

export function tokenize(source) {
  let normalized = '';
  const offsets = [];
  for (const {segment,index} of segmenter.segment(source)) {
    const folded = [...segment.normalize('NFKC')].map(c => confusables.get(c) ?? c).join('').toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/gu,'');
    normalized += folded;
    for (let i=0; i<folded.length; i++) offsets.push([index,index+segment.length]);
  }
  normalized = normalized.replace(/[a-z0-9]+/g, word => /[a-z]/.test(word)
    ? word.replace(/[03457]/g,c=>leet[c]).replaceAll('c1','cl').replaceAll('1','i') : word);
  const tokenPattern = /(?<![a-z0-9])[a-z](?:[ \t]+[a-z](?![a-z0-9])){2,}(?![a-z0-9])|[a-z0-9]+|[£$€%!]/g;
  return [...normalized.matchAll(tokenPattern)].map(m=>({
    word:m[0].replace(/[ \t]/g,''), start:offsets[m.index][0], end:offsets[m.index+m[0].length-1][1]
  }));
}

export function analyze(source, model) {
  const tokens = tokenize(source).map(token=>({...token, contribution:0}));
  const active = new Map();
  function record(key, i, j=i) {
    if (!Object.hasOwn(model.features,key)) return;
    if (!active.has(key)) active.set(key,[]);
    active.get(key).push([i,j]);
  }
  tokens.forEach(({word},i)=>{
    record('w/'+word,i);
    const padded = '^'+word+'$';
    for (const n of [3,4]) {
      for (let j=0; j<=padded.length-n; j++) record('c/'+padded.slice(j,j+n),i);
    }
    if (i) record('b/'+tokens[i-1].word+' '+word,i-1,i);
  });
  const terms = [];
  let norm2 = 0;
  for (const [key, occurrences] of active) {
    const [idf,weight] = model.features[key];
    const tfidf = (1+Math.log(occurrences.length))*idf;
    norm2 += tfidf*tfidf;
    terms.push({key,occurrences,weighted:tfidf*weight});
  }
  const norm = Math.sqrt(norm2) || 1;
  // Divide each feature's exact calibrated logit contribution across its
  // occurrences. A word-pair occurrence belongs equally to its two words.
  for (const term of terms) {
    const share = term.weighted / (norm * term.occurrences.length);
    for (const [i,j] of term.occurrences) {
      if (i===j) tokens[i].contribution += share;
      else {tokens[i].contribution += share/2; tokens[j].contribution += share/2;}
    }
  }
  const logit = tokens.reduce((sum,t)=>sum+t.contribution,model.bias);
  const probability = 1/(1+Math.exp(-logit));
  return {tokens,logit,probability};
}
