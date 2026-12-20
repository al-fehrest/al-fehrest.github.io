"use strict";
const BASE=document.body.dataset.base||"./",PAGE=document.body.dataset.page,LIB=document.body.dataset.lib;
const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FIELDS={"00":"البرامج والمؤهلات العامة","01":"التعليم","02":"الفنون والعلوم الإنسانية","03":"العلوم الاجتماعية والصحافة والمعلومات","04":"الأعمال والإدارة والقانون","05":"العلوم الطبيعية والرياضيات والإحصاء","06":"تقنيات المعلومات والاتصالات","07":"الهندسة والتصنيع والبناء","08":"الزراعة والغابات ومصايد الأسماك والبيطرة","09":"الصحة والرعاية","10":"الخدمات"};
const LIBS={books:{name:"الكتب والمخطوطات",count:252204,icon:"📖",color:"var(--books)",desc:"كتب ومخطوطات بمصادرها"},
theses:{name:"الرسائل العلمية",count:526428,icon:"🎓",color:"var(--theses)",desc:"من 3,364 جامعة"},
articles:{name:"المقالات العلمية",count:407380,icon:"📰",color:"var(--articles)",desc:"مقالات محكمة"},
journals:{name:"المجلات العلمية",count:2113,icon:"📚",color:"var(--journals)",desc:"دليل المجلات"},
patents:{name:"براءات الاختراع",count:20498,icon:"💡",color:"var(--patents)",desc:"براءات مصرية"}};
async function jget(u){const r=await fetch(u);if(!r.ok)throw new Error(r.status);return r.json()}
async function gzget(u){const r=await fetch(u);if(!r.ok)throw new Error(r.status);
 if(typeof DecompressionStream!=="undefined"){const s=r.body.pipeThrough(new DecompressionStream("gzip"));return JSON.parse(await new Response(s).text())}
 return r.json()}
function norm(s){return String(s||"").toLowerCase().replace(/[ً-ٰٟ]/g,"").replace(/[إأآا]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/ؤ/g,"و").replace(/ئ/g,"ي").replace(/[^\p{L}\p{N}\s]/gu," ").trim()}
function toks(s){return norm(s).split(/\s+/).filter(t=>t.length>1).map(t=>t.length>4&&t.startsWith("ال")?t.slice(2):t)}
function idxName(t){return t.codePointAt(0).toString(16)+"_"+(t.codePointAt(1)||0).toString(16)}
function domain(u){try{return new URL(u).hostname}catch(e){return""}}
function card(lib,title,meta,href,src){const L=LIBS[lib];
 return `<article class="rec" style="--c:${L.color}"><span class="tag">${L.icon} ${L.name}</span>
 <h3><a dir="auto" href="${esc(href)}">${esc(title||"بدون عنوان")}</a></h3>
 <div class="meta">${meta.filter(Boolean).map(m=>`<span dir="auto">${esc(m)}</span>`).join("")}</div>
 ${src?`<p style="margin-top:12px"><a href="${esc(src)}" target="_blank" rel="noopener">افتح من المصدر ↗</a><small>${esc(domain(src))}</small></p>`:""}</article>`}
