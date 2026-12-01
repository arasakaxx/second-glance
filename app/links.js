import {parse} from 'tldts';
import punycode from 'punycode/punycode.js';

const brands = {walmart:'walmart.com',usps:'usps.com',ezpass:'e-zpassny.com',paypal:'paypal.com',apple:'apple.com',amazon:'amazon.com',microsoft:'microsoft.com',google:'google.com',dropbox:'dropbox.com',netflix:'netflix.com',quillbank:'quillbank.example',mossparcel:'mossparcel.example'};
const shorteners = new Set(['bit.ly','t.co','tinyurl.com','is.gd','buff.ly','ow.ly','rb.gy','cutt.ly','shortleaf.example']);
const serviceWords = new Set('help support secure verify verification login billing refund rebate claims parcel parcels delivery redelivery toll account update tracking payment payout dispatch'.split(' '));
const cautionTlds = new Set(['zip','mov','click','top','xyz','work','rest']);

// Accept a single insertion, deletion, substitution or adjacent transposition.
function near(a,b) {
  if (a===b || Math.abs(a.length-b.length)>1) return false;
  if (a.length>b.length) return near(b,a);
  let i=0;
  while (i<a.length && a[i]===b[i]) i++;
  if (a.length<b.length) return a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}

function skeleton(label) {
  return label.toLowerCase().replace(/[il1]/g,'l').replace(/0/g,'o').replace(/rn/g,'m').replace(/vv/g,'w');
}

function numericHost(raw) {
  const authority=raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i,'').split(/[/?#]/,1)[0].split('@').at(-1);
  return authority.replace(/:\d+$/,'').replace(/\.$/,'');
}

export function inspectLinks(text) {
  const candidates = /(?:\b[a-z][a-z\d+.-]*:\/\/[^\s<>"'“”]+|(?<![\p{L}\p{N}_@.-])(?:[\p{L}\p{N}-]+\.)+(?:xn--[\da-z-]+|[\p{L}]{2,63}|\d{1,3})(?![\p{L}\p{N}_-]|\.[\p{L}\p{N}])(?::\d+)?(?:[/?#][^\s<>"'“”]*)?)/giu;
  return [...text.matchAll(candidates)].map(match=>{
    let raw=match[0].replace(/[.,;:!?]+$/u,'');
    // Keep balanced path parentheses and the closing bracket of an IPv6 host.
    for(const [open,close] of [['(',')'],['[',']'],['{','}']]){
      while(raw.endsWith(close) && raw.split(close).length>raw.split(open).length)raw=raw.slice(0,-1);
    }
    const originalHost=numericHost(raw);
    // WHATWG URL accepts shortened, integer and octal IPv4 spellings. Check
    // the source first, so ordinary numbers cannot become links by coercion.
    if (/^(?:0x[0-9a-f]+|[0-9]+)(?:\.(?:0x[0-9a-f]+|[0-9]+))*$/i.test(originalHost)) {
      const octets=originalHost.split('.');
      if (octets.length!==4 || !octets.every(o=>/^(0|[1-9]\d{0,2})$/.test(o) && Number(o)<=255)) return null;
      if (!raw.includes('://') && /(?:[$£€]|\b(?:version|release|build|v)\s*)$/i.test(text.slice(0,match.index))) return null;
    }
    // Versions with a leading v and four components also match the domain grammar.
    if (/^v\d+(?:\.\d+)+$/i.test(originalHost)) return null;
    return {...inspect(raw),start:match.index,end:match.index+raw.length};
  }).filter(Boolean);
}

function inspect(raw) {
  try {
    const url = new URL(raw.includes('://') ? raw : 'https://'+raw);
    const host = url.hostname.replace(/\.$/,'').toLowerCase();
    if (!host) throw Error();
    const parsed = parse(host,{allowPrivateDomains:true});
    const domain = parsed.domain || host;
    const unicodeHost = punycode.toUnicode(host);
    const reasons=[];
    if (shorteners.has(domain)) reasons.push('A short link hides the destination.');
    if (host.split('.').some(l=>l.startsWith('xn--'))) reasons.push('The address uses internationalized (Punycode) letters.');
    if (unicodeHost.split('.').some(label=>[ /\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Han}/u ].filter(r=>r.test(label)).length>1))
      reasons.push('One part of the address mixes writing systems.');
    if (parsed.isIp || host.startsWith('[')) reasons.push('The host is a numeric IP address.');
    if (cautionTlds.has(host.split('.').at(-1))) reasons.push('This domain ending deserves a closer look.');
    if ((parsed.subdomain || '').split('.').filter(Boolean).length>=3) reasons.push('Several subdomains make the owner harder to spot.');
    const words=(parsed.domainWithoutSuffix || '').toLowerCase().split('-').filter(Boolean);
    const joinedServiceWords=words.some(word=>[...serviceWords].some(first=>
      word.startsWith(first) && serviceWords.has(word.slice(first.length))));
    if((words.length>1 && words.some(word=>serviceWords.has(word))) || joinedServiceWords)
      reasons.push('This address combines service words with other words. Organisations usually use their main site.');
    let outside = [parsed.subdomain,url.username,url.password,url.pathname,url.search,url.hash].join(' ').toLowerCase();
    try { outside=decodeURIComponent(outside); } catch { /* Preserve malformed escapes for display. */ }
    for (const [brand,official] of Object.entries(brands)) {
      if (domain===official) continue;
      const label = skeleton(punycode.toUnicode(parsed.domainWithoutSuffix || ''));
      const key = skeleton(brand);
      if (outside.includes(brand)) reasons.push('“'+brand+'” appears outside the registered domain.');
      if (label.replaceAll('-','').includes(key) || label.split(/[-.]/).some(part=>near(part,key))) reasons.push('The registered domain resembles '+official+'.');
    }
    return {raw,host,domain,reasons};
  } catch { return {raw,host:'Unreadable address',domain:'Unknown',reasons:['The address could not be parsed.']}; }
}
