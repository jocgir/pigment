// Adds the proper-noun flag (8) to the French and English dictionaries, public/dict/{fr,en}-<L>.f.txt.
// French: capitalised in LibreOffice's dictionary, and either never used as a common noun, or used in subtitles at
//   least 10 times more often than as a common noun (Lexique).
// English: capitalised in LibreOffice's dictionary, with no lower-case form (plurals included).
// The French and English word lists themselves come from Pigment's first version (Lexique 3.83 and Gutenberg for
// French, ENABLE and OpenSubtitles frequencies for English); es, pt, de and it are built by build.mjs.
// Usage: node scripts/dict/proper-nouns.mjs <hunspell dir> <Lexique383.tsv> <fr subtitles freq> public/dict [write]
//   (without « write », prints what it would flag)
import fs from 'node:fs';
const [,,HUN,LEX,SUB,DICT,MODE]=process.argv;
const norm=x=>x.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/œ/g,'oe').replace(/Œ/g,'OE').replace(/æ/g,'ae').replace(/Æ/g,'AE').toUpperCase();
function hun(f){const cap=new Set(),low=new Set();for(const l of fs.readFileSync(f,'utf8').split('\n').slice(1)){const w=l.split('/')[0].trim();if(!w||/[^A-Za-zÀ-ÿŒœÆæ]/.test(w))continue;const n=norm(w);if(/^[A-ZÀ-ÝŒÆ]/.test(w)&&w.slice(1)===w.slice(1).toLowerCase())cap.add(n);else if(w===w.toLowerCase())low.add(n)}return{cap,low}}
const fr=hun(HUN+'/fr.dic'),en=hun(HUN+'/en_US.dic');
const lex={};for(const l of fs.readFileSync(LEX,'utf8').split('\n').slice(1)){const c=l.split('\t');if(!c[0])continue;const n=norm(c[0]);lex[n]=(lex[n]||0)+(+c[8]||0)}
const sub={};for(const l of fs.readFileSync(SUB,'utf8').split('\n')){const[w,n]=l.split(' ');if(w)sub[norm(w)]=(sub[norm(w)]||0)+(+n)}
const ref=['MAISON','PORTE','TEMPS','CHIEN','ARBRE','ROUGE','TABLE','LIVRE','FLEUR','VILLE'].map(w=>sub[w]/lex[w]).sort((a,b)=>a-b);const k=ref[5];
const enLow=w=>en.low.has(w)||(/S$/.test(w)&&en.low.has(w.slice(0,-1)))||(/ES$/.test(w)&&en.low.has(w.slice(0,-2)));
// Common nouns the rule would take for a first name or a place
const KEEP=new Set('JADE ROMANE MADRAS JERSEY JULIENNE CAPUCINE MARGUERITE CLEMENTINE PANAMA PULLMAN CAYENNE HAVANE ATLANTIQUE ARGENTINE JULIEN JULIENNES ROMANES'.split(' '));
const KEEP_EN=new Set('MISTER MISTERS HONORABLE REUNION REUNIONS REPUBLICAN REFORMATION QUATERNARY PLASTICINE'.split(' '));
function isProper(lang,w){
  if(lang==='fr'){if(!fr.cap.has(w)||KEEP.has(w))return false;const f=lex[w]||0;if(!f&&!fr.low.has(w))return true;return (sub[w]||0)/(k*Math.max(f,0.05))>=10}
  return en.cap.has(w)&&!enLow(w)&&!KEEP_EN.has(w);
}
for(const lang of ['fr','en'])for(let L=4;L<=11;L++){
  const s=fs.readFileSync(`${DICT}/${lang}-${L}.txt`,'utf8').trim(),ff=`${DICT}/${lang}-${L}.f.txt`,fl=fs.readFileSync(ff,'utf8').trim();
  const n=s.length/L;if(fl.length!==n)throw new Error('length '+ff);
  let out='',cnt=0,ex=[];
  for(let i=0;i<n;i++){let v=fl.charCodeAt(i)-48;v&=7;const w=s.slice(i*L,i*L+L);if(isProper(lang,w)){v|=8;cnt++;if(ex.length<25)ex.push(w)}out+=String.fromCharCode(48+v)}
  console.log(`${lang}-${L}: ${cnt} proper nouns out of ${n} · ${ex.join(' ')}`);
  if(MODE==='write')fs.writeFileSync(ff,out);
}