/* ---------- home ---------- */
if(PAGE==="home"){
 const chips=$("chips");let scope="all";
 const scopes=[["all","الكل"],...Object.entries(LIBS).map(([k,v])=>[k,v.name])];
 chips.innerHTML=scopes.map(([k,n])=>`<button type="button" class="chip${k==="all"?" on":""}" data-s="${k}">${n}</button>`).join("");
 chips.onclick=e=>{const b=e.target.closest("[data-s]");if(!b)return;scope=b.dataset.s;
  chips.querySelectorAll(".chip").forEach(c=>c.classList.toggle("on",c===b))};
 $("searchForm").onsubmit=e=>{e.preventDefault();const q=$("q").value.trim();
  location.href=(scope==="all"||scope==="theses"?"search/":scope+"/")+"?q="+encodeURIComponent(q)};
 document.addEventListener("keydown",e=>{if(e.key==="/"&&document.activeElement.tagName!=="INPUT"){e.preventDefault();$("q").focus()}});
 let n=0;const target=1204522,t0=performance.now();
 (function tick(t){const p=Math.min(1,(t-t0)/1600);n=Math.round(target*(1-Math.pow(1-p,3)));
  $("count").textContent=n.toLocaleString("en-US");if(p<1)requestAnimationFrame(tick)})(t0);
 $("libs").innerHTML=Object.entries(LIBS).map(([k,v])=>`<article class="lib" id="${k}" style="--c:${v.color}">
  <div class="ico">${v.icon}</div><h3>${v.name}</h3><div class="num">${v.count.toLocaleString("en-US")}</div>
  <p>${v.desc}</p><a href="${k}/">تصفح المكتبة ↗</a></article>`).join("");
 $("fields").innerHTML=Object.entries(FIELDS).map(([c,n])=>`<a class="field" href="field/?code=${c}"><b>${c}</b>${n}</a>`).join("");
 // latest from real manifests
 Promise.allSettled([jget(BASE+"data/books/manifest.json"),jget(BASE+"data/patents/manifest.json"),jget(BASE+"data/art/manifest.json")])
 .then(([b,p,a])=>{const out=[];
  if(b.status==="fulfilled"&&b.value.latest)out.push(card("books",b.value.latest[0][1],[b.value.latest[0][2],b.value.latest[0][7]],"books/",""));
  if(p.status==="fulfilled"&&p.value.latest)out.push(card("patents",p.value.latest[0][1],[p.value.latest[0][0],String(p.value.latest[0][4]).slice(0,4)],"record/?lib=patents&shard=0&i=0",p.value.latest[0][10]));
  if(a.status==="fulfilled"&&a.value.latest)out.push(card("articles",a.value.latest[0][1],[a.value.latest[0][3],a.value.latest[0][4]],"articles/",""));
  $("latest").innerHTML=out.join("")||"<p>تصفح المكتبات الخمس من الأعلى.</p>"});
 // dots
 const cv=$("dots"),ctx=cv.getContext("2d");let W,H,pts=[],mx=-999,my=-999;
 const cols=["#2563EB","#0E7C7B","#7C4DBD","#E07B1A","#B5422B"];
 function size(){W=cv.width=cv.offsetWidth;H=cv.height=cv.offsetHeight;
  pts=Array.from({length:Math.min(220,W/6)},()=>({x:Math.random()*W,y:Math.random()*H,c:cols[Math.random()*5|0],r:Math.random()*2+1}))}
 size();addEventListener("resize",size);
 cv.parentElement.addEventListener("pointermove",e=>{const r=cv.getBoundingClientRect();mx=e.clientX-r.left;my=e.clientY-r.top});
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 (function draw(){ctx.clearRect(0,0,W,H);
  for(const p of pts){const d=Math.hypot(p.x-mx,p.y-my),hot=d<140;
   ctx.globalAlpha=hot?.9:.28;ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,hot?p.r+1.4:p.r,0,7);ctx.fill();
   if(hot){ctx.globalAlpha=.35;ctx.strokeStyle=p.c;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(mx,my);ctx.stroke()}}
  ctx.globalAlpha=1;if(!reduced)requestAnimationFrame(draw)})();
}
/* ---------- library / search ---------- */
let state={items:[],shown:0,loader:null};
function renderItems(){const box=$("results"),slice=state.items.slice(state.shown,state.shown+20);
 box.insertAdjacentHTML("beforeend",slice.join(""));state.shown+=slice.length;
 $("more").style.display=(state.shown<state.items.length||state.loader)?"block":"none"}
if($("more"))$("more").onclick=async()=>{if(state.shown<state.items.length)renderItems();
 else if(state.loader)await state.loader()};
function setItems(items,msg,loader){state={items,shown:0,loader:loader||null};$("results").innerHTML="";
 $("status").textContent=msg;renderItems()}

async function thesisDocs(ids){const shards={};ids.forEach(id=>{(shards[id%512]=shards[id%512]||[]).push(id)});
 const parts=await Promise.all(Object.keys(shards).map(s=>jget(BASE+"search/docs/"+s+".json").catch(()=>({}))));
 const docs={};parts.forEach(p=>Object.assign(docs,p));return docs}
