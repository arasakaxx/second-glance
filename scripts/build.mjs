import {build} from 'esbuild';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const dest='dist/';
await mkdir(dest+'fonts',{recursive:true});
const files=['index.html','bundle.js','style.css','manifest.webmanifest','icon.png','icon-512.png','fonts/body.woff2','fonts/bold.woff2','fonts/display.woff2'];
for(const f of ['style.css','manifest.webmanifest','icon.png','icon-512.png'])await copyFile('app/'+f,dest+f);
const bodyFont='node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-';
await copyFile(bodyFont+'400-normal.woff2',dest+'fonts/body.woff2');
await copyFile(bodyFont+'700-normal.woff2',dest+'fonts/bold.woff2');
await copyFile('node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2',dest+'fonts/display.woff2');
const icons=['phone','calendar-days','message-circle','package','landmark','ticket','coffee','lock-keyhole','scan-text','chevron-right','layers-2','sun','moon'];
const symbols=await Promise.all(icons.map(async name=>{
  const data=await readFile('node_modules/lucide-static/icons/'+name+'.svg','utf8');
  return '<symbol id="icon-'+name+'" viewBox="0 0 24 24">'+data.split(/<svg[^>]*>/s)[1].split('</svg>')[0]+'</symbol>';
}));
const favicon='data:image/png;base64,'+(await readFile('app/icon.png')).toString('base64');
const html=(await readFile('app/index.html','utf8')).replace('rel="icon" href="./icon.png"','rel="icon" href="'+favicon+'"');
await writeFile(dest+'index.html',html.replace('<body>','<body><svg class="sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">'+symbols.join('')+'</svg>'));
await build({entryPoints:['app/ui.js'],outfile:dest+'bundle.js',bundle:true,minify:true,format:'iife',target:'es2022',legalComments:'inline'});
const credits=['@fontsource-variable/bricolage-grotesque','@fontsource/atkinson-hyperlegible-next','tldts','tldts-core','punycode','lucide-static'];
let licenses='Training data attribution: Tiago Almeida and José María Gómez Hidalgo (UCI, 2011), and Sandhya Mishra and Devpriya Soni (Mendeley, 2022). Both CC BY 4.0. Text deduplicated, featurized and used to fit weights. https://doi.org/10.24432/C5CC84 and https://doi.org/10.17632/f45bkkt8pr.1 — https://creativecommons.org/licenses/by/4.0/\n\n';
for(const name of credits){
  const dir='node_modules/'+name+'/';
  let license;
  for(const filename of ['LICENSE','LICENSE.md','LICENSE-MIT.txt','LICENSE.txt']) {
    try{license=await readFile(dir+filename,'utf8');break;}catch{}
  }
  if(!license)throw Error('Missing licence: '+name);
  licenses+=name+'\n'+license+'\n\n';
}
await writeFile(dest+'NOTICES.txt',licenses);
files.push('NOTICES.txt');
const worker=await readFile('app/sw.template.js','utf8');
const hash=createHash('sha256').update(worker);
for(const f of files)hash.update(await readFile(dest+f));
await writeFile(dest+'sw.js',worker.replace('__VERSION__',hash.digest('hex').slice(0,16)).replace('__FILES__',JSON.stringify(files)));
console.log('Built '+files.length+' local assets and the offline worker in dist/.');
