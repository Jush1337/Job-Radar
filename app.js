'use strict';
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const web=u=>/^https?:\/\//i.test(u||'')?esc(u):'';
const FELD={ee:'Erneuerbare Energien & PV',netze:'Netze & Versorger',vertrieb:'Vertrieb & Beratung',waerme:'Wärme & Gebäudeenergie',wasser:'Wasser & Abwasser',abfall:'Recycling & Abfall',boden:'Altlasten & Boden',immission:'Immissionsschutz & Genehmigung',labor:'Umweltanalytik & Labor',anlagen:'Verfahrens- & Anlagentechnik',umwelt:'Umweltmanagement & Nachhaltigkeit',sonstige:'Sonstige'};
const CH={hoch:'Gute Chance',mittel:'Versuch wert',auto:'Vorauswahl',gering:'Geringe Chance'};
const RANG={hoch:0,mittel:1,auto:2,gering:3};
const ABS={studium:'Studium verlangt',beides:'Studium oder Ausbildung',ausbildung:'Ausbildung genügt'};
const STAEDTE=[['Berlin',52.52,13.4],['Hamburg',53.55,10],['München',48.14,11.58],['Köln',50.94,6.96],['Frankfurt',50.11,8.68],['Stuttgart',48.78,9.18],['Leipzig',51.34,12.37],['Hannover',52.37,9.73],['Nürnberg',49.45,11.08],['Dresden',51.05,13.74],['Bremen',53.08,8.8],['Erfurt',50.985,11.03],['Dortmund',51.51,7.47],['Kassel',51.31,9.5],['Rostock',54.09,12.1],['Freiburg',47.99,7.85],['Saarbrücken',49.23,7],['Kiel',54.32,10.13],['Passau',48.57,13.43],['Magdeburg',52.12,11.63],['Regensburg',49.01,12.1],['Würzburg',49.79,9.95],['Mannheim',49.49,8.47],['Münster',51.96,7.63],['Augsburg',48.37,10.9],['Cottbus',51.76,14.33],['Schwerin',53.63,11.41],['Halle',51.48,11.97],['Chemnitz',50.83,12.92],['Göttingen',51.53,9.93],['Braunschweig',52.27,10.52],['Koblenz',50.36,7.59],['Ulm',48.4,9.99],['Bamberg',49.9,10.9],['Weimar',50.98,11.33],['Gera',50.88,12.08],['Zwickau',50.72,12.49],['Suhl',50.61,10.69],['Eisenach',50.98,10.32],['Saalfeld',50.65,11.36]];
const BEGRIFFE=['Umwelttechnik','Photovoltaik','Erneuerbare Energien','Projektingenieur','Energieberater','Technischer Vertrieb','Trainee'];
const TAGE=x=>Math.floor((Date.now()-new Date(x+'T00:00'))/864e5);
const TOG={neu:['Neu',j=>j.neu],firma:['Auf Firmenseite bestätigt',j=>j.fw==='ja'],geh:['Mit Gehaltsangabe',j=>j.geh&&j.geh.art!=='atlas'],quer:['Quereinstieg möglich',j=>j.quer],einst:['Für Einsteiger',j=>j.einsteiger||j.trainee],ohneerf:['Ohne mehrjährige Erfahrung',j=>!j.erfahrung&&!((j.jahre||0)>2)],home:['Homeoffice',j=>j.homeoffice],reise:['Ohne Reisetätigkeit',j=>!j.reise],wagen:['Firmenwagen',j=>j.wagen],direkt:['Ohne Personalvermittler',j=>!j.vermittler],trainee:['Trainee-Programme',j=>j.trainee]};
const START={chance:'alle',quelle:'',felder:[],branchen:[],tog:[],gehalt:0,abschluss:'',zeit:'',vertrag:'',alter:0,q:''};
const WAHL=['gehalt','abschluss','zeit','vertrag','alter','quelle'];
const SEITE=30;

/* ---------- Speicher auf dem Handy ---------- */
const lies=(k,v)=>{try{return JSON.parse(localStorage.getItem(k))??v;}catch(e){return v;}};
const merk=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const db=(modus,tu)=>new Promise((ja,nein)=>{
 const o=indexedDB.open('jobradar',1);
 o.onupgradeneeded=()=>o.result.createObjectStore('kv');
 o.onerror=()=>nein(o.error);
 o.onsuccess=()=>{const t=o.result.transaction('kv',modus),r=tu(t.objectStore('kv'));t.oncomplete=()=>{o.result.close();ja(r.result);};t.onerror=()=>nein(t.error);};
});
const schluesselHolen=()=>db('readonly',s=>s.get('schluessel')).catch(()=>null);
const schluesselMerken=x=>db('readwrite',s=>s.put(x,'schluessel')).catch(()=>null);
const schluesselWeg=()=>db('readwrite',s=>s.delete('schluessel')).catch(()=>null);