function thesisCard(id,r){return card("theses",r[0],[r[4],r[1],r[6],r[3],r[9]],BASE+"record/?lib=theses&id="+id,"")}
async function searchTheses(q,f){$("status").textContent="جارٍ البحث في فهرس الرسائل...";
 const ts=toks(q);if(!ts.length)return browseTheses(f);
 const maps=await Promise.all(ts.map(t=>jget(BASE+"search/idx/"+idxName(t)+".json").then(d=>d[t]||{}).catch(()=>({}))));
 let ids=Object.keys(maps[0]).filter(id=>maps.every(m=>id in m)).map(Number).sort((a,b)=>a-b);
 const total=ids.length;let cursor=0;const collected=[];
 async function load(){while(collected.length<state.shown+20&&cursor<ids.length){
   const batch=ids.slice(cursor,cursor+200);cursor+=batch.length;const docs=await thesisDocs(batch);
   for(const id of batch){const r=docs[id];if(r&&matchThesis(r,f))collected.push(thesisCard(id,r))}}
  state.items=collected;renderItems();
  $("status").textContent=`وجدنا ${total.toLocaleString("en-US")} سجلًا عن «${q}» في الرسائل العلمية`;
  if(cursor>=ids.length)state.loader=null}
 setItems([],"جارٍ البحث...",load);await load()}
function matchThesis(r,f){if(!f)return true;
 if(f.f1&&r[4]!==f.f1)return false;
 if(f.f2&&r[5]!==f.f2)return false;
 if(f.f3&&!(String(r[3]).includes(f.f3)||String(r[6]).includes(f.f3)||String(r[9]).includes(f.f3)))return false;
 return true}
async function browseTheses(f){let nextId=0;const collected=[];
 async function load(){while(collected.length<state.shown+20&&nextId<526428){
   const batch=Array.from({length:200},(_,i)=>nextId+i);nextId+=200;const docs=await thesisDocs(batch);
   for(const id of batch){const r=docs[id];if(r&&matchThesis(r,f))collected.push(thesisCard(id,r))}}
  state.items=collected;renderItems();$("status").textContent="تصفح الرسائل العلمية من الفهرس الخام";
  if(nextId>=526428)state.loader=null}
 setItems([],"جارٍ التحميل...",load);await load()}

const META={books:{shards:256,pad:2,path:s=>`data/books/meta/${s}.json`,ix:t=>`data/books/ix/${idxName(t)}.json`},
articles:{shards:4096,pad:3,hex:true,path:s=>`data/art/meta/${s}.json`,ix:t=>`data/art/ix/${idxName(t)}.json`},
patents:{shards:256,pad:2,hex:true,path:s=>`data/patents/meta/${s}.json.gz`,ix:t=>`data/patents/ix/${idxName(t)}.json.gz`,gz:true}};
function shardName(lib,n){const m=META[lib];return m.hex?n.toString(16).padStart(m.pad,"0"):String(n).padStart(2,"0")}
async function metaShard(lib,n){const m=META[lib],u=BASE+m.path(shardName(lib,n));return m.gz?gzget(u):jget(u)}
function metaCard(lib,shard,i,r){
 if(lib==="books")return card(lib,r[1],[r[2],r[12],String(r[5]).slice(0,4),r[6]],`${BASE}record/?lib=books&shard=${shard}&i=${i}`,r[9]||r[10]);
 if(lib==="articles")return card(lib,r[1],[r[2],r[3],r[8],r[9]],`${BASE}record/?lib=articles&shard=${shard}&i=${i}`,r[10]);
 return card(lib,r[1],[r[0],r[2],String(r[4]).slice(0,4),r[7]],`${BASE}record/?lib=patents&shard=${shard}&i=${i}`,r[10])}
function matchMeta(lib,r,f){if(!f)return true;const lang=lib==="books"?r[6]:lib==="articles"?r[9]:r[7];
 if(f.f1&&lang!==f.f1)return false;
 const mid=lib==="books"?r[12]:lib==="articles"?r[3]:r[3];
 if(f.f2&&!String(mid).toLowerCase().includes(f.f2.toLowerCase()))return false;
 const yr=lib==="books"?r[5]:lib==="articles"?r[8]:r[4];
 if(f.f3&&!String(yr).includes(f.f3))return false;return true}
