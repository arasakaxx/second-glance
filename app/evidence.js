// Fixed calibrated log-odds bands. A faint contribution in a short or
// low-scoring text should look the same as one in any other message.
export function highlightBand(contribution){
  const size=Math.abs(contribution);
  if(size<0.4)return '';
  if(size<0.8)return 'light';
  if(size<1.6)return 'medium';
  return 'strong';
}

export function missedDrillScam(card,check){
  return card.scam && check.count===0;
}
