'use strict';
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const web=u=>/^https?:\/\//i.test(u||'')?esc(u):'';
const FELD={ee:'Erneuerbare Energien & PV',netze:'Netze & Versorger',vertrieb:'Vertrieb & Beratung',umwelt:'Umwelttechnik',sonstige:'Sonstige'};
const CH={hoch:'Gute Chance',mittel:'Versuch wert',auto:'Vorauswahl',gering:'Geringe Chance'};
const RANG={hoch:0,mittel:1,auto:2,gering:3};
const ABS={studium:'Studium verlangt',beides:'Studium oder Ausbildung',ausbildung:'Ausbildung genügt'};
const STAEDTE=[['Erfurt',50.985,11.03],['Weimar',50.98,11.33],['Gera',50.88,12.08],['Saalfeld',50.65,11.36],['Suhl',50.61,10.69],['Eisenach',50.98,10.32],['Leipzig',51.34,12.37],['Halle',51.48,11.97],['Zwickau',50.72,12.49],['Chemnitz',50.83,12.92],['Dresden',51.05,13.74],['Nürnberg',49.45,11.08],['Bamberg',49.9,10.9],['Würzburg',49.79,9.95],['Kassel',51.31,9.5],['Magdeburg',52.12,11.63],['Berlin',52.52,13.4],['Hannover',52.37,9.73],['Frankfurt',50.11,8.68],['Regensburg',49.01,12.1]];
const BEGRIFFE=['Umwelttechnik','Photovoltaik','Erneuerbare Energien','Projektingenieur','Energieberater','Technischer Vertrieb','Trainee'];
const TAGE=x=>Math.floor((Date.now()-new Date(x+'T00:00'))/864e5);
const TOG={neu:['Neu',j=>j.neu],geh:['Mit Gehaltsangabe',j=>j.geh&&j.geh.art!=='atlas'],quer:['Quereinstieg möglich',j=>j.quer],einst:['Für Einsteiger',j=>j.einsteiger||j.trainee],ohneerf:['Ohne mehrjährige Erfahrung',j=>!j.erfahrung&&!((j.jahre||0)>2)],home:['Homeoffice',j=>j.homeoffice],reise:['Ohne Reisetätigkeit',j=>!j.reise],wagen:['Firmenwagen',j=>j.wagen],direkt:['Ohne Personalvermittler',j=>!j.vermittler],trainee:['Trainee-Programme',j=>j.trainee]};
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
const eintrag=j=>{
 const g=gemerkt[j.id],da=jobs.some(x=>x.id===j.id),satz=j.kurz||j.fazit||(j.aufg||[])[0];
 return `<a class="eintrag" href="#job-${encodeURIComponent(j.id)}"><div class="marken"><span class="pille ${esc(j.chance)}">${CH[j.chance]||''}</span>${j.neu&&!D.erster&&da?'<span class="pille neu">Neu</span>':''}${g?`<span class="pille">${g.beworben?'Beworben':'Gemerkt'}</span>`:''}${j.beworben&&!(g&&g.beworben)?`<span class="pille">${esc(j.beworben)}</span>`:''}${da?'':'<span class="pille">Nicht mehr online</span>'}</div><h3>${esc(j.titel)}</h3><p>${esc(j.firma||'Firma nicht genannt')}</p><p>${esc(ort(j))}</p>${geld(j)}${satz?`<p class="satz">${esc(satz)}</p>`:''}</a>`;
};
const knopf=(v,t,an,n)=>`<button type="button" data-v="${esc(v)}" aria-pressed="${an}">${esc(t)}${n===undefined?'':` <small>${n}</small>`}</button>`;
const mitte=j=>j.geh?(j.geh.mitte||(j.geh.von+j.geh.bis)/2):0;
const SORT={chance:(a,b)=>RANG[a.chance]-RANG[b.chance]||b.punkte-a.punkte,neu:(a,b)=>String(b.online_iso||'').localeCompare(String(a.online_iso||''))||RANG[a.chance]-RANG[b.chance],km:(a,b)=>km(a)-km(b)||RANG[a.chance]-RANG[b.chance],geh:(a,b)=>((b.geh&&b.geh.art!=='atlas')-(a.geh&&a.geh.art!=='atlas'))||mitte(b)-mitte(a)};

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
const zeichne=()=>{
 const K=jobs.filter(j=>km(j)<=st.radius),W=$('karte').clientWidth;
 $('k-radius').innerHTML=RADIEN.map(r=>knopf(r,r+' km',r===st.radius)).join('');
 $('k-mitte').innerHTML=MITTEN.map(m=>knopf(m,'um '+m,m===st.mitte)).join('');
 const gut=K.filter(j=>j.chance==='hoch'||j.chance==='mittel').length;
 $('befund').textContent=`${anzahl(K.length,'Stelle','Stellen')}, davon ${gut||'keine'} mit realistischer Chance`;
 if(!W)return;
 const c=W/2,R=W/2-14,f=R/st.radius,[la0,lo0]=D.mitten[st.mitte],co=Math.cos(la0*Math.PI/180);
 const xy=(la,lo)=>[(lo-lo0)*co*111.32*f,-(la-la0)*111.2*f];
 const alle=RADIEN.filter(r=>r<=st.radius),ringe=alle.filter((r,i)=>r===st.radius||(r-(alle[i-1]||0))*f>26&&(st.radius-r)*f>26);
 const belegt=[[c-40,c-20,c+40,c+50]],stadt=[];
 for(const [n,la,lo] of STAEDTE){
  if(n===st.mitte)continue;
  const [x,y]=xy(la,lo);if(Math.hypot(x,y)>R*.93)continue;
  const b=n.length*7.6,links=x+b+24>R,l=links?[c+x-b-22,c+y-9,c+x-18,c+y+9]:[c+x+18,c+y-9,c+x+b+22,c+y+9];
  if(belegt.some(o=>l[0]<o[2]&&l[2]>o[0]&&l[1]<o[3]&&l[3]>o[1]))continue;
  belegt.push(l);stadt.push(`<text x="${(links?l[2]:l[0]).toFixed(1)}" y="${(c+y+4.5).toFixed(1)}" text-anchor="${links?'end':'start'}">${n}</text>`);
 }
 const zahl={};punkte=[];
 const P=K.filter(j=>j.lat).sort((a,b)=>RANG[a.chance]-RANG[b.chance]).map(j=>{
  const k=j.lat.toFixed(2)+j.lon.toFixed(2),n=zahl[k]=(zahl[k]??-1)+1,w=n*2.4,d=n?4.2*Math.sqrt(n):0;
  let [x,y]=xy(j.lat,j.lon);x+=d*Math.cos(w);y+=d*Math.sin(w);
  const m=Math.hypot(x,y);if(m>R){x*=R/m;y*=R/m;}
  punkte.push([c+x,c+y,j]);
  return `<circle class="p ${esc(j.chance)}" cx="${(c+x).toFixed(1)}" cy="${(c+y).toFixed(1)}" r="${j.chance==='hoch'?7:j.chance==='mittel'?5.5:3}"/>`;
 }).reverse().join('');
 $('karte').innerHTML=`<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="Karte mit ${K.length} Stellen bis ${st.radius} km um ${esc(st.mitte)}">${ringe.slice().reverse().map(r=>`<circle class="ring" cx="${c}" cy="${c}" r="${(r*f).toFixed(1)}"/>`).join('')}${stadt.join('')}<text x="${c}" y="${c+40}" text-anchor="middle" font-weight="700">${esc(st.mitte)}</text>${P}<circle class="herz" cx="${c}" cy="${c}" r="3"/>${ringe.map(r=>`<text class="ringtext" x="${c}" y="${(c-r*f+4).toFixed(1)}" text-anchor="middle">${r} km</text>`).join('')}<g id="k-an"></g></svg>`;
 waehle(punkte.filter(p=>p[2].id===gewaehlt));
};
let punkte=[];
const waehle=T=>{
 $('k-an').innerHTML=T.slice(0,1).map(([x,y])=>`<circle class="an" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13"/>`).join('');
 gewaehlt=T.length?T[0][2].id:'';
 $('k-wahl').innerHTML=T.length?T.map(p=>eintrag(p[2])).join(''):'<p>Tippe auf einen Punkt, dann erscheinen hier die Stellen an diesem Ort.</p>';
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
 $('weg').innerHTML=weg.map(x=>`<p class="weg">${esc(x.titel)}<small>${esc(x.firma)}, nicht mehr online seit ${esc(x.offline_seit)}</small></p>`).join('');
 const jq=Object.values(D.je_quelle||{}).map(Number);
 $('e-stand').textContent=`${D.stand||''}. ${jq.filter(Boolean).length} Quellen, ${jq.reduce((a,b)=>a+b,0).toLocaleString('de-DE')} Anzeigen gesichtet. Neue Daten kommen einmal am Tag von deinem PC.`;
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
 ${j.kurz?`<p class="absatz">${esc(j.kurz)}</p>`:''}${nennt('Was du dort machst',j.aufg)}${nennt('Was verlangt wird',j.anf)}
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
const ANSICHTEN=['stellen','karte','gemerkt','mehr'];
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
 ({stellen:zeige,karte:zeichne,gemerkt:zeigeGemerkt,mehr:zeigeMehr})[neu]();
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
klick('k-radius',v=>{setze({radius:+v});zeichne();});klick('k-mitte',v=>{setze({mitte:v});zeichne();});
for(const k of WAHL)$('f-'+k).addEventListener('change',e=>setze({[k]:typeof START[k]==='number'?+e.target.value:e.target.value}));
$('f-sort').addEventListener('change',e=>setze({sort:e.target.value}));
$('f-q').addEventListener('input',e=>setze({q:e.target.value}));
$('b-filter').addEventListener('click',()=>{location.hash='filter';});
$('b-zu').addEventListener('click',zurueck);
$('leer-weg').addEventListener('click',()=>setze({...START}));
$('weiter').addEventListener('click',()=>{menge+=SEITE;zeige();});
$('p-begriff').addEventListener('change',e=>{st.begriff=e.target.value;zeigeMehr();merk('jobradar-app-filter-v1',st);});
$('karte').addEventListener('click',e=>{
 const r=$('karte').getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
 const T=punkte.map(p=>[Math.hypot(p[0]-x,p[1]-y),p]).filter(t=>t[0]<24).sort((a,b)=>a[0]-b[0]);
 if(!T.length)return waehle([]);
 const [,[,,j]]=T[0];
 waehle(punkte.filter(p=>p[2].lat===j.lat&&p[2].lon===j.lon).sort((a,b)=>(b[2]===j)-(a[2]===j)).slice(0,12));
});
$('leiste').addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.getAttribute('href')==='#'+ansicht){e.preventDefault();window.scrollTo({top:0});}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('blatt').hidden)zurueck();});
let breite=0;
new ResizeObserver(()=>{const b=$('karte').clientWidth;if(b&&b!==breite){breite=b;if(ansicht==='karte')zeichne();}}).observe($('karte'));

/* ---------- Start ---------- */
let paketJetzt=null;
const zeigeNur=id=>{for(const x of ['sperre','hinweis','app'])$(x).hidden=x!==id;};
const los=d=>{uebernehmen(d);zeigeNur('app');if(ansicht)({stellen:zeige,karte:zeichne,gemerkt:zeigeGemerkt,mehr:zeigeMehr})[ansicht]();wege();};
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
$('e-neu').addEventListener('click',()=>{$('e-text').textContent='Wird geladen …';auffrischen(true);});
$('e-sperren').addEventListener('click',async()=>{await schluesselWeg();history.replaceState({n:0},'','#stellen');location.reload();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&jobs.length&&$('blatt').hidden&&Date.now()-geholt>30*60e3)auffrischen(false);});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
start();
}