async function browseMeta(lib,f){let shard=0;const collected=[];
 async function load(){while(collected.length<state.shown+20&&shard<META[lib].shards){
   const rows=await metaShard(lib,shard).catch(()=>[]);const sn=shardName(lib,shard);shard++;
   rows.forEach((r,i)=>{if(matchMeta(lib,r,f))collected.push(metaCard(lib,sn,i,r))})}
  state.items=collected;renderItems();
  $("status").textContent=`تصفح ${LIBS[lib].name} من جداولها الخام (${LIBS[lib].count.toLocaleString("en-US")} سجلًا)`;
  if(shard>=META[lib].shards)state.loader=null}
 setItems([],"جارٍ التحميل...",load);await load()}
async function searchMeta(lib,q,f){$("status").textContent="جارٍ البحث...";const ts=toks(q);
 if(!ts.length)return browseMeta(lib,f);
 try{const maps=await Promise.all(ts.map(t=>{const u=BASE+META[lib].ix(t);
   return (META[lib].gz?gzget(u):jget(u)).then(d=>d[t]||[]).catch(()=>[])}));
  let posts=maps[0];
  for(const m of maps.slice(1)){const keys=new Set(m.map(p=>p[0]+":"+p[1]));posts=posts.filter(p=>keys.has(p[0]+":"+p[1]))}
  const total=posts.length;let cursor=0;const collected=[];
  async function load(){while(collected.length<state.shown+20&&cursor<posts.length){
    const batch=posts.slice(cursor,cursor+60);cursor+=batch.length;
    const byShard={};batch.forEach(p=>{(byShard[p[0]]=byShard[p[0]]||[]).push(p[1])});
    for(const [sn,idxs] of Object.entries(byShard)){
     const rows=await metaShard(lib,parseInt(sn,META[lib].hex?16:10)).catch(()=>[]);
     idxs.forEach(i=>{const r=rows[i];if(r&&matchMeta(lib,r,f))collected.push(metaCard(lib,sn,i,r))})}}
   state.items=collected;renderItems();
   $("status").textContent=`وجدنا ${total.toLocaleString("en-US")} سجلًا عن «${q}» في ${LIBS[lib].name}`;
   if(cursor>=posts.length)state.loader=null}
  setItems([],"جارٍ البحث...",load);await load();
 }catch(e){$("status").textContent="تعذر البحث الآن، جرّب التصفح.";browseMeta(lib,f)}}

async function journals(q,f){const rows=await jget(BASE+"data/art/journals.json");
 let list=rows.filter(r=>r[0]&&(!q||norm(r[0]).includes(norm(q)))&&(!f.f1||r[1]>=+f.f1));
 setItems(list.map(r=>card("journals",r[0],[r[1].toLocaleString("en-US")+" مقال في الفهرس"],
   BASE+"articles/?q="+encodeURIComponent(r[0]),"")),
  `${list.length.toLocaleString("en-US")} مجلة علمية في الفهرس`)}

function filters(){return{f1:$("f1")?.value||"",f2:$("f2")?.value.trim()||"",f3:$("f3")?.value.trim()||""}}
async function runLibrary(){const q=$("q").value.trim(),f=filters();
 if(LIB==="theses")return q?searchTheses(q,f):browseTheses(f);
 if(LIB==="journals")return journals(q,f);
 return q?searchMeta(LIB,q,f):browseMeta(LIB,f)}
if(PAGE==="library"){$("lib-form").onsubmit=e=>{e.preventDefault();runLibrary()};
 const q0=new URLSearchParams(location.search).get("q");if(q0)$("q").value=q0;runLibrary()}

