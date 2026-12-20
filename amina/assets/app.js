// بحث أمينة — مكتوب من الصفر على ملفات الداتا الخام فقط (search/idx + search/docs)
(function(){
"use strict";
var BASE = document.body.getAttribute("data-base") || "";
var form=document.getElementById("search-form"), input=document.getElementById("q"),
    box=document.getElementById("results"), list=document.getElementById("res-list"),
    meta=document.getElementById("res-meta"), moreBtn=document.getElementById("more");
var state={ids:[],shown:0,query:""};

function normalize(s){
  return (s||"").toLowerCase()
    .replace(/[ً-ٰٟ]/g,"")
    .replace(/[إأآا]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/ؤ/g,"و").replace(/ئ/g,"ي")
    .replace(/[^\p{L}\p{N}\s]/gu," ").trim();
}
function tokens(s){
  return normalize(s).split(/\s+/).filter(Boolean).map(function(t){
    if(t.length>4 && t.indexOf("ال")===0) t=t.slice(2);
    return t;
  }).filter(function(t){return t.length>1;});
}
function idxFile(tok){
  var a=tok.codePointAt(0).toString(16), b=tok.codePointAt(1).toString(16);
  return BASE+"search/idx/"+a+"_"+b+".json";
}
function fetchJSON(url){return fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});}

function search(q){
  var toks=tokens(q);
  box.classList.add("on"); list.innerHTML=""; moreBtn.style.display="none";
  if(!toks.length){meta.textContent="اكتب كلمة للبحث.";return;}
  meta.textContent="جارٍ البحث في الفهرس…";
  box.scrollIntoView({behavior:"smooth"});
  var jobs=toks.map(function(t){
    return fetchJSON(idxFile(t)).then(function(d){return d[t]||{};}).catch(function(){return {};});
  });
  Promise.all(jobs).then(function(maps){
    var sets=maps.map(function(m){return new Set(Object.keys(m));});
    var ids=[...sets[0]].filter(function(id){return sets.every(function(s){return s.has(id);});});
    ids.sort(function(a,b){return (+a)-(+b);});
    state={ids:ids,shown:0,query:q};
    meta.textContent = ids.length ? ("وجدنا "+ids.length.toLocaleString("ar-EG")+" سجلًا عن «"+q+"» في فهرس الرسائل") : ("لا نتائج عن «"+q+"» — جرّب كلمة أخرى");
    renderMore();
  }).catch(function(){meta.textContent="تعذر الوصول إلى فهرس البحث الآن.";});
}
function renderMore(){
  var slice=state.ids.slice(state.shown,state.shown+20);
  if(!slice.length){moreBtn.style.display="none";return;}
  var shards={};
  slice.forEach(function(id){var s=(+id)%512;(shards[s]=shards[s]||[]).push(id);});
  Promise.all(Object.keys(shards).map(function(s){
    return fetchJSON(BASE+"search/docs/"+s+".json").then(function(d){return {s:s,d:d};}).catch(function(){return {s:s,d:{}};});
  })).then(function(parts){
    var docs={}; parts.forEach(function(p){Object.assign(docs,p.d);});
    slice.forEach(function(id){
      var r=docs[id]; if(!r)return;
      var el=document.createElement("article"); el.className="rec";
      var title=r[0]||"",author=r[1]||"",year=r[3]||"",deg=r[4]||"",uni=r[6]||"",href=r[7]||"#",field=r[9]||"";
      el.innerHTML="<h3></h3><div class='meta'></div>";
      var a=document.createElement("a"); a.href=BASE+href; a.textContent=title; a.setAttribute("dir","auto");
      el.querySelector("h3").appendChild(a);
      var m=el.querySelector(".meta");
      [deg,author,uni,year,field].filter(Boolean).forEach(function(v,i){
        var sp=document.createElement("span"); if(i===0)sp.className="badge"; sp.textContent=v; m.appendChild(sp);
      });
      list.appendChild(el);
    });
    state.shown+=slice.length;
    moreBtn.style.display = state.shown<state.ids.length ? "inline-block":"none";
  });
}
form.addEventListener("submit",function(e){e.preventDefault();search(input.value);});
moreBtn.addEventListener("click",renderMore);
document.querySelectorAll("[data-q]").forEach(function(b){
  b.addEventListener("click",function(){input.value=b.getAttribute("data-q");search(input.value);});
});
var params=new URLSearchParams(location.search), q0=params.get("q");
if(q0){input.value=q0;search(q0);}
})();
