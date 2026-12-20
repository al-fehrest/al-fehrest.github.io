// بحث الفهرست — مكتوب من الصفر على جداول الداتا الخام (search/idx + search/docs)
(function(){
"use strict";
var BASE=document.body.getAttribute("data-base")||"";
var form=document.getElementById("search-form"),input=document.getElementById("q"),
lib=document.getElementById("lib"),box=document.getElementById("results"),
list=document.getElementById("res-list"),meta=document.getElementById("res-meta"),
moreBtn=document.getElementById("more");
var state={ids:[],shown:0};
var LIB_NAMES={books:"الكتب والمخطوطات",articles:"المقالات العلمية",magazines:"المجلات العلمية",patents:"براءات الاختراع"};
function normalize(s){return (s||"").toLowerCase().replace(/[ً-ٰٟ]/g,"")
 .replace(/[إأآا]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/ؤ/g,"و").replace(/ئ/g,"ي")
 .replace(/[^\p{L}\p{N}\s]/gu," ").trim();}
function tokens(s){return normalize(s).split(/\s+/).filter(Boolean).map(function(t){
 if(t.length>4&&t.indexOf("ال")===0)t=t.slice(2);return t;}).filter(function(t){return t.length>1;});}
function idxFile(tok){return BASE+"search/idx/"+tok.codePointAt(0).toString(16)+"_"+tok.codePointAt(1).toString(16)+".json";}
function fetchJSON(u){return fetch(u).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});}
function show(msg){box.classList.add("on");list.innerHTML="";moreBtn.style.display="none";meta.textContent=msg;
 box.scrollIntoView({behavior:"smooth",block:"start"});}
function search(q){
 if(lib.value!=="theses"){show("البحث النصي في «"+LIB_NAMES[lib.value]+"» قيد الربط بجدولها. البحث الشغال الآن في الرسائل العلمية — اخترها من القائمة وجرّب «"+q+"».");return;}
 var toks=tokens(q);
 if(!toks.length){show("اكتب كلمة للبحث.");return;}
 show("جارٍ البحث في فهرس الرسائل…");
 Promise.all(toks.map(function(t){return fetchJSON(idxFile(t)).then(function(d){return d[t]||{};}).catch(function(){return {};});}))
 .then(function(maps){
  var sets=maps.map(function(m){return new Set(Object.keys(m));});
  var ids=[...sets[0]].filter(function(id){return sets.every(function(s){return s.has(id);});});
  ids.sort(function(a,b){return (+a)-(+b);});
  state={ids:ids,shown:0};
  meta.textContent=ids.length?("وجدنا "+ids.length.toLocaleString("ar-EG")+" سجلًا عن «"+q+"» في الرسائل العلمية")
   :("لا نتائج عن «"+q+"» — جرّب كلمة أخرى");
  renderMore();
 }).catch(function(){meta.textContent="تعذر الوصول إلى فهرس البحث الآن.";});
}
function renderMore(){
 var slice=state.ids.slice(state.shown,state.shown+20);
 if(!slice.length){moreBtn.style.display="none";return;}
 var shards={};slice.forEach(function(id){var s=(+id)%512;(shards[s]=shards[s]||[]).push(id);});
 Promise.all(Object.keys(shards).map(function(s){
  return fetchJSON(BASE+"search/docs/"+s+".json").then(function(d){return d;}).catch(function(){return {};});
 })).then(function(parts){
  var docs={};parts.forEach(function(p){Object.assign(docs,p);});
  slice.forEach(function(id){
   var r=docs[id];if(!r)return;
   var el=document.createElement("article");el.className="rec";
   var h=document.createElement("h3"),a=document.createElement("a");
   a.href=BASE+(r[7]||"#");a.textContent=r[0]||"";a.setAttribute("dir","auto");h.appendChild(a);el.appendChild(h);
   var m=document.createElement("div");m.className="meta";
   [r[4],r[1],r[6],r[3],r[9]].filter(Boolean).forEach(function(v,i){
    var sp=document.createElement("span");if(i===0)sp.className="badge";sp.textContent=v;m.appendChild(sp);});
   el.appendChild(m);list.appendChild(el);
  });
  state.shown+=slice.length;
  moreBtn.style.display=state.shown<state.ids.length?"block":"none";
 });
}
form.addEventListener("submit",function(e){e.preventDefault();search(input.value);});
moreBtn.addEventListener("click",renderMore);
document.querySelectorAll("[data-q]").forEach(function(b){
 b.addEventListener("click",function(){lib.value="theses";input.value=b.getAttribute("data-q");search(input.value);});});
document.querySelectorAll("[data-lib]").forEach(function(c){
 c.addEventListener("click",function(){lib.value=c.getAttribute("data-lib");input.focus();});});
var q0=new URLSearchParams(location.search).get("q");
if(q0){input.value=q0;search(q0);}
})();