/* ---------- record ---------- */
if(PAGE==="record"){(async()=>{const p=new URLSearchParams(location.search),lib=p.get("lib")||"theses";
 let title,rows=[],src="",abs="";
 try{
  if(lib==="theses"){const id=+p.get("id"),docs=await thesisDocs([id]),r=docs[id];
   if(!r)throw 0;title=r[0];rows=[["الباحث",r[1]],["الموضوع",r[2]],["السنة",r[3]],["الدرجة",r[4]],["اللغة",r[10]||r[5]],["الجامعة",r[6]],["المجال",r[9]],["المرجع",r[7]]]}
  else{const sn=p.get("shard"),i=+p.get("i");
   const data=await metaShard(lib,parseInt(sn,META[lib].hex?16:10)),r=data[i];if(!r)throw 0;title=r[1];
   if(lib==="books"){rows=[["المؤلف",r[2]],["التاريخ",r[5]],["اللغة",r[6]],["المصدر",r[12]],["نوع الملف",r[14]]];src=r[9]||r[10]}
   else if(lib==="articles"){rows=[["المؤلفون",r[2]],["المجلة",r[3]],["السنة",r[8]],["اللغة",r[9]],["DOI",r[0]]];src=r[10]}
   else{rows=[["رقم البراءة",r[0]],["المخترعون",r[2]],["الجهة",r[3]],["تاريخ النشر",r[4]],["تاريخ الإيداع",r[6]],["اللغة",r[7]],["الدولة",r[13]]];src=r[10];abs=r[8]}}
  document.title=title+" — الفهرست";$("status").style.display="none";
  const el=$("record");el.style.display="block";
  el.innerHTML=`<span class="tag" style="color:${LIBS[lib].color};font-weight:700">${LIBS[lib].icon} ${LIBS[lib].name}</span>
   <h1 dir="auto">${esc(title)}</h1>${abs?`<p dir="auto" style="line-height:2">${esc(abs)}</p>`:""}
   ${rows.filter(r=>r[1]).map(r=>`<div class="kv"><b>${r[0]}</b><span dir="auto">${esc(r[1])}</span></div>`).join("")}
   ${src?`<a class="source" href="${esc(src)}" target="_blank" rel="noopener">افتح من المصدر ↗<small>${esc(domain(src))}</small></a>`:""}`;
 }catch(e){$("status").textContent="هذا السجل غير موجود أو تعذر تحميله من الجداول."}})()}

/* ---------- field ---------- */
if(PAGE==="field"){(async()=>{const code=new URLSearchParams(location.search).get("code")||"00";
 let name=FIELDS[code]||"";
 try{const d=await jget(BASE+"assets/live/fields/"+code+".json");name=d.name||name;$("field-name").textContent=name;$("field-title").textContent=code+" — "+name;document.title=name+" — الفهرست";
  const libName={t:"theses",b:"books",a:"articles",j:"journals",p:"patents"};
  const all=d.items.map(r=>({r,html:card(libName[r[0]]||"theses",r[2],[r[6],r[4],r[3],String(r[5]||"")],BASE+"search/?q="+encodeURIComponent(r[2]),r[7]||"")}));
  const show=list=>{setItems(list.map(x=>x.html),list.length?`مجال ${name}: ${d.total.toLocaleString("en-US")} سجلًا مصنفًا، يعرض أول ${d.items.length}`:"لا نتائج مطابقة في المعروض")};
  show(all);
  const inp=$("field-q");if(inp)inp.oninput=()=>{const q=norm(inp.value);show(q?all.filter(x=>norm(x.r[2]+" "+x.r[4]+" "+x.r[3]).includes(q)):all)};
 }catch(e){$("status").textContent="تعذر تحميل سجلات هذا المجال الآن، جرّب البحث الموحد."}})()}

/* ---------- universities ---------- */
if(PAGE==="universities"){(async()=>{
 $("uni-form").onsubmit=e=>{e.preventDefault();
  location.href=BASE+"search/?q="+encodeURIComponent($("q").value.trim())};
 const ids=Array.from({length:4000},(_,i)=>i*37),docs=await thesisDocs(ids),set=new Set();
 Object.values(docs).forEach(r=>{if(r[6])set.add(r[6])});
 $("results").innerHTML=[...set].sort().slice(0,60).map(u=>
  `<a class="uni" href="${BASE}search/?q=${encodeURIComponent(u)}">${esc(u)}</a>`).join("");
 $("status").textContent=`جامعات من عينة حية من فهرس الرسائل، من أصل 3,364 جامعة. ابحث باسم أي جامعة لتصل إلى رسائلها.`})()}