/* ---------- Daten holen und entschlüsseln ---------- */
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
const gespeichert=async()=>{try{return await (await caches.open('jobradar-daten')).match('daten.bin');}catch(e){return undefined;}};
const holen=async alt=>{
 const r=alt||await fetch('daten.bin',{cache:'no-cache'});
 if(!r.ok)throw new Error('Status '+r.status);
 const b=new Uint8Array(await r.arrayBuffer());
 if(new TextDecoder().decode(b.slice(0,4))!=='JRA1')throw new Error('Unbekanntes Format');
 return {alt:r.headers.get('X-Speicher')==='1',salz:b.slice(4,20),runden:new DataView(b.buffer).getUint32(20),iv:b.slice(24,36),text:b.slice(36)};
};
const ableiten=async(pw,p)=>{
 const roh=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:p.salz,iterations:p.runden},roh,{name:'AES-GCM',length:256},false,['decrypt']);
};
const oeffnen=async(key,p)=>{
 const klar=await crypto.subtle.decrypt({name:'AES-GCM',iv:p.iv},key,p.text);
 return new Response(new Blob([klar]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
};

/* ---------- Zustand ---------- */
let D={},jobs=[],MITTEN=[],RADIEN=[],BR={},menge=SEITE,geholt=0,gewaehlt='';
let st={...START,sort:'chance',radius:50,mitte:'',begriff:BEGRIFFE[0]};
let gemerkt=lies('jobradar-merkliste-v1',{});
if(!gemerkt||typeof gemerkt!=='object'||Array.isArray(gemerkt))gemerkt={};
const km=j=>(j.km||{})[st.mitte]??9999;
const anzahl=(n,w1,wn)=>`${n.toLocaleString('de-DE')} ${n===1?w1:wn}`;
const finde=id=>jobs.find(j=>j.id===id)||(gemerkt[id]&&gemerkt[id].job);
const jeQ=k=>jobs.filter(j=>j.quelle===k||(j.auch_bei||[]).includes(k)).length;

const uebernehmen=d=>{
 const erst=!jobs.length;
 D=d;jobs=(d.jobs||[]).map(j=>({...j,feld:FELD[j.feld]?j.feld:'sonstige',km:j.km||{}}));
 MITTEN=Object.keys(d.mitten||{Jena:0});RADIEN=d.radien||[25,50,100,150,200,250];BR=d.branchen||{};
 if(erst){const s=lies('jobradar-app-filter-v1',null);st.radius=d.start_km||50;
  if(s&&typeof s==='object')for(const k in st)if(typeof s[k]===typeof st[k]&&Array.isArray(s[k])===Array.isArray(st[k]))st[k]=s[k];}
 if(!MITTEN.includes(st.mitte))st.mitte=MITTEN[0];
 if(!RADIEN.includes(st.radius))st.radius=d.start_km||50;
 if(!BEGRIFFE.includes(st.begriff))st.begriff=BEGRIFFE[0];
 st.tog=st.tog.filter(k=>TOG[k]);st.branchen=st.branchen.filter(k=>BR[k]);st.felder=st.felder.filter(k=>FELD[k]);
 if(st.quelle&&!jeQ(st.quelle))st.quelle='';
 for(const id in gemerkt){const j=jobs.find(x=>x.id===id);if(j)gemerkt[id].job=j;}
 merk('jobradar-merkliste-v1',gemerkt);
 $('f-quelle').innerHTML='<option value="">Alle Portale</option>'+Object.entries(d.quellen||{}).map(([k,v])=>[k,v,jeQ(k)]).filter(x=>x[2]).map(([k,v,n])=>`<option value="${esc(k)}">${esc(v)} (${n})</option>`).join('');
 document.querySelectorAll('.stand').forEach(e=>e.textContent=d.stand||'');
 geholt=Date.now();
};

/* ---------- Bausteine ---------- */
const ort=j=>`${j.ort||'Ort nicht genannt'}${km(j)<9999?`, ${km(j)} km`:''}`;
const geld=j=>!j.geh?'':j.geh.art==='atlas'?`<p class="geld vergleich">Üblich im Beruf: ${esc(j.geh.text)}</p>`:`<p class="geld">${esc(j.geh.text)}</p>`;
const FW={ja:'Firma bestätigt',offen:'Bei Firma nicht gefunden'};
const firmenstand=j=>{
 if(!j.fw)return '';
 const monate=j.online_iso?Math.floor(TAGE(j.online_iso)/30):0,link=web(j.fw_url)?` <a href="${web(j.fw_url)}" target="_blank" rel="noopener noreferrer">Stellenliste der Firma</a>`:'';
 const t={ja:`Am ${esc(j.fw_am)} stand die Stelle auch auf der Seite der Firma.`,offen:`Auf der Seite der Firma war sie am ${esc(j.fw_am)} nicht zu finden. Vielleicht ist sie schon vergeben: vorher dort nachsehen oder anrufen.${j.fw_nah?` Ähnlich heißt dort: „${esc(j.fw_nah)}“.`:''}`,
  unklar:`Ob die Firma sie selbst noch ausschreibt, ließ sich nicht automatisch prüfen.${monate>=3?` Die Anzeige ist schon ${monate} Monate online, also vorher anrufen.`:''}`}[j.fw];
 return `<h4>Noch zu haben?</h4><p>${t}${link}</p>`;
};
const eintrag=j=>{
 const g=gemerkt[j.id],da=jobs.some(x=>x.id===j.id),satz=j.kurz||j.fazit||(j.aufg||[])[0];
 return `<a class="eintrag" href="#job-${encodeURIComponent(j.id)}"><div class="marken"><span class="pille ${esc(j.chance)}">${CH[j.chance]||''}</span>${j.neu&&!D.erster&&da?'<span class="pille neu">Neu</span>':''}${g?`<span class="pille">${g.beworben?'Beworben':'Gemerkt'}</span>`:''}${j.beworben&&!(g&&g.beworben)?`<span class="pille">${esc(j.beworben)}</span>`:''}${da&&FW[j.fw]?`<span class="pille ${j.fw}">${FW[j.fw]}</span>`:''}${da?'':'<span class="pille">Nicht mehr online</span>'}</div><h3>${esc(j.titel)}</h3><p>${esc(j.firma||'Firma nicht genannt')}</p><p>${esc(ort(j))}</p>${geld(j)}${satz?`<p class="satz">${esc(satz)}</p>`:''}</a>`;
};
const knopf=(v,t,an,n)=>`<button type="button" data-v="${esc(v)}" aria-pressed="${an}">${esc(t)}${n===undefined?'':` <small>${n}</small>`}</button>`;
const mitte=j=>j.geh?(j.geh.mitte||(j.geh.von+j.geh.bis)/2):0;
const SORT={chance:(a,b)=>RANG[a.chance]-RANG[b.chance]||(a.fw==='offen')-(b.fw==='offen')||b.punkte-a.punkte,neu:(a,b)=>String(b.online_iso||'').localeCompare(String(a.online_iso||''))||RANG[a.chance]-RANG[b.chance],km:(a,b)=>km(a)-km(b)||RANG[a.chance]-RANG[b.chance],geh:(a,b)=>((b.geh&&b.geh.art!=='atlas')-(a.geh&&a.geh.art!=='atlas'))||mitte(b)-mitte(a)};

/* ---------- Liste und Filter ---------- */
const pruefer=()=>{
 const q=st.q.trim().toLowerCase();
 return {chance:j=>st.chance==='alle'||j.chance===st.chance,quelle:j=>!st.quelle||j.quelle===st.quelle||(j.auch_bei||[]).includes(st.quelle),
  tog:j=>st.tog.every(k=>TOG[k][1](j)),gehalt:j=>!st.gehalt||mitte(j)>=st.gehalt,abschluss:j=>!st.abschluss||j.abschluss===st.abschluss,
  zeit:j=>!st.zeit||(j.arbeitszeit||[]).includes(st.zeit),vertrag:j=>!st.vertrag||j.befristung===st.vertrag,
  alter:j=>!st.alter||(j.online_iso&&TAGE(j.online_iso)<=st.alter),
  q:j=>!q||[j.titel,j.firma,j.ort,...(j.orte||[]),j.fazit,j.kurz,BR[j.branche],...(j.passt||[]),...(j.aufg||[]),...(j.anf||[])].join(' ').toLowerCase().includes(q),
  branchen:j=>!st.branchen.length||st.branchen.includes(j.branche),felder:j=>!st.felder.length||st.felder.includes(j.feld)};
};
const zeige=()=>{
 const haupt=jobs.filter(j=>km(j)<=st.radius&&j.chance!=='gering'),G=pruefer();
 const ohne=x=>haupt.filter(j=>Object.keys(G).every(k=>k===x||G[k](j)));
 const oc=ohne('chance');
 $('f-chance').innerHTML=[['alle','Alle'],['hoch','Gute Chance'],['mittel','Versuch wert'],['auto','Vorauswahl']].map(([k,t])=>knopf(k,t,st.chance===k,k==='alle'?oc.length:oc.filter(j=>j.chance===k).length)).join('');
 const L=ohne('').sort(SORT[st.sort]||SORT.chance);
 $('liste').innerHTML=L.slice(0,menge).map(eintrag).join('');
 $('weiter').hidden=L.length<=menge;$('weiter').textContent=`Weitere ${Math.min(SEITE,L.length-menge)} anzeigen`;
 $('leer').hidden=L.length>0;
 $('treffer').textContent=`${anzahl(L.length,'Stelle','Stellen')} bis ${st.radius} km um ${st.mitte}`;
 const aktiv=st.branchen.length+st.felder.length+st.tog.length+WAHL.filter(k=>st[k]).length;
 $('n-filter').textContent=aktiv?` (${aktiv})`:'';
 $('f-sort').value=SORT[st.sort]?st.sort:'chance';
 if($('f-q').value!==st.q)$('f-q').value=st.q;
 const chips=(id,namen,wert)=>{const z={},an=st[id];ohne(id).forEach(j=>z[j[wert]]=(z[j[wert]]||0)+1);const da=new Set(haupt.map(j=>j[wert]));
  $('f-'+id).innerHTML=Object.keys(namen).filter(k=>da.has(k)||an.includes(k)).map(k=>knopf(k,namen[k],an.includes(k),z[k]||0)).join('');};
 chips('branchen',BR,'branche');chips('felder',FELD,'feld');
 const basis=ohne('tog');
 $('f-tog').innerHTML=Object.entries(TOG).map(([k,[n,f]])=>knopf(k,n,st.tog.includes(k),basis.filter(j=>f(j)&&st.tog.every(o=>o===k||TOG[o][1](j))).length)).join('');
 $('f-radius').innerHTML=RADIEN.map(r=>knopf(r,r,r===st.radius)).join('');
 $('f-mitte').innerHTML=MITTEN.map(m=>knopf(m,m,m===st.mitte)).join('');
 for(const k of WAHL){const s=$('f-'+k);s.value=String(st[k]);if(s.selectedIndex<0)s.selectedIndex=0;}
 const z=$('b-zeigen');if(z)z.textContent=L.length===1?'1 Stelle zeigen':`${L.length} Stellen zeigen`;
 merk('jobradar-app-filter-v1',st);
};
const setze=o=>{Object.assign(st,o);menge=SEITE;zeige();};

/* ---------- Karte ---------- */
/* Ausschnitt: Maßstab z.k und Mitte z.x/z.y in km ab Mittelpunkt. Beim Zoomen wird neu gezeichnet, damit die Punkte auseinanderrücken. */
let z={k:1,x:0,y:0},punkte=[],alleP=[],mass={},bild=0;
const MAX=60; // höchstens so viele Pixel je Kilometer, näher sind die Ortsangaben der Anzeigen nicht genau
const ganz=()=>{z={k:1,x:0,y:0};};
const zeichne=()=>{
 const K=jobs.filter(j=>km(j)<=st.radius),W=$('karte').clientWidth;
 $('k-radius').innerHTML=RADIEN.map(r=>knopf(r,r+' km',r===st.radius)).join('');
 $('k-mitte').innerHTML=MITTEN.map(m=>knopf(m,'um '+m,m===st.mitte)).join('');
 const an=$('k-radius').querySelector('[aria-pressed=true]');
 if(an)$('k-radius').scrollLeft=an.offsetLeft-$('k-radius').offsetLeft-($('k-radius').clientWidth-an.offsetWidth)/2;
 const gut=K.filter(j=>j.chance==='hoch'||j.chance==='mittel').length;
 $('befund').textContent=`${anzahl(K.length,'Stelle','Stellen')}, davon ${gut||'keine'} mit realistischer Chance`;
 if(!W)return;
 const [la0,lo0]=D.mitten[st.mitte],co=Math.cos(la0*Math.PI/180),lage=(la,lo)=>[(lo-lo0)*co*111.32,-(la-la0)*111.2];
 const R=W/2-14,zahl={};
 mass={W,c:W/2,R,f:R/st.radius,n:K.length,staedte:STAEDTE.filter(s=>s[0]!==st.mitte).map(([n,la,lo])=>[n,...lage(la,lo)])};
 alleP=K.filter(j=>j.lat).sort((a,b)=>RANG[a.chance]-RANG[b.chance]).map(j=>{
  const o=j.lat.toFixed(2)+j.lon.toFixed(2);zahl[o]=(zahl[o]??-1)+1;
  return {j,o,n:zahl[o],p:lage(j.lat,j.lon)};
 });
 for(const p of alleP)p.von=zahl[p.o]+1;
 // Ortsnamen: bekannte Städte an ihrem echten Platz, andere dort, wo die meisten ihrer Stellen liegen (einzelne Anzeigen haben falsche Koordinaten)
 const fest=new Set([st.mitte,...STAEDTE.map(s=>s[0])]),je={},mittel=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
 for(const p of alleP){const n=ortsname(p.j);if(n&&!fest.has(n))(je[n]=je[n]||[]).push(p.p);}
 const haufen=alleP.filter(p=>!p.n),platz=([n,x,y])=>{
  let h=null,d=4;for(const q of haufen){const w=Math.hypot(q.p[0]-x,q.p[1]-y)-(q.von>5?1:0);if(w<d){d=w;h=q;}}
  return h?{n,x:h.p[0],y:h.p[1],von:h.von}:{n,x,y,von:0};
 };
 mass.heimat=platz([st.mitte,0,0]);
 mass.staedte=mass.staedte.map(platz);
 const mit=Object.entries(je).map(([n,a])=>platz([n,mittel(a.map(q=>q[0])),mittel(a.map(q=>q[1]))])).sort((a,b)=>b.von-a.von);
 // dazu Orte ohne Stelle, größere zuerst: nur zur Orientierung
 const da=new Set([...fest,...mit.map(o=>o.n)]);
 mass.orte=[...mit,...(D.orte||[]).filter(o=>!da.has(o[0])).map(([n,la,lo])=>{const [x,y]=lage(la,lo);return {n,x,y,von:0,leer:true};}).filter(o=>Math.hypot(o.x,o.y)<=st.radius*1.1)];
 male();
 waehle(punkte.filter(p=>p[2].id===gewaehlt));
};
const grenzen=()=>{
 z.k=Math.min(Math.max(1,MAX/mass.f),Math.max(1,z.k));
 const weit=Math.hypot(z.x,z.y),darf=st.radius*(1-1/z.k);
 if(weit>darf){const t=weit?darf/weit:0;z.x*=t;z.y*=t;}
};
const male=()=>{
 if(!mass.W)return;
 grenzen();
 const {W,c,R,f}=mass,s=f*z.k,nah=z.k>1.01,X=x=>c+(x-z.x)*s,Y=y=>c+(y-z.y)*s;
 const weite=Math.min(1,Math.max(0,Math.log(s/3)/Math.log(MAX/3))),gross=Math.max(weite,Math.min(.6,Math.log2(z.k)/5)),abstand=4.2+13.8*Math.max(weite,nah?gross*.7:0);
 mass.einzeln=abstand>=11;
 const sicht=(x,y,r=30)=>x>-r&&x<W+r&&y>-r&&y<W+r;
 const ringe=RADIEN.filter(r=>r<=st.radius).sort((a,b)=>b-a).reduce((L,r)=>!L.length||(L[L.length-1]-r)*s>30&&r*s>30?[...L,r]:L,[]);
 const belegt=[],texte=[],genannt=new Set();
 const schrift=(n,x,y,fett,rand,leer)=>{
  const b=n.length*7.6+8;
  const m=[x-b/2,y-rand-18],k=[m[0],m[1],m[0]+b,m[1]+18];
  const gleich=n.toLowerCase().replace(/[äöüß]/g,x=>({ä:'ae',ö:'oe',ü:'ue',ß:'ss'})[x]);
  if(genannt.has(gleich)||k[0]<2||k[2]>W-2||k[1]<2||k[3]>W-2||belegt.some(o=>k[0]<o[2]&&k[2]>o[0]&&k[1]<o[3]&&k[3]>o[1]))return;
  belegt.push(k);genannt.add(gleich);texte.push(`<text x="${(m[0]+b/2).toFixed(1)}" y="${(m[1]+13.5).toFixed(1)}" text-anchor="middle"${fett?' font-weight="700"':leer?' class="leerort"':''}>${esc(n)}</text>`);
  if(leer)texte.push(`<circle class="ortspunkt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2"/>`);
 };
 if(!nah)belegt.push([c-40,c-20,c+40,c+22]);
 for(const r of ringe)belegt.push([X(0)-30,Y(0)-r*s-8,X(0)+30,Y(0)-r*s+8]);
 const ueber=p=>p.leer?1:p.von?9+7*gross+abstand*Math.sqrt(p.von-1):8;
 const name=(p,fett)=>{const x=X(p.x),y=Y(p.y);if(nah?sicht(x,y,0):Math.hypot(x-c,y-c)<R*.93)schrift(p.n,x,y,fett,ueber(p),p.leer);};
 if(nah)name(mass.heimat,true);else{texte.push(`<text x="${c}" y="${c+40}" text-anchor="middle" font-weight="700">${esc(st.mitte)}</text>`);belegt.push([c-30,c+24,c+30,c+46]);genannt.add(st.mitte.toLowerCase());}
 punkte=[];
 const sichtbar=[];
 for(const p of alleP){
  const w=p.n*2.4,d=p.n?abstand*Math.sqrt(p.n):0;
  let x=X(p.p[0])+d*Math.cos(w),y=Y(p.p[1])+d*Math.sin(w);
  if(!nah){const m=Math.hypot(x-c,y-c);if(m>R){x=c+(x-c)*R/m;y=c+(y-c)*R/m;}}
  if(!sicht(x,y))continue;
  const g=p.j.chance;
  punkte.push([x,y,p.j]);
  sichtbar.push(`<circle class="p ${esc(g)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(g==='hoch'?7+7*gross:g==='mittel'?5.5+7*gross:3+8*gross).toFixed(1)}"/>`);
 }
 for(const p of mass.staedte)name(p);
 if(s>=1.5&&nah)for(const p of mass.orte)name(p); // nah genug: auch die kleineren Orte
 if(nah&&!texte.length){ // kein Ort im Bild: den nächsten am Rand nennen, damit man weiß, wo man ist
  const weg=q=>Math.hypot(X(q.x)-c,Y(q.y)-c),p=[mass.heimat,...mass.staedte,...mass.orte].sort((a,b)=>weg(a)-weg(b))[0],b=p.n.length*7.6+12,m=(v,a,o)=>Math.min(o,Math.max(a,v));
  schrift(p.n,m(X(p.x),b/2,W-b/2),m(Y(p.y),30,W-44),false,0);
 }
 const ring=ringe.map(r=>[r,r*s]);
 const strich=[100,50,20,10,5,2,1].find(n=>n*s<=W*.3)||1;
 const leiste=nah?`<path class="massstab" d="M12 ${W-18}v6h${(strich*s).toFixed(1)}v-6"/><text x="12" y="${W-24}">${strich} km</text>`:'';
 $('karte').classList.toggle('nah',nah);
 $('karte').innerHTML=`<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="Karte mit ${mass.n} Stellen bis ${st.radius} km um ${esc(st.mitte)}">${ring.map(([,r])=>`<circle class="ring" cx="${X(0).toFixed(1)}" cy="${Y(0).toFixed(1)}" r="${r.toFixed(1)}"/>`).join('')}${sichtbar.reverse().join('')}<circle class="herz" cx="${X(0).toFixed(1)}" cy="${Y(0).toFixed(1)}" r="3"/>${texte.join('')}${ring.map(([r,w])=>`<text class="ringtext" x="${X(0).toFixed(1)}" y="${(Y(0)-w+4).toFixed(1)}" text-anchor="middle">${r} km</text>`).join('')}${leiste}<g id="k-an"></g></svg>`;
 for(const b of $('k-zoom').children)b.disabled=b.dataset.v==='rein'?s>=MAX-.01:!nah;
 markiere();
};
const ortsname=j=>String(j.ort||'').split(/[,(/]/)[0].trim();
const maleBald=()=>{if(!bild)bild=requestAnimationFrame(()=>{bild=0;male();});};
/* Zoomt um den Faktor t, der Ort unter (px,py) bleibt dabei stehen. */
const zoome=(t,px=mass.c,py=mass.c)=>{
 const s=mass.f*z.k,ox=z.x+(px-mass.c)/s,oy=z.y+(py-mass.c)/s;
 z.k=Math.min(Math.max(1,MAX/mass.f),Math.max(1,z.k*t));
 const n=mass.f*z.k;z.x=ox-(px-mass.c)/n;z.y=oy-(py-mass.c)/n;maleBald();
};
const schiebe=(dx,dy)=>{const s=mass.f*z.k;z.x-=dx/s;z.y-=dy/s;maleBald();};
const markiere=()=>{
 const p=gewaehlt&&punkte.find(q=>q[2].id===gewaehlt);
 $('k-an').innerHTML=p?`<circle class="an" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="19"/>`:'';
};
const waehle=T=>{
 gewaehlt=T.length?T[0][2].id:'';markiere();
 $('k-wahl').innerHTML=T.length?T.map(p=>eintrag(p[2])).join(''):'<p>Tippe auf einen Punkt, dann erscheint hier die Stelle. Zum Vergrößern zwei Finger auseinanderziehen oder doppelt tippen.</p>';
};

/* ---------- Merkliste und Mehr ---------- */
const zeigeGemerkt=()=>{
 const L=Object.values(gemerkt).filter(g=>g&&g.job).sort((a,b)=>String(b.seit).localeCompare(String(a.seit)));
 $('m-liste').innerHTML=L.map(g=>eintrag(g.job)).join('');$('m-leer').hidden=L.length>0;
};
const zeigeMehr=()=>{
 const q=encodeURIComponent(st.begriff),o=encodeURIComponent(st.mitte),ol=encodeURIComponent(st.mitte.toLowerCase()),r=m=>Math.min(st.radius,m);
 const sl=encodeURIComponent(st.begriff.toLowerCase().replace(/\s+/g,'-')),wo=`bis ${r(100)} km um ${st.mitte}`,w2=`in ${st.mitte}`;
 const L=[['Indeed',wo,`https://de.indeed.com/jobs?q=${q}&l=${o}&radius=${r(100)}&sort=date`],['StepStone',wo,`https://www.stepstone.de/jobs/${sl}/in-${ol}?radius=${r(100)}`],
  ['LinkedIn','letzte 7 Tage',`https://www.linkedin.com/jobs/search/?keywords=${q}&location=${o}&distance=${r(160)}&f_TPR=r604800`],['XING',wo,`https://www.xing.com/jobs/search?keywords=${q}&location=${o}&radius=${r(100)}`],
  ['Glassdoor','mit Gehaltsberichten',`https://www.glassdoor.de/Job/jobs.htm?sc.keyword=${q}`],['Jooble',w2,`https://de.jooble.org/SearchResult?ukw=${q}&rgns=${o}`],
  ['Adzuna',w2,`https://www.adzuna.de/search?q=${q}&w=${o}`],['Talent.com',w2,`https://de.talent.com/jobs?k=${q}&l=${o}`],
  ['Jobware',w2,`https://www.jobware.de/jobs--fuer-${sl}--in-${ol}`],['ingenieur.de (VDI)','bundesweit',`https://jobs.ingenieur.de/jobs?keywords=${q}`],
  ['GoodJobs','Suche dort einstellen','https://goodjobs.eu/jobs'],['jobvector','bundesweit',`https://www.jobvector.de/jobs/${q.replace(/%20/g,'+')}/`],
  ['HeyJobs','Suche dort einstellen','https://www.heyjobs.co/de-de'],['DWA-Stellenmarkt','Wasser, Abwasser, Abfall','https://jobs.dwa.de/'],
  ['Freistaat Thüringen','Karriereportal','https://karriere.thueringen.de/'],['Interamt','öffentlicher Dienst','https://interamt.de/koop/app/trefferliste'],
  ['Meta-Werbung','Werbebibliothek',`https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=DE&search_type=keyword_unordered&q=${encodeURIComponent(st.begriff+' m/w/d')}`],
  ['Meta-Werbung',`Ingenieur ${w2}`,`https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=DE&search_type=keyword_unordered&q=${encodeURIComponent('Ingenieur m/w/d '+st.mitte)}`]];
 $('p-begriff').innerHTML=BEGRIFFE.map(b=>`<option${b===st.begriff?' selected':''}>${esc(b)}</option>`).join('');
 $('p-links').innerHTML=L.map(([n,t,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n)}<small>${esc(t)}</small></a>`).join('');
 const g=jobs.filter(j=>j.chance==='gering'&&km(j)<=st.radius).sort((a,b)=>b.punkte-a.punkte),weg=D.weg||[];
 $('n-gering').textContent=g.length;$('d-gering').hidden=!g.length;$('gering').innerHTML=g.map(eintrag).join('');
 $('n-weg').textContent=weg.length;$('d-weg').hidden=!weg.length;
 $('weg').innerHTML=weg.map(x=>`<p class="weg">${esc(x.titel)}<small>${esc(x.firma)}, ${x.grund?esc(x.grund):`nicht mehr online seit ${esc(x.offline_seit)}`}</small></p>`).join('');
 const jq=Object.values(D.je_quelle||{}).map(Number);
 $('e-stand').textContent=`${D.stand||''}. ${jq.filter(Boolean).length} Quellen, ${jq.reduce((a,b)=>a+b,0).toLocaleString('de-DE')} Anzeigen gesichtet. ${D.knopf?'Neue Daten kommen jeden Tag von deinem PC, oder wenn du unten eine Suche startest.':'Neue Daten kommen einmal am Tag von deinem PC.'}`;
 $('e-neu').textContent=D.knopf?'Jetzt neue Stellen suchen':'Jetzt aktualisieren';
};

/* ---------- Firmen für Initiativbewerbungen ---------- */
const FKM=[25,50,100,150];
const fLeer={radius:50,bereich:'',q:'',nur:'',sort:'passung'};
const firmenListe=(F,mitte,gemerkt)=>{
 const q=F.q.trim().toLowerCase(),weit=f=>(f.km||{})[mitte]??999,alle=(D.firmen||[]).filter(f=>weit(f)<=F.radius);
 const P={bereich:f=>!F.bereich||f.felder.includes(F.bereich),q:f=>!q||[f.name,f.ort,f.was,f.warum,f.rolle,...f.felder.map(k=>FELD[k])].join(' ').toLowerCase().includes(q),
  nur:f=>!F.nur||(F.nur==='hoch'?f.passung==='hoch':F.nur==='initiativ'?f.initiativ:F.nur==='offen'?(f.offen||[]).length:!!gemerkt[f.name])};
 const ohne=x=>alle.filter(f=>Object.keys(P).every(k=>k===x||P[k](f)));
 const L=ohne('').sort((a,b)=>F.sort==='km'?weit(a)-weit(b):(b.passung==='hoch')-(a.passung==='hoch')||weit(a)-weit(b));
 const zahl={};ohne('bereich').forEach(f=>f.felder.forEach(k=>zahl[k]=(zahl[k]||0)+1));
 return {L,zahl,alle,weit};
};
let F={...fLeer,...lies('jobradar-firmen-v1',{})},angeschrieben=lies('jobradar-firmen-liste-v1',{}),offeneFirma='';
if(!FKM.includes(F.radius))F.radius=50;
if(!angeschrieben||typeof angeschrieben!=='object'||Array.isArray(angeschrieben))angeschrieben={};
const FNUR=[['','Alle'],['hoch','Passt sehr gut'],['initiativ','Nennt Initiativbewerbung'],['offen','Hat offene Stellen'],['liste','Angeschrieben']];
const tagText=x=>new Date(x).toLocaleDateString('de-DE');
const firma=(f,weit)=>{
 const an=angeschrieben[f.name],offen=(f.offen||[]).map(finde).filter(Boolean),ziel=web(f.karriere)||web(f.web);
 return `<details class="firma"${f.name===offeneFirma?' open':''} data-f="${esc(f.name)}"><summary><span class="marken"><span class="pille ${f.passung==='hoch'?'hoch':'mittel'}">${f.passung==='hoch'?'Passt sehr gut':'Passt'}</span>${an?`<span class="pille neu">Angeschrieben</span>`:''}${offen.length?`<span class="pille">${anzahl(offen.length,'offene Stelle','offene Stellen')}</span>`:''}</span><b>${esc(f.name)}</b><span class="grau">${esc(f.ort)}, ${weit} km</span><span class="was">${esc(f.was)}</span></summary>
 <div class="firmatext"><h4>Warum du passt</h4><p>${esc(f.warum)}</p><h4>Dafür könntest du dich anbieten</h4><p>${esc(f.rolle)}</p>${f.hinweis?`<h4>Beachte</h4><p>${esc(f.hinweis)}</p>`:''}<p class="grau">${f.felder.map(k=>esc(FELD[k])).join(', ')}. ${f.initiativ?'Die Webseite nennt Initiativbewerbungen.':'Ob Initiativbewerbungen erwünscht sind, steht nicht auf der geprüften Seite. Am besten kurz anrufen.'}</p>
 ${offen.length?`<h4>Gerade ausgeschrieben</h4>${offen.map(j=>`<a class="offen" href="#job-${encodeURIComponent(j.id)}">${esc(j.titel)}<small>${CH[j.chance]}, ${esc(ort(j))}</small></a>`).join('')}`:''}
 <div class="firmaknoepfe"><button type="button" class="knopf" data-an="${esc(f.name)}" aria-pressed="${!!an}">${an?`Angeschrieben am ${tagText(an)}`:'Als angeschrieben merken'}</button>${ziel?`<a class="voll" href="${ziel}" target="_blank" rel="noopener noreferrer">${/karriere|job|stellen|bewerb|career/i.test(f.karriere||'')?'Zur Karriereseite':'Zur Webseite'}</a>`:`<a class="voll" href="https://www.google.com/search?q=${encodeURIComponent(f.name+' '+f.ort+' Karriere')}" target="_blank" rel="noopener noreferrer">Im Netz suchen</a>`}</div></div></details>`;
};
const zeigeFirmen=()=>{
 const {L,zahl,weit}=firmenListe(F,st.mitte,angeschrieben);
 $('i-mitte').innerHTML=MITTEN.map(m=>knopf(m,'um '+m,m===st.mitte)).join('');
 $('i-radius').innerHTML=FKM.map(r=>knopf(r,r+' km',r===F.radius)).join('');
 $('i-bereich').innerHTML='<option value="">Alle Bereiche</option>'+Object.keys(FELD).filter(k=>zahl[k]||k===F.bereich).map(k=>`<option value="${k}"${k===F.bereich?' selected':''}>${esc(FELD[k])} (${zahl[k]||0})</option>`).join('');
 $('i-nur').innerHTML=FNUR.map(([k,t])=>`<option value="${k}"${k===F.nur?' selected':''}>${t}</option>`).join('');
 if($('i-q').value!==F.q)$('i-q').value=F.q;
 $('i-treffer').textContent=`${anzahl(L.length,'Firma','Firmen')} bis ${F.radius} km um ${st.mitte}`;
 $('i-liste').innerHTML=L.map(f=>firma(f,weit(f))).join('');$('i-leer').hidden=L.length>0;
 merk('jobradar-firmen-v1',F);
};

/* ---------- Einzelne Stelle ---------- */
const eur=x=>(Math.round(x/100)*100).toLocaleString('de-DE');
const gehalt=j=>{
 const g=j.geh;
 if(!g)return `<div class="geh vergleich"><b>Keine Gehaltsangabe</b>${j.trainee?'<small>Trainees verdienen meist weniger als eingearbeitete Kollegen, deshalb kein Vergleichswert.</small>':''}</div>`;
 if(g.art==='atlas')return `<div class="geh vergleich"><b>Keine Gehaltsangabe. Üblich im Beruf: ${esc(g.text)}</b><small>${esc(g.info)}. Vergleichswert aus dem Entgeltatlas, nicht von der Firma.</small></div>`;
 const jahr=/Jahr/.test(g.text)?'':g.von===g.bis?`rund ${eur(g.bis)} € im Jahr`:`rund ${eur(g.von)} bis ${eur(g.bis)} € im Jahr`;
 const woher=g.art==='tarif'?`Berechnet aus ${g.info}`:g.quelle==='original'?'Steht im Quelltext der Original-Ausschreibung':g.quelle?`Laut Anzeige bei ${(D.quellen||{})[g.quelle]||g.quelle}`:'Laut Anzeige'+(g.info?`, ${g.info}`:'');
 return `<div class="geh"><b>${esc(g.text)}</b><small>${esc([jahr,woher].filter(Boolean).join('. '))}</small></div>`;
};
const punkteListe=(t,xs,k='')=>xs&&xs.length?`<h4>${t}</h4><ul class="${k}">${xs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
const stelle=j=>{
 const auto=j.chance==='auto',da=jobs.some(x=>x.id===j.id);
 const flags=[[ABS[j.abschluss]],[j.jahre&&`ab ${j.jahre} Jahren Erfahrung`],[j.quer&&'Quereinstieg möglich'],[j.trainee&&'Trainee-Programm'],[j.homeoffice&&'Homeoffice möglich'],[j.fs&&'Führerschein'],[j.reise&&'Reisetätigkeit'],[j.wagen&&'Firmenwagen'],[j.vermittler&&'Personalvermittler','warn'],[j.beworben,'mark']].filter(x=>x[0]);
 const pro=auto?[j.studium,j.einsteiger&&'Spricht Einsteiger oder erste Erfahrung an'].filter(Boolean):j.passt,con=auto?(j.erfahrung?['Nennt mehrjährige Erfahrung']:[]):j.luecken;
 const nennt=(t,xs)=>punkteListe(t,xs)||`<h4>${t}</h4><p class="grau">Nennt die Anzeige nicht oder nicht klar gegliedert.</p>`;
 const F=[['Arbeitszeit',(j.arbeitszeit||[]).join(', ')],['Vertrag',j.befristung],['Eintritt',j.eintritt],['Online seit',j.online_seit],['Branche',BR[j.branche]||'Andere Branche'],['Fachrichtung',FELD[j.feld]],['Quelle',[j.quelle||'ba',...(j.auch_bei||[])].map(q=>(D.quellen||{})[q]||q).join(', ')]].filter(x=>x[1]);
 const weit=Object.entries(j.km||{}).map(([k,v])=>`${v} km von ${k}`).join(', ');
 return `<article class="stelle"><div class="marken"><span class="pille ${esc(j.chance)}">${CH[j.chance]||''}</span>${j.neu&&!D.erster&&da?'<span class="pille neu">Neu</span>':''}${da?'':'<span class="pille">Nicht mehr online</span>'}</div>
 <h3 class="gross">${esc(j.titel)}</h3><p class="firma">${esc(j.firma||'Firma nicht genannt')}</p><p class="grau">${esc(j.ort||'Ort nicht genannt')}${weit?`, ${esc(weit)}`:''}</p>${j.orte?`<p class="grau">Auch in ${esc(j.orte.join(', '))}</p>`:''}
 ${gehalt(j)}${flags.length?`<div class="merkmale">${flags.map(([t,k])=>`<span class="${k||''}">${esc(t)}</span>`).join('')}</div>`:''}
 ${firmenstand(j)}${j.kurz?`<p class="absatz">${esc(j.kurz)}</p>`:''}${nennt('Was du dort machst',j.aufg)}${nennt('Was verlangt wird',j.anf)}
 ${j.fazit?`<h4>Einschätzung</h4><p>${esc(j.fazit)}</p>`:''}${punkteListe(auto?'Passt laut Stichwörtern':'Spricht für dich',pro,'pro')}${punkteListe(auto?'Vorsicht':'Lücken',con,'con')}
 ${j.tipp?`<h4>Fürs Anschreiben</h4><p>${esc(j.tipp)}</p>`:''}
 <dl class="fakten">${F.map(([a,b])=>`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
 ${web(j.original)?`<p class="absatz"><a href="${web(j.original)}" target="_blank" rel="noopener noreferrer">Original-Ausschreibung der Firma</a></p>`:''}
 <button type="button" class="knopf status" id="j-beworben" aria-pressed="${!!(gemerkt[j.id]||{}).beworben}"></button></article>`;
};
const stelleFuss=j=>{
 const g=gemerkt[j.id];
 $('b-fuss').innerHTML=`<button type="button" class="knopf" id="j-merken" aria-pressed="${!!g}">${g?'Gemerkt':'Merken'}</button>${web(j.url)?`<a class="voll" href="${web(j.url)}" target="_blank" rel="noopener noreferrer">Zur Anzeige</a>`:''}`;
 const b=$('j-beworben');b.textContent=g&&g.beworben?`Beworben am ${new Date(g.beworben).toLocaleDateString('de-DE')}`:'Als beworben markieren';b.setAttribute('aria-pressed',String(!!(g&&g.beworben)));
 $('j-merken').onclick=()=>{if(gemerkt[j.id])delete gemerkt[j.id];else gemerkt[j.id]={job:j,seit:new Date().toISOString()};sichern(j);};
 b.onclick=()=>{const a=gemerkt[j.id]||{job:j,seit:new Date().toISOString()};a.beworben=a.beworben?'':new Date().toISOString();gemerkt[j.id]=a;sichern(j);};
};
const sichern=j=>{merk('jobradar-merkliste-v1',gemerkt);stelleFuss(j);zeige();zeigeGemerkt();if(ansicht==='karte')zeichne();};

/* ---------- Wege: Adresse nach # bestimmt, was zu sehen ist; so klappt die Zurück-Taste ---------- */
const ANSICHTEN=['stellen','karte','firmen','gemerkt','mehr'];
let ansicht='',schritte=0,hoehe={},ausloeser=null;
const wege=()=>{
 const h=location.hash.slice(1),blatt=$('blatt');
 const id=h.startsWith('job-')?(()=>{try{return decodeURIComponent(h.slice(4));}catch(e){return '';}})():'';
 const j=id&&finde(id),filter=h==='filter';
 if(!j&&!filter){
  const neu=ANSICHTEN.includes(h)?h:'stellen';
  if(!blatt.hidden){blatt.hidden=true;document.body.classList.remove('fest');$('app').inert=false;if(ausloeser&&document.contains(ausloeser))ausloeser.focus({preventScroll:true});}
  if(neu!==ansicht)wechsel(neu);
  return;
 }
 if(!ansicht)wechsel('stellen');
 if(blatt.hidden)ausloeser=document.activeElement;
 blatt.hidden=false;document.body.classList.add('fest');$('app').inert=true;
 $('b-filterform').hidden=!filter;$('b-inhalt').hidden=filter;
 if(filter){$('b-titel').textContent='Filter';$('b-fuss').innerHTML='<button type="button" class="knopf" id="b-leeren">Zurücksetzen</button><button type="button" class="voll" id="b-zeigen"></button>';
  $('b-leeren').onclick=()=>setze({...START,q:st.q,chance:st.chance});$('b-zeigen').onclick=zurueck;zeige();}
 else{$('b-titel').textContent=j.firma||'Stelle';$('b-inhalt').innerHTML=stelle(j);$('b-inhalt').scrollTop=0;stelleFuss(j);}
 $('b-titel').focus({preventScroll:true});
};
const wechsel=neu=>{
 if(ansicht)hoehe[ansicht]=window.scrollY;
 ansicht=neu;
 for(const a of ANSICHTEN){$('v-'+a).hidden=a!==neu;}
 document.querySelectorAll('#leiste a').forEach(a=>a.getAttribute('href')==='#'+neu?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 ({stellen:zeige,karte:zeichne,firmen:zeigeFirmen,gemerkt:zeigeGemerkt,mehr:zeigeMehr})[neu]();
 window.scrollTo(0,hoehe[neu]||0);
};
const zurueck=()=>{if(schritte>0)history.back();else{history.replaceState({n:0},'','#'+(ansicht||'stellen'));wege();}};
if(history.state&&history.state.n)schritte=history.state.n;else history.replaceState({n:0},'');
window.addEventListener('popstate',()=>{if(history.state)schritte=history.state.n||0;});
window.addEventListener('hashchange',()=>{if(!history.state)history.replaceState({n:++schritte},'');if(jobs.length)wege();});

/* ---------- Bedienung ---------- */
const klick=(id,tu)=>$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(b)tu(b.dataset.v);});
klick('f-chance',v=>setze({chance:v}));
for(const id of ['tog','branchen','felder'])klick('f-'+id,v=>{setze({[id]:st[id].includes(v)?st[id].filter(x=>x!==v):[...st[id],v]});document.querySelector(`#f-${id} [data-v="${v}"]`)?.focus({preventScroll:true});});
klick('f-radius',v=>setze({radius:+v}));klick('f-mitte',v=>setze({mitte:v}));
klick('k-radius',v=>{halt();ganz();setze({radius:+v});zeichne();});klick('k-mitte',v=>{halt();ganz();setze({mitte:v});zeichne();});
klick('k-zoom',v=>{halt();if(v==='ganz'){ganz();maleBald();}else gleite(v==='rein'?2:.5);});
const setzeF=o=>{Object.assign(F,o);zeigeFirmen();};
klick('i-radius',v=>setzeF({radius:+v}));klick('i-mitte',v=>{setze({mitte:v});zeigeFirmen();});
for(const k of ['bereich','nur'])$('i-'+k).addEventListener('change',e=>setzeF({[k]:e.target.value}));
$('i-q').addEventListener('input',e=>setzeF({q:e.target.value}));
$('i-weg').addEventListener('click',()=>setzeF({...fLeer,radius:150}));
$('i-liste').addEventListener('click',e=>{
 const b=e.target.closest('[data-an]');
 if(b){const n=b.dataset.an;if(angeschrieben[n])delete angeschrieben[n];else angeschrieben[n]=new Date().toISOString();merk('jobradar-firmen-liste-v1',angeschrieben);offeneFirma=n;zeigeFirmen();return;}
 const s=e.target.closest('summary');if(s)offeneFirma=s.parentElement.open?'':s.parentElement.dataset.f;
});
for(const k of WAHL)$('f-'+k).addEventListener('change',e=>setze({[k]:typeof START[k]==='number'?+e.target.value:e.target.value}));
$('f-sort').addEventListener('change',e=>setze({sort:e.target.value}));
$('f-q').addEventListener('input',e=>setze({q:e.target.value}));
$('b-filter').addEventListener('click',()=>{location.hash='filter';});
$('b-zu').addEventListener('click',zurueck);
$('leer-weg').addEventListener('click',()=>setze({...START}));
$('weiter').addEventListener('click',()=>{menge+=SEITE;zeige();});
$('p-begriff').addEventListener('change',e=>{st.begriff=e.target.value;zeigeMehr();merk('jobradar-app-filter-v1',st);});
const stelleIn=e=>{const r=$('karte').getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
let gezogen=false;
$('karte').addEventListener('click',e=>{
 if(gezogen){gezogen=false;return;}
 const [x,y]=stelleIn(e),T=punkte.map(p=>[Math.hypot(p[0]-x,p[1]-y),p]).filter(t=>t[0]<24).sort((a,b)=>a[0]-b[0]);
 if(!T.length)return waehle([]);
 const j=T[0][1][2];
 // liegen die Punkte weit genug auseinander, zählt genau der angetippte, sonst alle an diesem Ort
 waehle(mass.einzeln?[T[0][1]]:punkte.filter(p=>p[2].lat===j.lat&&p[2].lon===j.lon).sort((a,b)=>(b[2]===j)-(a[2]===j)).slice(0,12));
});
/* Doppelt tippen zoomt an diese Stelle heran */
let tipp=[0,0,0];
$('karte').addEventListener('click',e=>{
 const [x,y]=stelleIn(e),t=performance.now();
 if(t-tipp[0]<320&&Math.hypot(x-tipp[1],y-tipp[2])<30){gleite(2.4,x,y);tipp=[0,0,0];}else tipp=[t,x,y];
});
const ruhig=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let lauf=0;
const halt=()=>{cancelAnimationFrame(lauf);lauf=0;};
/* Zoomt weich statt in einem Sprung */
const gleite=(ziel,x=mass.c,y=mass.c)=>{
 halt();if(ruhig)return zoome(ziel,x,y);
 const t0=performance.now();let war=1;
 const tu=t=>{const p=Math.min(1,Math.max(0,(t-t0)/220)),n=Math.pow(ziel,1-(1-p)**3);zoome(n/war,x,y);war=n;lauf=p<1?requestAnimationFrame(tu):0;};
 lauf=requestAnimationFrame(tu);
};
/* Finger: zwei zoomen und schieben, einer schiebt, sobald gezoomt ist. Sonst scrollt er wie gewohnt die Seite.
   Wichtig: Das svg nimmt keine Finger an (pointer-events im CSS). Es wird beim Zoomen ständig ersetzt, und eine Geste endet, wenn ihr Element verschwindet. */
let finger=null,tempo=[0,0,0];
const griff=e=>{
 const T=[...e.touches].slice(0,2).map(stelleIn);
 finger=T.length?{n:T.length,x:T.reduce((a,p)=>a+p[0],0)/T.length,y:T.reduce((a,p)=>a+p[1],0)/T.length,d:T.length>1?Math.hypot(T[0][0]-T[1][0],T[0][1]-T[1][1]):0}:null;
};
$('karte').addEventListener('touchstart',e=>{halt();tempo=[0,0,0];if(e.touches.length>1&&e.cancelable)e.preventDefault();griff(e);},{passive:false});
$('karte').addEventListener('touchmove',e=>{
 const v=finger;if(!v||v.n<2&&z.k<=1.01)return;
 if(e.cancelable)e.preventDefault();
 griff(e);if(!finger||finger.n!==v.n)return;
 if(v.d>10&&finger.d>10)zoome(finger.d/v.d,v.x,v.y);
 const dx=finger.x-v.x,dy=finger.y-v.y,t=performance.now(),dt=Math.max(1,t-tempo[2]);
 schiebe(dx,dy);
 tempo=v.n===1&&dt<80?[tempo[0]*.6+dx/dt*.4,tempo[1]*.6+dy/dt*.4,t]:[0,0,t];
},{passive:false});
$('karte').addEventListener('touchcancel',griff);
$('karte').addEventListener('touchend',e=>{
 griff(e);
 // loslassen mit Schwung: die Karte läuft kurz nach
 let [vx,vy,t]=tempo;if(finger||ruhig||performance.now()-t>60||Math.hypot(vx,vy)<.15)return;
 let vor=performance.now();
 const tu=n=>{const d=Math.min(40,Math.max(0,n-vor));vor=n;schiebe(vx*d,vy*d);const b=Math.pow(.995,d);vx*=b;vy*=b;lauf=Math.hypot(vx,vy)>.03?requestAnimationFrame(tu):0;};
 lauf=requestAnimationFrame(tu);
});
/* Maus: Rad zoomt, Ziehen schiebt */
$('karte').addEventListener('wheel',e=>{
 if(e.deltaY>0&&z.k<=1.01)return;
 e.preventDefault();zoome(Math.exp(-Math.max(-120,Math.min(120,e.deltaY))/300),...stelleIn(e));
},{passive:false});
let maus=null;
$('karte').addEventListener('mousedown',e=>{gezogen=false;if(z.k>1.01&&!e.button){maus=[e.clientX,e.clientY,0];e.preventDefault();}});
window.addEventListener('mousemove',e=>{
 if(!maus)return;
 const dx=e.clientX-maus[0],dy=e.clientY-maus[1];maus=[e.clientX,e.clientY,maus[2]+Math.abs(dx)+Math.abs(dy)];
 if(maus[2]>4)gezogen=true;
 schiebe(dx,dy);
});
window.addEventListener('mouseup',()=>{maus=null;});
$('leiste').addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.getAttribute('href')==='#'+ansicht){e.preventDefault();window.scrollTo({top:0});}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('blatt').hidden)zurueck();});
let breite=0;
new ResizeObserver(()=>{const b=$('karte').clientWidth;if(b&&b!==breite){breite=b;if(ansicht==='karte')zeichne();}}).observe($('karte'));

/* ---------- Start ---------- */
let paketJetzt=null;
const zeigeNur=id=>{for(const x of ['sperre','hinweis','app'])$(x).hidden=x!==id;};
const los=d=>{const erst=!jobs.length;uebernehmen(d);zeigeNur('app');if(erst)setTimeout(verfolge,0);if(ansicht)({stellen:zeige,karte:zeichne,firmen:zeigeFirmen,gemerkt:zeigeGemerkt,mehr:zeigeMehr})[ansicht]();wege();};
const problem=t=>{$('h-text').textContent=t;$('h-neu').hidden=false;zeigeNur('hinweis');};
const start=async()=>{
 $('h-neu').hidden=true;$('h-text').textContent='Stellen werden geladen …';
 if(!window.crypto?.subtle||!window.DecompressionStream)return problem('Dieser Browser ist zu alt für die App. Bitte Chrome aktualisieren.');
 const s=await schluesselHolen(),alt=s&&await gespeichert();
 if(alt){try{const p=await holen(alt);if(s.salz===hex(p.salz)){los(await oeffnen(s.key,p));auffrischen(false);return;}}catch(e){}}
 try{paketJetzt=await holen();}catch(e){return problem('Die Daten sind gerade nicht erreichbar. Prüfe deine Internetverbindung.');}
 if(s&&s.salz===hex(paketJetzt.salz)){try{return los(await oeffnen(s.key,paketJetzt));}catch(e){}}
 if(s)$('s-text').textContent='Das Passwort wurde am PC neu festgelegt. Bitte gib das neue ein.';
 zeigeNur('sperre');
};
$('s-form').addEventListener('submit',async e=>{
 e.preventDefault();const b=$('s-ok'),pw=$('s-pw').value.trim().normalize('NFC');if(!pw)return;
 b.disabled=true;b.textContent='Wird geöffnet …';
 let d=null,key=null;
 try{paketJetzt=await holen();}catch(x){}
 try{key=await ableiten(pw,paketJetzt);d=await oeffnen(key,paketJetzt);}catch(x){}
 b.disabled=false;b.textContent='Öffnen';
 if(!d){$('s-text').textContent='Das Passwort stimmt nicht. Achte auf Bindestriche und Kleinschreibung.';$('s-pw').select();return;}
 $('s-pw').value='';await schluesselMerken({key,salz:hex(paketJetzt.salz)});los(d);
});
$('s-zeig').addEventListener('change',e=>{$('s-pw').type=e.target.checked?'text':'password';});
$('h-neu').addEventListener('click',start);
const auffrischen=async laut=>{
 const alt=D.stand;
 try{const p=await holen(),s=await schluesselHolen();
  if(!s||s.salz!==hex(p.salz)){location.reload();return;}
  const d=await oeffnen(s.key,p);geholt=Date.now();
  if(d.stand!==alt){if($('blatt').hidden)los(d);else{uebernehmen(d);zeige();}}
  if(laut)$('e-text').textContent=p.alt?'Keine Verbindung, es bleibt beim letzten Stand.':d.stand!==alt?'Neue Daten geladen.':'Du hast schon den neuesten Stand.';
 }catch(e){if(laut)$('e-text').textContent='Hat nicht geklappt. Prüfe deine Internetverbindung.';}
};
/* Knopf „Jetzt neue Stellen suchen“: Die App hinterlegt den Wunsch bei GitHub, der PC schaut alle paar Minuten nach und sucht dann. */
const merker=async neu=>{
 const k=D.knopf,r=await fetch(`https://api.github.com/repos/${k.repo}/issues/${k.nr}`,{cache:'no-store',method:neu?'PATCH':'GET',signal:AbortSignal.timeout(20000),
  headers:{Authorization:'Bearer '+k.token,Accept:'application/vnd.github+json',...(neu?{'Content-Type':'application/json'}:{})},body:neu?JSON.stringify({body:JSON.stringify(neu)}):undefined});
 if(!r.ok)throw Object.assign(new Error('GitHub '+r.status),{status:r.status});
 return JSON.parse((await r.json()).body||'{}');
};
const uhr=x=>new Date(x).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}),alt=x=>(Date.now()-new Date(x))/6e4;
let wunsch=lies('jobradar-wunsch-v1',''),takt=0;
const sage=(t,fertig)=>{$('e-text').textContent=t;$('e-neu').disabled=!fertig;if(fertig){wunsch='';merk('jobradar-wunsch-v1','');}};
const netz=x=>x.status===401||x.status===403||x.status===404?'Der Zugang zum PC ist abgelaufen oder ungültig. Bitte am PC „einrichten-knopf“ neu ausführen.':'Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.';
const verfolge=async()=>{
 clearTimeout(takt);if(!wunsch||!D.knopf)return;
 try{
  const b=await merker();
  if(b.erledigt!==wunsch&&b.wunsch!==wunsch)return sage('Der Auftrag wurde ersetzt. Tippe noch einmal, wenn du suchen willst.',true);
  if(b.erledigt===wunsch){
   if(b.stand==='fehler')return sage('Die Suche am PC hat nicht geklappt. Versuche es später noch einmal.',true);
   if(D.stand!==b.daten)await auffrischen(false);
   if(D.stand===b.daten)return sage('Fertig, die neuen Daten sind da.',true);
   if(alt(b.seit)>15)return sage('Die Suche ist fertig, die neuen Daten kommen beim nächsten Öffnen der App.',true);
   sage('Die Suche ist fertig, die neuen Daten werden geladen …');
  }else if(b.stand==='läuft')sage(alt(b.seit)>45?'Die Suche dauert ungewöhnlich lange. Schau am PC nach, ob er noch läuft.':`Dein PC sucht seit ${uhr(b.seit)} Uhr. Das dauert etwa 10 Minuten, du kannst die App so lange schließen.`,alt(b.seit)>45);
  else sage(alt(wunsch)>8?'Dein PC hat sich noch nicht gemeldet. Ist er aus oder im Ruhezustand, sucht er, sobald er wieder läuft.':`Auftrag um ${uhr(wunsch)} Uhr gesendet. Dein PC schaut alle paar Minuten nach.`);
 }catch(x){if(x.status)return sage(netz(x),true);$('e-text').textContent='Gerade keine Verbindung, ich versuche es gleich wieder.';}
 if(wunsch)takt=setTimeout(()=>{if(!document.hidden)verfolge();},15000);
};
$('e-neu').addEventListener('click',async()=>{
 if(!D.knopf){$('e-text').textContent='Wird geladen …';return auffrischen(true);}
 sage('Auftrag wird gesendet …');
 try{
  const b=await merker();
  if(b.wunsch&&b.wunsch!==b.erledigt&&alt(b.wunsch)<720)wunsch=b.wunsch;
  else{wunsch=new Date().toISOString();await merker({...b,wunsch,stand:'wartet'});}
  merk('jobradar-wunsch-v1',wunsch);verfolge();
 }catch(x){sage(netz(x),true);}
});
$('e-sperren').addEventListener('click',async()=>{await schluesselWeg();history.replaceState({n:0},'','#stellen');location.reload();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&wunsch&&jobs.length)verfolge();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&jobs.length&&$('blatt').hidden&&Date.now()-geholt>30*60e3)auffrischen(false);});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
start();
}