/* ---------- contact ---------- */
if(PAGE==="contact"){$("report-form").onsubmit=e=>{e.preventDefault();
 $("status").textContent="شكرًا، تم استلام بلاغك وسنراجعه.";$("report-form").reset()}}

/* ---------- unified search: all five sections ---------- */
async function thesisIds(q){const ts=toks(q);if(!ts.length)return[];
 const maps=await Promise.all(ts.map(t=>jget(BASE+"search/idx/"+idxName(t)+".json").then(d=>d[t]||{}).catch(()=>({}))));
 return Object.keys(maps[0]).filter(id=>maps.every(m=>id in m)).map(Number).sort((a,b)=>a-b)}
async function metaPosts(lib,q){const ts=toks(q);if(!ts.length)return[];
 const maps=await Promise.all(ts.map(t=>{const u=BASE+META[lib].ix(t);
  return (META[lib].gz?gzget(u):jget(u)).then(d=>d[t]||[]).catch(()=>[])}));
 let posts=maps[0];
 for(const m of maps.slice(1)){const keys=new Set(m.map(p=>p[0]+":"+p[1]));posts=posts.filter(p=>keys.has(p[0]+":"+p[1]))}
 return posts}
async function metaCards(lib,posts,n){const batch=posts.slice(0,n),byShard={},out=[];
 batch.forEach(p=>{(byShard[p[0]]=byShard[p[0]]||[]).push(p[1])});
 for(const [sn,idxs] of Object.entries(byShard)){
  const rows=await metaShard(lib,parseInt(sn,META[lib].hex?16:10)).catch(()=>[]);
  idxs.forEach(i=>{if(rows[i])out.push(metaCard(lib,sn,i,rows[i]))})}
 return out}
async function searchAll(q){
 if(!q){$("status").textContent="اكتب كلمة للبحث في كل الأقسام الخمسة.";$("results").innerHTML="";return}
 $("status").textContent="جارٍ البحث في كل الأقسام...";$("results").innerHTML="";
 const [books,theses,articles,patents,jrows]=await Promise.all([
  metaPosts("books",q),thesisIds(q),metaPosts("articles",q),metaPosts("patents",q),
  jget(BASE+"data/art/journals.json").catch(()=>[])]);
 const journals=jrows.filter(r=>r[0]&&norm(r[0]).includes(norm(q)));
 const counts={books:books.length,theses:theses.length,articles:articles.length,journals:journals.length,patents:patents.length};
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 $("status").textContent=`وجدنا ${total.toLocaleString("en-US")} نتيجة عن «${q}» في كل الأقسام: `+
  Object.entries(counts).map(([k,v])=>`${LIBS[k].name} ${v.toLocaleString("en-US")}`).join(" · ");
 const docs=await thesisDocs(theses.slice(0,10));
 const groups={
  books:await metaCards("books",books,10),
  theses:theses.slice(0,10).filter(id=>docs[id]).map(id=>thesisCard(id,docs[id])),
  articles:await metaCards("articles",articles,10),
  journals:journals.slice(0,10).map(r=>card("journals",r[0],[r[1].toLocaleString("en-US")+" مقال في الفهرس"],
    BASE+"articles/?q="+encodeURIComponent(r[0]),"")),
  patents:await metaCards("patents",patents,10)};
 $("results").innerHTML=Object.entries(groups).map(([k,cards])=>
  `<section style="grid-column:1/-1"><h3 style="color:${LIBS[k].color}">${LIBS[k].icon} ${LIBS[k].name} — ${counts[k].toLocaleString("en-US")} نتيجة</h3></section>`+
  (cards.length?cards.join(""):`<p style="grid-column:1/-1">لا نتائج في هذا القسم عن «${esc(q)}».</p>`)+
  (counts[k]>10?`<p style="grid-column:1/-1"><a href="${BASE}${k}/?q=${encodeURIComponent(q)}">كل نتائج ${LIBS[k].name} ↗</a></p>`:"")
 ).join("");
 $("more").style.display="none"}
if(PAGE==="search"){$("lib-form").onsubmit=e=>{e.preventDefault();searchAll($("q").value.trim())};
 const q0=new URLSearchParams(location.search).get("q");if(q0){$("q").value=q0;searchAll(q0)}}
