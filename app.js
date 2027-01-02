import {openPDF,mountPDF} from "./pdf-reader.js";
import {setupMarks,cleanMarks} from "./marks.js";
const marks=setupMarks(()=>[currentBook,activeScope],(book,scope)=>{
  if(activeScope!==scope)return notify("Account changed. This annotation could not be saved.");
  book.updated=Date.now();
  const cached=books.find(b=>b.id===book.id);
  if(cached)Object.assign(cached,{marks:book.marks,updated:book.updated});
  storeBooks([book]).catch(()=>notify("Annotation not saved. Check available storage."));
},notify);
let pdfFile=null,closePDF=null;
import {parseDocx,splitChapters,toChapterText,fromChapterText} from "./parsers.js";
import {createCloud,cloudConfigured} from "./cloud-sync.js";

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;};
const categories=[
 {id:"stories",name:"lore",color:"#6A0A1F",text:"#F5F2EE"},
 {id:"shorts",name:"shorts",color:"#8B2C3C",text:"#F5F2EE"},
 {id:"self-improvements",name:"self improvements",color:"#6C7A89",text:"#F5F2EE"},
 {id:"businesses",name:"businesses",color:"#D9DDE2",text:"#6A0A1F"},
 {id:"interesting-things",name:"interesting things",color:"#F5F2EE",text:"#6A0A1F"}
];
const category=id=>categories.find(c=>c.id===id)||categories[0];
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,reduced()?0:ms));
let db,books=[],currentScreen="entrance",currentCategory="stories",currentBook=null,currentChapter=0;
let coverToken=0;
let editingId=null,importedParagraphs=null,importedChapters=null,coverData="",reviewArea=null,originalReview="",isParsing=false,parseToken=0,toastTimer,transitioning=false;
let cloud=null,cloudUser=null,activeScope=null,authGeneration=0,cloudReady=false;
let unwatchBooks=null,unwatchProgress=null,unwatchAuth=null,flushTimer=null,flushing=false,reconcileChain=Promise.resolve(),syncStatus=cloudConfigured?"Connecting to Firebase…":"Cloud sync has not been configured.",localBookCount=0;
const dbReady=new Promise((resolve,reject)=>{
  const request=indexedDB.open("runa-library-v2",2);
  request.onupgradeneeded=()=>{
    const d=request.result;
    if(!d.objectStoreNames.contains("books"))d.createObjectStore("books",{keyPath:"id"});
    if(!d.objectStoreNames.contains("cloudBooks"))d.createObjectStore("cloudBooks",{keyPath:"key"});
    if(!d.objectStoreNames.contains("syncOutbox"))d.createObjectStore("syncOutbox",{keyPath:"key"});
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>{setSyncStatus("Close older library tabs and reload to finish updating storage.");};
});
const bookKey=(scope,id)=>scope+"|book|"+id;
const progressKey=(scope,id)=>scope+"|progress|"+id;
async function allRecords(name){
  db ||= await dbReady;
  return new Promise((res,rej)=>{const req=db.transaction(name).objectStore(name).getAll();req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error);});
}
async function loadBooks(){
  db ||= await dbReady;
  const scope=activeScope,local=await allRecords("books");localBookCount=local.length;
  const loaded=scope?(await allRecords("cloudBooks")).filter(x=>x.scope===scope).map(x=>x.book):local;
  if(scope!==activeScope)return;
  books=loaded.sort((a,b)=>(b.updated||0)-(a.updated||0));
  updateSyncUI();
}
async function storeBooks(records){
  db ||= await dbReady;const scope=activeScope;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(scope?["cloudBooks","syncOutbox"]:["books"],"readwrite");
    if(scope){
      const os=tx.objectStore("cloudBooks"),outbox=tx.objectStore("syncOutbox");
      records.forEach(b=>{
        const key=bookKey(scope,b.id),token=crypto.randomUUID(),updated=b.updated||Date.now();
        os.put({key,scope,book:{...b,updated},revision:"",updated});
        outbox.put({key,scope,kind:"book",id:b.id,book:{...b,updated},updated,token});
      });
    }else records.forEach(b=>tx.objectStore("books").put(b));
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
  await loadBooks();if(scope&&scope===activeScope)scheduleFlush();
}
async function removeBook(id){
  db ||= await dbReady;const scope=activeScope;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(scope?["cloudBooks","syncOutbox"]:["books"],"readwrite");
    if(scope){
      const key=bookKey(scope,id);tx.objectStore("cloudBooks").delete(key);
      tx.objectStore("syncOutbox").put({key,scope,id,kind:"delete",updated:Date.now(),token:crypto.randomUUID()});
    }else tx.objectStore("books").delete(id);
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
  await loadBooks();if(scope&&scope===activeScope)scheduleFlush();
}
async function cacheIfNoPending(scope,id,book,manifest){
  if(scope!==activeScope)return false;
  const key=bookKey(scope,id);
  return new Promise((resolve,reject)=>{
    let changed=false;
    const tx=db.transaction(["cloudBooks","syncOutbox"],"readwrite"),outbox=tx.objectStore("syncOutbox"),cache=tx.objectStore("cloudBooks");
    const pending=outbox.get(key);
    pending.onsuccess=()=>{
      if(pending.result||scope!==activeScope)return;
      if(manifest.deleted){cache.delete(key);changed=true;}
      else if(book){cache.put({key,scope,book,revision:manifest.revision,updated:manifest.updated});changed=true;}
    };
    tx.oncomplete=()=>resolve(changed);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
}
async function deleteCompletedOp(op){
  return new Promise((resolve,reject)=>{
    let removed=false;const tx=db.transaction("syncOutbox","readwrite"),os=tx.objectStore("syncOutbox"),req=os.get(op.key);
    req.onsuccess=()=>{if(req.result?.token===op.token){os.delete(op.key);removed=true;}};
    tx.oncomplete=()=>resolve(removed);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
}
function notify(message){
  $("toast").textContent=message;$("toast").hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$("toast").hidden=true,4500);
}
function safeLocalGet(key){try{return localStorage.getItem(key)}catch{return null}}
function safeLocalSet(key,value){try{localStorage.setItem(key,value)}catch{}}
let nightMode=safeLocalGet("runa:reader-theme")==="night";
function applyReaderTheme(){
  $("reader").classList.toggle("night",nightMode);
  $("night-mode").setAttribute("aria-pressed",String(nightMode));
  $("theme-label").textContent=nightMode?"Day mode":"Night mode";
  $("theme-icon").textContent=nightMode?"☀":"☾";
  $("theme-color").setAttribute("content",currentScreen==="reader"&&nightMode?"#17191e":"#ffffff");
}
$("night-mode").onclick=()=>{
  nightMode=!nightMode;
  safeLocalSet("runa:reader-theme",nightMode?"night":"day");
  applyReaderTheme();
};
function statePath(view,cat,book){
  if(view==="entrance")return "#door";
  if(view==="collections")return "#collections";
  if(view==="shelf")return "#shelf/"+cat;
  return "#read/"+encodeURIComponent(book.id);
}
function navigate(view,cat=currentCategory,book=null,replace=false){
  deferredReadId=null;const hash=statePath(view,cat,book);
  if(location.hash!==hash)history[replace?"replaceState":"pushState"]({}, "",hash);
  show(view,cat,book);
}
function show(view,cat=currentCategory,book=null){
  if(view==="reader"&&!book)view="shelf";
  $("annotate").hidden=true;
  if(view!=="reader"){marks.read();$("chapter-content").replaceChildren();closePDF?.();closePDF=null;$("notebook").close();$("preferences").close();pending=null;}
  $("reader").classList.remove("quiet");
  currentScreen=view;currentCategory=cat;
  for(const s of ["entrance","collections","shelf","reader"])$(s).hidden=s!==view;
  if(view==="entrance"){$("entrance").classList.remove("opening","fading");$("door").disabled=false;}
  if(view==="collections")renderCollections();
  if(view==="shelf")renderShelf(cat);
  applyReaderTheme();
  if(view==="reader"){$("toast").hidden=true;renderReader(book);}
  document.title=view==="reader"&&book?book.title+" · runa’s library":"runa’s library";
}
function restoreRoute(){
  const hash=location.hash.slice(1);
  if(hash==="collections")show("collections");
  else if(hash.startsWith("shelf/"))show("shelf",category(hash.split("/")[1]).id);
  else if(hash.startsWith("read/")){
    try{const b=books.find(b=>b.id===decodeURIComponent(hash.slice(5)));if(b)show("reader",b.category,b);else navigate("collections",currentCategory,null,true);}
    catch{navigate("collections",currentCategory,null,true);}
  }else show("entrance");
}
window.addEventListener("popstate",restoreRoute);

async function enter(){
  if(transitioning)return;transitioning=true;
  $("door").disabled=true;$("entrance").classList.add("opening");
  if(!reduced()){
    await wait(600);$("entrance").classList.add("fading");await wait(480);
  }
  navigate("collections");transitioning=false;
}
$("door").addEventListener("click",enter);
$("back-door").onclick=()=>navigate("entrance");
$("back-collections").onclick=()=>navigate("collections");
$("back-shelf").onclick=()=>navigate("shelf",currentCategory);
let loopHeight=0,centeredIndex=0;
function bookByCategory(id){return books.filter(b=>b.category===id)}
function miniBook(book,idx,c){
  const mini=el("span","mini-cover"+(book?.cover?"":" blank"));
  const colors=["#8b2c3c","#d9dde2","#6c7a89","#f5f2ee","#6a0a1f"];
  mini.style.setProperty("--mini",colors[(idx+categories.indexOf(c))%colors.length]);
  mini.style.setProperty("--tilt",(-8+idx*4)+"deg");
  if(book?.cover){const img=el("img");img.src=book.cover;img.alt="";mini.append(img);}
  return mini;
}
function folder(c,groupIndex){
  const b=bookByCategory(c.id),button=el("button","folder");
  button.type="button";button.style.setProperty("--folder",c.color);button.style.setProperty("--folder-text",c.text);
  button.setAttribute("aria-label",c.name+", "+b.length+" "+(b.length===1?"book":"books"));
  if(groupIndex!==1)button.tabIndex=-1;
  button.append(el("span","folder-back"));
  const covers=el("span","folder-books");
  const previews=b.length?b.slice(0,5):Array(4).fill(null);
  previews.forEach((book,i)=>covers.append(miniBook(book,i,c)));
  button.append(covers);
  const front=el("span","folder-front");front.append(el("span","folder-name",c.name),el("span","folder-count",b.length+" "+(b.length===1?"book":"books")));button.append(front);
  button.onclick=()=>navigate("shelf",c.id);
  return button;
}
function renderCollections(){
  intro();const loop=$("collection-loop");loop.replaceChildren();
  for(let g=0;g<3;g++){
    const group=el("div","collection-group");
    categories.forEach(c=>group.append(folder(c,g)));
    loop.append(group);
  }
  requestAnimationFrame(()=>{loopHeight=loop.firstElementChild?.offsetHeight||0;centerFolder(categories.findIndex(c=>c.id===currentCategory));focusFolder();});
}
$("collection-loop").addEventListener("scroll",()=>{
  const loop=$("collection-loop");
  if(!loopHeight||currentScreen!=="collections")return;
  if(loop.scrollTop+loop.clientHeight/2<loopHeight*.65)loop.scrollTop+=loopHeight;
  else if(loop.scrollTop+loop.clientHeight/2>loopHeight*2.35)loop.scrollTop-=loopHeight;
  focusFolder();
},{passive:true});
window.addEventListener("resize",()=>{if(currentScreen==="collections"){
  loopHeight=$("collection-loop").firstElementChild?.offsetHeight||0;
  centerFolder(centeredIndex);focusFolder();
}});
function coverElement(b){
  const cover=el("span","book-cover");
  if(b.cover){
    const image=el("img");image.src=b.cover;image.alt="Cover of "+b.title;image.loading="lazy";cover.append(image);
  }else{const fallback=el("span","fallback-cover",b.title);fallback.append(el("small","","runa"));cover.append(fallback);}
  return cover;
}
let shelfActive=null,shelfCount=0;
const spineTones=new Map();
/* Derive the spine from the actual cover's left edge, preserving its vertical color changes. */
function getSpineTone(book){
  const c=category(book.category),fallback={color:c.color,text:c.text};
  if(!book.cover)return Promise.resolve(fallback);
  const key=book.id+":"+book.updated;
  if(spineTones.has(key))return spineTones.get(key);
  const promise=new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>{
      try{
        const canvas=document.createElement("canvas");canvas.width=12;canvas.height=72;
        const ctx=canvas.getContext("2d",{willReadFrequently:true});
        // Sample the printed cover immediately along the spine. Stretch the
        // strip to a small canvas and smooth into twelve vertical color bands.
        ctx.drawImage(img,0,0,Math.max(1,img.naturalWidth*.14),img.naturalHeight,0,0,12,72);
        const pixels=ctx.getImageData(0,0,12,72).data;
        const colors=[];let sum=[0,0,0],total=0;
        for(let y=0;y<72;y+=6){
          let rgb=[0,0,0],n=0;
          for(let row=y;row<y+6;row++)for(let x=0;x<12;x++){
            const i=(row*12+x)*4,a=pixels[i+3]/255;
            if(a<.1)continue;
            for(let ch=0;ch<3;ch++)rgb[ch]+=pixels[i+ch]*a+255*(1-a);
            n++;
          }
          if(n){
            for(let ch=0;ch<3;ch++){sum[ch]+=rgb[ch];rgb[ch]=Math.round(rgb[ch]/n);}
            total+=n;
            colors.push(rgb);
          }else colors.push(colors.at(-1)||[245,242,238]);
        }
        if(!total){resolve(fallback);return;}
        const avg=sum.map(v=>Math.round(v/total)),brightness=(avg[0]*299+avg[1]*587+avg[2]*114)/1000;
        const rgbString=v=>"rgb("+v.join(",")+")";
        const gradient="linear-gradient(180deg,"+colors.map((v,i)=>rgbString(v)+" "+Math.round(i*100/(colors.length-1))+"%").join(",")+")";
        const light=brightness>148;
        resolve({color:rgbString(avg),gradient,text:light?"#302c2d":"#fff",label:light?"#ffffffb8":"#161619a6",outline:light?"#ffffff80":"#0008"});
      }catch{resolve(fallback);}
    };img.onerror=()=>resolve(fallback);img.src=book.cover;
  });
  spineTones.set(key,promise);return promise;
}
function revealCard(card){
  if(shelfActive===card)return;
  if(shelfActive)shelfActive.classList.remove("revealed");
  shelfActive=card;
  if(!card)return;
  card.classList.add("revealed");
  // Keep the full jacket visible while the spine expands near either end.
  const shelf=$("shelf-scroll"),start=performance.now();
  function fit(now){
    if(shelfActive!==card||currentScreen!=="shelf"||transitioning)return;
    const rect=card.getBoundingClientRect(),bounds=shelf.getBoundingClientRect();
    const margin=Math.max(0,Math.min(bounds.width*.10,(bounds.width-rect.width)/2));
    if(rect.right>bounds.right-margin)shelf.scrollLeft+=rect.right-bounds.right+margin;
    else if(rect.left<bounds.left+margin)shelf.scrollLeft+=rect.left-bounds.left-margin;
    if(now-start<430&&!reduced())requestAnimationFrame(fit);
  }
  requestAnimationFrame(fit);
}
function buildBookCard(book){
  const card=el("button","book-card");card.type="button";card.setAttribute("aria-label","Read "+book.title);

  const model=el("span","book-model");
  const front=el("span","book-face book-front"),cover=coverElement(book);front.append(cover);
  const spine=el("span","book-spine"),label=el("span","spine-title",book.title);spine.append(label);
  const c=category(book.category);card.style.setProperty("--spine-color",c.color);card.style.setProperty("--spine-text",c.text);
  getSpineTone(book).then(t=>{
    card.style.setProperty("--spine-color",t.color);
    card.style.setProperty("--spine-text",t.text);
    if(t.gradient)card.style.setProperty("--spine-art",t.gradient);
    if(t.label)card.style.setProperty("--spine-label",t.label);
    if(t.outline)card.style.setProperty("--spine-outline",t.outline);
  });
  model.append(front,el("span","book-face book-back"),spine,el("span","book-foreedge"),el("span","book-top"),el("span","book-bottom"));
  card.append(model,el("span","book-name-below",book.title));
  if(lastBook()===book.id)card.append(el("i","ribbon"));
  let pointer="mouse";
  card.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"&&!transitioning)revealCard(card);});
  card.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse"&&shelfActive===card&&!transitioning)revealCard(null);});
  card.addEventListener("pointerdown",e=>{pointer=e.pointerType;});
  card.addEventListener("focus",()=>{if(card.matches(":focus-visible"))revealCard(card);});
  card.addEventListener("blur",()=>{if(shelfActive===card)revealCard(null);});
  card.onclick=e=>{
    if(transitioning)return;
    if(e.detail!==0&&pointer==="touch"&&shelfActive!==card){revealCard(card);return;}
    revealCard(card);openBook(book,front);
  };
  return card;
}
const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});
function parseTags(value){
  const raw=Array.isArray(value)?value.filter(t=>typeof t==="string").join(" "):String(value||"");
  return [...new Set(raw.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}_][\p{L}\p{N}\p{M}_-]*/gu)||[])];
}
function tagsOf(book){
  return [...new Set([category(book.category).name.replaceAll(" ","-"),...parseTags(book.tags)])];
}
function sortBooks(list){
  const order=$("order").value;
  return [...list].sort((a,b)=>{
    const title=collator.compare(a.title,b.title);
    if(order==="az"||order==="za")return order==="az"?title:-title;
    return ((b.updated||0)-(a.updated||0))*(order==="recent"?1:-1)||title;
  });
}
$("search-order").innerHTML=$("order").innerHTML;
for(const id of ["order","search-order"]){
  const select=$(id);
  select.value=safeLocalGet("runa:sort")||"az";
  if(!select.value)select.value="az";
  select.onchange=()=>{
    $("order").value=$("search-order").value=select.value;
    safeLocalSet("runa:sort",select.value);
    if(currentScreen==="shelf")renderShelf(currentCategory);
    if($("search-dialog").open)searchTitles();
  };
}
$("tag-filter").onchange=()=>renderShelf(currentCategory);
function renderShelf(cat){
  const c=category(cat),all=bookByCategory(c.id),filter=$("tag-filter");
  const prev=filter.dataset.cat===cat?filter.value:"";
  filter.dataset.cat=cat;
  const tags=[...new Set(all.flatMap(b=>parseTags(b.tags)))].sort(collator.compare);
  filter.replaceChildren(new Option("All tags",""),...tags.map(t=>new Option("#"+t,t)));
  filter.value=tags.includes(prev)?prev:"";
  filter.disabled=!tags.length;
  const list=sortBooks(filter.value?all.filter(b=>tagsOf(b).includes(filter.value)):all);
  $("collection-title").textContent=c.name;
  $("number").textContent="0"+(categories.indexOf(c)+1)+" / 05";
  const shelf=$("shelf-scroll"),grid=$("book-grid");revealCard(null);grid.replaceChildren();$("empty-shelf").hidden=!!list.length;
  shelf.classList.toggle("is-empty",!list.length);
  shelfCount=list.length;
  const touch=matchMedia("(hover:none)").matches;
  $("book-count").textContent=list.length+" "+(list.length===1?"book":"books")+(list.length?(touch?" · Tap to reveal, tap again to read":" · Hover to reveal, click to read"):"");
  for(const book of list)grid.append(buildBookCard(book));
  shelf.scrollLeft=0;
}

const shelfScroll=$("shelf-scroll");

shelfScroll.addEventListener("wheel",e=>{
  if(shelfCount<2||e.ctrlKey)return;e.preventDefault();revealCard(null);

  const delta=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;
  shelfScroll.scrollLeft+=delta*(e.deltaMode===1?17:e.deltaMode===2?shelfScroll.clientWidth:1);

},{passive:false});
let touchStart=0;
shelfScroll.addEventListener("touchstart",e=>{touchStart=e.touches[0]?.clientX||0;},{passive:true});
shelfScroll.addEventListener("touchmove",e=>{if(Math.abs((e.touches[0]?.clientX||0)-touchStart)>8)revealCard(null);},{passive:true});
shelfScroll.addEventListener("keydown",e=>{
  if(!["ArrowLeft","ArrowRight"].includes(e.key)||e.target!==shelfScroll)return;
  e.preventDefault();revealCard(null);shelfScroll.scrollLeft+=(e.key==="ArrowLeft"?-1:1)*80;
});

async function openBook(book,front){
  if(transitioning)return;transitioning=true;
  if(reduced()){navigate("reader",book.category,book);transitioning=false;return;}
  await wait(110);
  const ghost=$("transition-cover"),rect=front.getBoundingClientRect();
  ghost.replaceChildren();ghost.className="transition-cover";
  const veil=el("div","book-opening-veil"),spread=el("div","opening-spread");
  const spreadW=Math.min(innerWidth*.9,innerHeight*1.13,800),spreadH=spreadW*.75;
  const initialScale=Math.max(.10,Math.min(1.1,Math.max(rect.width,72)/(spreadW/2)));
  const dx=rect.left+rect.width/2-innerWidth/2-spreadW*initialScale/4,dy=rect.top+rect.height/2-innerHeight/2;
  ghost.style.setProperty("--spread-width",spreadW+"px");ghost.style.setProperty("--spread-height",spreadH+"px");
  ghost.style.setProperty("--start-scale",initialScale);ghost.style.setProperty("--start-x",dx+"px");ghost.style.setProperty("--start-y",dy+"px");
  const left=el("div","opening-paper opening-left"),right=el("div","opening-paper opening-right");
  left.append(el("div","opening-paper-title",book.title),el("div","opening-paper-lines"));
  const first=book.chapters[0],excerpt=(first?.paragraphs||[]).map(p=>p.text).join("\n\n").slice(0,950);
  right.append(el("div","opening-paper-title",first?.title||book.title),el("div","opening-paper-text",excerpt));
  spread.append(left,right);
  const pages=el("div","turn-pages");for(let i=0;i<3;i++)pages.append(el("div","turn-page"));spread.append(pages);
  const jacket=el("div","opening-jacket"),jfront=el("div","opening-jacket-face");jfront.append(coverElement(book));jacket.append(jfront,el("div","opening-jacket-inside"));spread.append(jacket);ghost.append(veil,spread);
  ghost.hidden=false;ghost.getBoundingClientRect();
  requestAnimationFrame(()=>ghost.classList.add("unfold"));
  await wait(735);ghost.classList.add("turning");
  await wait(960);ghost.classList.add("zooming");
  await wait(470);navigate("reader",book.category,book);ghost.classList.add("dissolving");
  await wait(400);ghost.hidden=true;ghost.replaceChildren();ghost.className="transition-cover";transitioning=false;revealCard(null);
}
function renderReader(b){
  marks.read();
  safeLocalSet("recent:"+(activeScope||"device"),b.id);
  currentBook=b;currentCategory=b.category;$("reader-title").textContent=b.title;
  const saved=activeScope?Number(readCloudProgress(b.id)?.chapter):Number(safeLocalGet("chapter:"+b.id));
  closePDF?.();closePDF=null;
  $("reader").classList.toggle("pdf",!!b.pdf);
  $("pdf-panel").hidden=!b.pdf;
  if(b.pdf){
    $("chapter-content").replaceChildren();$("chapter-tabs").replaceChildren();
    closePDF=mountPDF(b.pdf,saved,page=>{
      if(activeScope)recordProgress(b.id,page,0);
      else safeLocalSet("chapter:"+b.id,String(page));
    },marks.attach);
    return;
  }
  currentChapter=Number.isInteger(saved)&&saved>=0&&saved<b.chapters.length?saved:0;
  renderChapterTabs();renderChapter(currentChapter,false);
}
function renderChapterTabs(){
  const tabs=$("chapter-tabs");tabs.replaceChildren();
  currentBook.chapters.forEach((ch,i)=>{
    const btn=el("button","",ch.label);btn.type="button";btn.id="chapter-tab-"+i;btn.setAttribute("role","tab");btn.setAttribute("aria-controls","chapter-content");btn.setAttribute("aria-label",ch.label==="P"?"Prolog":ch.label==="E"?"Epilog":ch.label==="Intro"?"Introduction":"Chapter "+ch.label);
    btn.onclick=()=>renderChapter(i,true);
    btn.onkeydown=e=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();
      const n=e.key==="Home"?0:e.key==="End"?currentBook.chapters.length-1:(i+(e.key==="ArrowLeft"?-1:1)+currentBook.chapters.length)%currentBook.chapters.length;
      renderChapter(n,true);tabs.children[n]?.focus();
    };
    tabs.append(btn);
  });
}
function addParagraph(parent,p){
  const node=el("p");
  if(Number.isFinite(p.before))node.style.marginTop=p.before+"pt";
  if(Number.isFinite(p.after))node.style.marginBottom=p.after+"pt";
  if(Number.isFinite(p.indent))node.style.textIndent=p.indent+"pt";
  if(Number.isFinite(p.left))node.style.marginLeft=p.left+"pt";
  if(Number.isFinite(p.lineHeight))node.style.lineHeight=p.lineHeight;
  if(["left","right","center","justify"].includes(p.align))node.style.textAlign=p.align;
  for(const run of p.runs?.length?p.runs:[{text:p.text||""}]){
    let r=document.createTextNode(run.text||"");
    if(run.underline){const u=el("u");u.append(r);r=u;}
    if(run.italic){const i=el("em");i.append(r);r=i;}
    if(run.bold){const s=el("strong");s.append(r);r=s;}
    node.append(r);
  }
  if(!node.textContent)node.append(el("br"));
  parent.append(node);
}
function renderChapter(index,userAction){
  const chapter=currentBook.chapters[index];if(!chapter)return;
  currentChapter=index;if(!activeScope)safeLocalSet("chapter:"+currentBook.id,String(index));
  const article=$("chapter-content");article.replaceChildren();article.setAttribute("aria-labelledby","chapter-tab-"+index);
  [...$("chapter-tabs").children].forEach((btn,i)=>{btn.setAttribute("aria-selected",String(i===index));btn.tabIndex=i===index?0:-1;});
  if(chapter.title)article.append(el("p","chapter-heading",chapter.title));
  if(chapter.paragraphs.length)chapter.paragraphs.forEach(p=>addParagraph(article,p));
  else article.append(el("p","chapter-empty","This chapter is empty."));
  const sc=$("reading-scroll");
  if(activeScope){
    const p=readCloudProgress(currentBook.id);ignoreProgressUntil=Date.now()+350;
    sc.scrollTop=userAction?0:(p?.chapter===index?Math.max(0,sc.scrollHeight-sc.clientHeight)*p.ratio:0);
    if(userAction)recordProgress(currentBook.id,index,0);
  }else sc.scrollTop=userAction?0:Number(safeLocalGet("scroll:"+currentBook.id+":"+index))||0;
  const next=currentBook.chapters[index+1];
  $("turn").hidden=!next;
  if(next){
    $("turn").textContent="Next  ·  "+(next.title||next.label)+"   →";
    $("turn").onclick=()=>{renderChapter(index+1,true);sc.focus({preventScroll:true})}
  }
  marks.attach(article,"chapter-"+index);
  highlight();meter();
  requestAnimationFrame(()=>{const tab=$("chapter-tab-"+index);if(!tab)return;const tabs=$("chapter-tabs");const rect=tab.getBoundingClientRect(),bounds=tabs.getBoundingClientRect();if(rect.left<bounds.left||rect.right>bounds.right)tabs.scrollLeft+=(rect.left+rect.right-bounds.left-bounds.right)/2;});
}
let ignoreProgressUntil=0,progressWriteTimer=null;
$("reading-scroll").addEventListener("scroll",()=>{
  if(currentScreen!=="reader"||!currentBook||currentBook.pdf)return;
  const sc=$("reading-scroll");
  if(!activeScope){safeLocalSet("scroll:"+currentBook.id+":"+currentChapter,String(sc.scrollTop));return;}
  if(Date.now()<ignoreProgressUntil)return;
  const id=currentBook.id,ch=currentChapter,ratio=sc.scrollTop/Math.max(1,sc.scrollHeight-sc.clientHeight),scope=activeScope;
  clearTimeout(progressWriteTimer);progressWriteTimer=setTimeout(()=>{if(scope===activeScope)recordProgress(id,ch,ratio);},220);
},{passive:true});

/* Import, review, edit, and save books */
for(const c of categories){const o=el("option","",c.name);o.value=c.id;$("book-category").append(o);}
function setStatus(text){$("import-status").textContent=text;}
function setCover(data){
  coverData=data||"";const preview=$("cover-preview");preview.replaceChildren();preview.hidden=!data;
  if(data){const img=el("img");img.src=data;img.alt="Selected cover";preview.append(img);}
}
function displayReview(chapters){
  const panel=$("chapter-review");panel.replaceChildren();panel.hidden=false;
  panel.append(el("p","",chapters.length+" "+(chapters.length===1?"chapter":"chapters")+" detected: "+chapters.map(c=>c.label).join(" · ")));
  const details=el("details");details.append(el("summary","","Review or adjust chapter breaks"));
  details.append(el("p","","Use a line beginning with ## followed by Prolog, Chapter 1, Chapter 2, or Epilog. Editing this text replaces the original paragraph formatting."));
  reviewArea=el("textarea");reviewArea.setAttribute("aria-label","Editable chapter breakdown");originalReview=toChapterText(chapters);reviewArea.value=originalReview;details.append(reviewArea);panel.append(details);
}
function openEditor(book=null,cat=currentCategory){
  const dialog=$("book-dialog");if(dialog.open)return;
  pdfFile=book?.pdf||null;
  editingId=book?.id||null;coverToken++;importedParagraphs=null;importedChapters=book?.chapters||null;reviewArea=null;originalReview="";parseToken++;isParsing=false;
  $("book-form").reset();$("book-tags").value=parseTags(book?.tags).map(t=>"#"+t).join(" ");$("dialog-title").textContent=book?"Book settings":"Add a book";
  $("book-title").value=book?.title||"";$("book-category").value=book?.category||cat;
  $("book-file").required=!book;$("delete-book").hidden=!book;$("save-book").disabled=false;
  setCover(book?.cover||"");$("chapter-review").hidden=true;$("chapter-review").replaceChildren();
  if(pdfFile)setStatus("Original PDF saved. Choose a file only to replace it.");
  else if(book){setStatus("Choose a new manuscript only if you want to replace the current one.");displayReview(book.chapters);}
  else setStatus("PDF keeps the original pages. DOCX detects chapter headings automatically.");
  dialog.showModal();
}
$("add-collection").onclick=()=>openEditor(null,currentCategory);
$("add-shelf").onclick=()=>openEditor(null,currentCategory);
$("empty-add").onclick=()=>openEditor(null,currentCategory);
$("manage-book").onclick=()=>openEditor(currentBook,currentBook.category);
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$("book-dialog").addEventListener("close",()=>{parseToken++;coverToken++;isParsing=false;});
$("book-file").addEventListener("change",async()=>{
  const file=$("book-file").files[0];if(!file)return;
  const token=++parseToken;pdfFile=null;isParsing=false;$("save-book").disabled=false;
  if(file.size>70*1024*1024){$("save-book").disabled=true;setStatus("Please choose a manuscript smaller than 70 MB.");$("book-file").value="";return;}
  if(!$("book-title").value.trim())$("book-title").value=file.name.replace(/\.(docx|pdf)$/i,"");
  importedParagraphs=null;importedChapters=null;reviewArea=null;$("chapter-review").hidden=true;
  isParsing=true;$("save-book").disabled=true;setStatus("Opening manuscript…");
  try{
    let paragraphs;
    if(/\.docx$/i.test(file.name))paragraphs=await parseDocx(file);
    else if(/\.pdf$/i.test(file.name)){
      setStatus("Checking original PDF pages…");
      const data=(await readData(file)).split(",")[1];
      const pdf=await openPDF(data),count=pdf.numPages;
      await pdf.destroy();
      if(token!==parseToken)return;
      pdfFile=data;importedChapters=[];
      setStatus(count+" "+(count===1?"page":"pages")+" · Original PDF layout preserved.");
      return;
    }
    else throw new Error("Choose a .docx or .pdf file.");
    if(token!==parseToken)return;
    importedParagraphs=paragraphs;importedChapters=splitChapters(paragraphs,$("book-title").value);
    displayReview(importedChapters);setStatus("Word manuscript imported. Original paragraph spacing and basic emphasis are retained.");
  }catch(error){
    if(token!==parseToken)return;
    setStatus(error.message||"Could not open this manuscript.");$("book-file").value="";
  }finally{if(token===parseToken){isParsing=false;$("save-book").disabled=!pdfFile&&!importedChapters;}}
});
function readData(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(file);});}
$("cover-file").addEventListener("change",async()=>{
  const f=$("cover-file").files[0];if(!f)return;
  if(f.size>15*1024*1024||!/^image\/(?:jpeg|png|webp|gif|avif|bmp)$/i.test(f.type)){notify("Choose a JPG, PNG, WebP, GIF or AVIF image under 15 MB.");$("cover-file").value="";return;}
  const token=++coverToken;
  try{const data=await readData(f);if(token===coverToken)setCover(data);}catch{notify("Unable to load the cover image.");}
});
$("book-form").addEventListener("submit",async e=>{
  e.preventDefault();if(isParsing)return;
  const old=books.find(b=>b.id===editingId),title=$("book-title").value.trim(),cat=$("book-category").value;
  if(!title)return;
  let chapters;
  if(reviewArea&&reviewArea.value!==originalReview)chapters=fromChapterText(reviewArea.value);
  else if(importedParagraphs)chapters=splitChapters(importedParagraphs,title);
  else chapters=importedChapters||old?.chapters;
  if(!pdfFile&&!chapters?.some(c=>c.paragraphs?.some(p=>p.text.trim()))){setStatus("A readable manuscript is required.");return;}
  const updated={id:old?.id||crypto.randomUUID(),title,tags:parseTags($("book-tags").value),category:cat,cover:coverData,chapters,...(pdfFile?{pdf:pdfFile}:{}),marks:cleanMarks(old?.marks),notes:cleanNotes(old?.notes),updated:Date.now()};
  if(activeScope&&pdfFile&&new Blob([JSON.stringify(updated)]).size>35*1024*1024){
    setStatus("This PDF and cover exceed the 35 MiB encoded sync limit. Choose a smaller PDF (about 26 MiB or less) or cover.");return;
  }
  $("save-book").disabled=true;
  try{
    await storeBooks([updated]);$("tag-filter").value="";$("book-dialog").close();
    if(currentScreen==="reader"&&old)navigate("reader",cat,updated,true);
    else navigate("shelf",cat);
    notify((old?"Book updated.":"Book added to "+category(cat).name+".")+(activeScope?" Cloud sync queued.":""));
  }catch{setStatus("Couldn't save the book. Your browser storage may be full or unavailable.");}
  finally{$("save-book").disabled=false;}
});
$("delete-book").onclick=async()=>{
  if(!editingId||!confirm(activeScope?"Delete this book from your synced library on all devices?":"Delete this book from this browser? You can restore it from an exported backup."))return;
  try{const cat=books.find(b=>b.id===editingId)?.category||currentCategory;await removeBook(editingId);$("book-dialog").close();navigate("shelf",cat);notify("Book deleted.");}
  catch{notify("Unable to delete this book.");}
};

/* Portable backups. No accounts, servers or tokens. */
function openBackup(){$("backup-status").textContent="";$("backup-file").value="";$("backup-dialog").showModal();}
$("backup-open").onclick=openBackup;$("shelf-backup").onclick=openBackup;
$("export-library").onclick=()=>{
  const blob=new Blob([JSON.stringify({format:"runa-library",version:1,books})],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="runa-library-backup-"+new Date().toISOString().slice(0,10)+".json";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);$("backup-status").textContent="Backup exported.";
};
function sanitizeBackup(book){
  if(!book||typeof book.title!=="string"||!book.title.trim()||!Array.isArray(book.chapters)||!categories.some(c=>c.id===book.category))throw new Error("Invalid book in backup.");
  if(book.pdf!==undefined&&(typeof book.pdf!=="string"||!book.pdf.length||book.pdf.length>98000000||book.pdf.length%4||/[^a-zA-Z0-9+/=]/.test(book.pdf)))throw Error("Invalid PDF data in backup.");
  const chapters=book.chapters.map(ch=>{
    if(!ch||typeof ch.label!=="string"||!Array.isArray(ch.paragraphs))throw new Error("Invalid chapter in backup.");
    return {label:ch.label.slice(0,20),title:typeof ch.title==="string"?ch.title.slice(0,300):"",paragraphs:ch.paragraphs.map(p=>{
      if(!p||typeof p.text!=="string")throw new Error("Invalid paragraph in backup.");
      const q={text:p.text,runs:Array.isArray(p.runs)?p.runs.filter(r=>r&&typeof r.text==="string").map(r=>({text:r.text,bold:!!r.bold,italic:!!r.italic,underline:!!r.underline})):[{text:p.text}]};
      for(const k of ["before","after","indent","left","lineHeight"])if(Number.isFinite(p[k]))q[k]=Math.max(-72,Math.min(120,p[k]));
      if(["left","right","center","justify"].includes(p.align))q.align=p.align;
      return q;
    })};
  });
  const cover=typeof book.cover==="string"&&/^data:image\/(jpeg|png|webp|gif|avif|bmp);base64,/i.test(book.cover)?book.cover:"";
  return {id:typeof book.id==="string"&&/^[a-zA-Z0-9-]{1,100}$/.test(book.id)?book.id:crypto.randomUUID(),title:book.title.slice(0,300),category:book.category,tags:parseTags(book.tags),chapters,cover,...(book.pdf?{pdf:book.pdf}:{}),marks:cleanMarks(book.marks),notes:cleanNotes(book.notes),updated:Number.isFinite(book.updated)?book.updated:Date.now()};
}
$("backup-file").addEventListener("change",async()=>{
  const f=$("backup-file").files[0];if(!f)return;
  $("backup-status").textContent="Checking backup…";
  try{
    const data=JSON.parse(await f.text());
    if(data?.format!=="runa-library"||data.version!==1||!Array.isArray(data.books))throw new Error("This is not a Runa library backup.");
    const records=data.books.map(sanitizeBackup).map(b=>activeScope?{...b,updated:Date.now()}:b);
    if(!confirm("Import "+records.length+" books? Matching book IDs will be updated; other books will remain.")){$("backup-status").textContent="Import cancelled.";return;}
    await storeBooks(records);$("backup-status").textContent="Imported "+records.length+" books.";
    if(currentScreen==="collections")renderCollections();else if(currentScreen==="shelf")renderShelf(currentCategory);
  }catch(e){$("backup-status").textContent=e.message||"Unable to import this backup.";}
});
/* Authenticated cloud library. Its cache and durable outbox are isolated by Firebase project and UID. */
function setSyncStatus(message){syncStatus=message;updateSyncUI();}
function updateSyncUI(){
  if(!$("sync-description"))return;
  const id=$("sync-identity");id.hidden=!cloudUser;id.textContent=cloudUser?.email||cloudUser?.displayName||"";
  $("sync-description").textContent=syncStatus;
  $("sync-setup").hidden=cloudConfigured;
  $("sync-sign-in").hidden=!cloudConfigured||!!cloudUser;$("sync-sign-in").disabled=!cloudReady;
  $("sync-sign-out").hidden=!cloudUser;
  $("sync-local-import").hidden=!cloudUser||!localBookCount;
  $("sync-local-import").textContent=localBookCount?"Copy "+localBookCount+" device "+(localBookCount===1?"book":"books")+" to my account":"Copy device books to my account";
  $("sync-retry").hidden=!cloudConfigured||(!cloudUser&&cloudReady);
  $("sync-extra").textContent=cloudUser?"Uploads and deletions are synchronized across devices. Sign out before sharing your browser; cached books are scoped to your account.":"Local mode stays available without signing in. Existing device books can be copied to your account once you sign in.";
  for(const id of ["sync-open","sync-shelf"]){
    const b=$(id);b.classList.toggle("connected",!!cloudUser);b.classList.toggle("pending",!!cloudUser&&/queued|syncing|pending|offline|error|failed|permission/i.test(syncStatus));
    b.textContent=cloudUser?(/^Library synced/.test(syncStatus)?"☁ Synced library":/fetching|syncing|connecting/i.test(syncStatus)?"☁ Syncing…":"☁ Sync pending"):"Cloud sync";
  }
}
function openSyncDialog(){updateSyncUI();if(!$("sync-dialog").open)$("sync-dialog").showModal();}
$("sync-open").onclick=openSyncDialog;$("sync-shelf").onclick=openSyncDialog;
function readCloudProgress(id,scope=activeScope){
  if(!scope)return null;
  try{return JSON.parse(safeLocalGet("progress:"+scope+":"+id)||"null");}catch{return null;}
}
function saveCloudProgress(id,p,scope=activeScope){
  if(scope)safeLocalSet("progress:"+scope+":"+id,JSON.stringify(p));
}
async function recordProgress(id,chapter,ratio){
  const scope=activeScope;if(!scope)return;
  const updated=Date.now(),token=crypto.randomUUID(),p={chapter,ratio:Math.max(0,Math.min(1,ratio)),updated,mutationId:token};
  saveCloudProgress(id,p,scope);
  try{
    db ||= await dbReady;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction("syncOutbox","readwrite");
      tx.objectStore("syncOutbox").put({key:progressKey(scope,id),scope,kind:"progress",id,chapter,ratio:p.ratio,updated,token});
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
    if(scope===activeScope)scheduleFlush(1700);
  }catch{}
}
function acceptRemoteProgress(list,scope){
  if(scope!==activeScope)return;
  for(const remote of list){
    if(!remote.id||!Number.isInteger(remote.chapter)||!Number.isFinite(remote.ratio)||!Number.isFinite(remote.updated))continue;
    const cached=readCloudProgress(remote.id,scope);
    if(!cached||remote.updated>cached.updated||(remote.updated===cached.updated&&String(remote.mutationId)>String(cached.mutationId)))saveCloudProgress(remote.id,{chapter:remote.chapter,ratio:Math.max(0,Math.min(1,remote.ratio)),updated:remote.updated,mutationId:remote.mutationId},scope);
  }
}
function refreshVisibleLibrary(){
  if(currentScreen==="collections")renderCollections();
  else if(currentScreen==="shelf")renderShelf(currentCategory);
  else if(currentScreen==="reader"){
    const still=books.find(b=>b.id===currentBook?.id);
    if(!still)navigate("shelf",currentCategory,null,true);
    else if(still.updated!==currentBook.updated)renderReader(still);
  }
}
let deferredReadId=null;
function afterAuthRoute(){
  const hash=location.hash;
  if(hash.startsWith("#read/")){
    try{
      const target=decodeURIComponent(hash.slice(6));
      if(activeScope&&!books.some(b=>b.id===target)){deferredReadId=target;show("collections");return;}
    }catch{}
  }
  restoreRoute();
}
async function reconcileManifests(list,user,scope,generation){
  if(scope!==activeScope||generation!==authGeneration)return;
  const caches=new Map((await allRecords("cloudBooks")).filter(x=>x.scope===scope).map(x=>[x.book.id,x]));
  const pending=new Set((await allRecords("syncOutbox")).filter(x=>x.scope===scope&&x.kind!=="progress").map(x=>x.id));
  let changed=false;
  for(const manifest of list){
    if(scope!==activeScope||generation!==authGeneration)return;
    if(!/^[a-zA-Z0-9-]{1,100}$/.test(manifest.id)||pending.has(manifest.id))continue;
    const cached=caches.get(manifest.id);
    if(manifest.deleted){if(cached)changed=(await cacheIfNoPending(scope,manifest.id,null,manifest))||changed;continue;}
    if(cached?.revision===manifest.revision)continue;
    const raw=await cloud.readBook(user,manifest.id,manifest),validated=sanitizeBackup(raw);
    if(validated.id!==manifest.id)throw new Error("Invalid synced book identifier.");
    validated.updated=manifest.updated;
    changed=(await cacheIfNoPending(scope,manifest.id,validated,manifest))||changed;
  }
  if(scope!==activeScope||generation!==authGeneration)return;
  if(changed){await loadBooks();refreshVisibleLibrary();}
  if(deferredReadId){
    const b=books.find(x=>x.id===deferredReadId);
    if(b){deferredReadId=null;navigate("reader",b.category,b,true);}
  }
}
function enqueueReconcile(list,user,scope,generation){
  const action=reconcileChain.catch(()=>{}).then(()=>reconcileManifests(list,user,scope,generation));
  reconcileChain=action.catch(e=>{if(scope===activeScope)setSyncStatus("Sync error: "+cloudError(e));});
  return action;
}
function cloudError(error){
  const code=error?.code||"";
  if(code.includes("permission-denied"))return "Permission denied. Check your Firestore rules, exact Google email and database setup.";
  if(code.includes("unauthorized-domain"))return "Authorize your GitHub Pages domain in Firebase Authentication.";
  if(code.includes("popup-blocked"))return "Allow the Google sign-in popup and try again.";
  if(code.includes("popup-closed"))return "Google sign-in was closed. Try again when ready.";
  if(code.includes("operation-not-allowed"))return "Enable Google sign-in in Firebase Authentication.";
  if(code.includes("unavailable")||!navigator.onLine)return "Offline or network unavailable. Device changes remain queued.";
  return error?.message||"Please retry the cloud connection.";
}
function scheduleFlush(delay=350){
  if(!cloudUser||!cloud)return;
  clearTimeout(flushTimer);setSyncStatus(navigator.onLine?"Changes queued for sync…":"Offline — changes are saved here and queued.");
  flushTimer=setTimeout(flushOutbox,delay);
}
async function flushOutbox(){
  if(flushing||!cloudUser||!cloud||!activeScope)return;
  const scope=activeScope,user=cloudUser,generation=authGeneration;
  if(!navigator.onLine){setSyncStatus("Offline — changes are saved here and queued.");return;}
  flushing=true;let succeeded=false;
  try{
    const ops=(await allRecords("syncOutbox")).filter(o=>o.scope===scope).sort((a,b)=>a.updated-b.updated);
    if(ops.length)setSyncStatus("Syncing "+ops.length+" pending "+(ops.length===1?"change":"changes")+"…");
    for(const op of ops){
      if(scope!==activeScope||generation!==authGeneration)return;
      let result;
      if(op.kind==="progress"){
        result=await cloud.writeProgress(user,op);
        if(scope===activeScope)acceptRemoteProgress([{id:op.id,...result}],scope);
      }else result=await cloud.writeBook(user,op);
      if(scope!==activeScope||generation!==authGeneration)return;
      const removed=await deleteCompletedOp(op);
      if(removed&&op.kind==="book"&&!result.accepted){
        const copy={...op.book,id:crypto.randomUUID(),title:op.book.title+" (conflict copy)",updated:Date.now()};
        await storeBooks([copy]);notify("A newer cloud edit exists. Your edit was preserved as a conflict copy.");
      }else if(removed&&op.kind==="delete"&&!result.accepted)notify("A newer cloud edit was kept instead of deleting it.");
    }
    if(scope!==activeScope||generation!==authGeneration)return;
    // Fetch after publishing to catch a manifest that arrived while the local mutation was queued.
    const manifests=await cloud.fetchManifests(user);await enqueueReconcile(manifests,user,scope,generation);
    if(scope!==activeScope||generation!==authGeneration)return;
    const remaining=(await allRecords("syncOutbox")).filter(o=>o.scope===scope);
    if(!remaining.length)setSyncStatus("Library synced across your signed-in devices.");
    else setSyncStatus(remaining.length+" pending changes.");
    succeeded=true;
  }catch(error){if(scope===activeScope)setSyncStatus("Sync error: "+cloudError(error));}
  finally{
    flushing=false;
    if(succeeded&&scope===activeScope){const pending=(await allRecords("syncOutbox")).some(o=>o.scope===scope);if(pending)scheduleFlush(450);}
    else if(scope!==activeScope&&cloudUser)scheduleFlush(50);
  }
}
async function authChanged(user){
  const generation=++authGeneration;clearTimeout(flushTimer);unwatchBooks?.();unwatchProgress?.();unwatchBooks=unwatchProgress=null;
  const oldScope=activeScope;cloudUser=user;activeScope=user?cloud.scopeFor(user):null;deferredReadId=null;
  if(oldScope!==activeScope){$("search-dialog").close();$("notebook").close();$("entries").replaceChildren();$("results").replaceChildren();$("memo").value="";$("passage").textContent=""}
  if(oldScope!==activeScope&&$("book-dialog").open)$("book-dialog").close();
  await loadBooks();if(generation!==authGeneration)return;
  if(oldScope!==activeScope&&currentScreen==="reader"&&oldScope!==null)navigate("collections",currentCategory,null,true);
  else if(currentScreen==="entrance"&&!transitioning)afterAuthRoute();
  else if(location.hash.startsWith("#read/")&&activeScope&&!books.some(b=>b.id===currentBook?.id))afterAuthRoute();
  else refreshVisibleLibrary();
  if(!user){setSyncStatus("Sign in with Google to open your synced library. Local device books remain available.");return;}
  const scope=activeScope;setSyncStatus("Fetching your private library…");
  unwatchBooks=cloud.watchBooks(user,list=>enqueueReconcile(list,user,scope,generation).catch(()=>{}),e=>{if(scope===activeScope)setSyncStatus("Sync error: "+cloudError(e));});
  unwatchProgress=cloud.watchProgress(user,list=>acceptRemoteProgress(list,scope),e=>{if(scope===activeScope)setSyncStatus("Sync error: "+cloudError(e));});
  scheduleFlush(50);
}
async function initCloud(){
  if(!cloudConfigured){updateSyncUI();return;}
  try{
    cloud=await createCloud();cloudReady=true;updateSyncUI();
    unwatchAuth?.();unwatchAuth=cloud.onAuth(user=>{authChanged(user).catch(e=>{setSyncStatus("Sync error: "+cloudError(e));});});
  }catch(error){setSyncStatus("Sync error: "+cloudError(error));cloudReady=false;restoreRoute();}
}
$("sync-sign-in").onclick=async()=>{
  if(!cloud||!cloudReady)return;
  $("sync-sign-in").disabled=true;
  try{await cloud.signIn();}catch(e){setSyncStatus("Sign-in error: "+cloudError(e));}
  finally{$("sync-sign-in").disabled=false;}
};
$("sync-sign-out").onclick=async()=>{
  if(!cloud)return;
  try{await cloud.signOut();}catch(e){setSyncStatus("Sign-out error: "+cloudError(e));}
};
$("sync-retry").onclick=()=>{if(!cloudReady)initCloud();else if(cloudUser)scheduleFlush(0);};
$("sync-local-import").onclick=async()=>{
  if(!activeScope)return;
  const local=await allRecords("books"),existing=new Set(books.map(b=>b.id));
  const fresh=local.filter(b=>!existing.has(b.id)).map(b=>({...b,updated:Date.now()}));
  if(!fresh.length){notify("All device books already exist in this cloud library.");return;}
  if(!confirm("Copy "+fresh.length+" device books to your signed-in cloud account? Their manuscripts and covers will be stored in your private Firebase library."))return;
  try{await storeBooks(fresh);refreshVisibleLibrary();notify("Device books copied; cloud sync queued.");}catch(e){setSyncStatus("Import error: "+cloudError(e));}
};
window.addEventListener("online",()=>{if(cloudUser)scheduleFlush(50);else if(cloudConfigured&&!cloudReady)initCloud();});
window.addEventListener("offline",()=>{if(cloudUser)setSyncStatus("Offline — changes are saved here and queued.");});
// Touch and keyboard entry. The full glass surface remains a native button.
let dragX=null
$("door").onpointerdown=e=>{dragX=e.clientX}
$("door").onpointercancel=()=>dragX=null
$("door").onpointerup=e=>{
  if(dragX!==null&&Math.abs(e.clientX-dragX)>48)enter()
  dragX=null
}
function lastBook(){return safeLocalGet("recent:"+(activeScope||"device"))}
function intro(){
  $("inventory").textContent="05 collections   /   "+books.length+" "+(books.length===1?"book":"books")
  const b=books.find(book=>book.id===lastBook()),button=$("resume")
  button.hidden=!b
  if(b){
    button.replaceChildren(el("small","","Continue reading   ↗"),document.createTextNode(b.title))
    button.onclick=()=>navigate("reader",b.category,b)
  }else button.replaceChildren()
}
function centerFolder(i,smooth=false){
  const loop=$("collection-loop"),group=loop.children[1],card=group?.children[i]
  if(!card)return
  loop.scrollTo({top:card.offsetTop+card.offsetHeight/2-loop.clientHeight/2,behavior:smooth&&!reduced()?"smooth":"instant"})
}
function focusFolder(){
  const loop=$("collection-loop")
  const mid=loop.scrollTop+loop.clientHeight/2
  let best=Infinity,index=0
  const items=loop.querySelectorAll(".folder")
  items.forEach((card,i)=>{
    const d=Math.abs(card.offsetTop+card.offsetHeight/2-mid)
    if(d<best){index=i;best=d}
  })
  items.forEach((card,i)=>card.classList.toggle("active",i===index))
  centeredIndex=index%5;
  $("position").textContent="0"+(index%5+1)+" / 05"
}
function advance(step){
  const loop=$("collection-loop")
  loop.scrollBy({top:step*loopHeight/categories.length,behavior:reduced()?"instant":"smooth"})
}
$("prev").onclick=()=>advance(-1)
$("next").onclick=()=>advance(1)
$("collection-loop").onkeydown=e=>{
  if(e.target!==$("collection-loop"))return
  if(["ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();advance(e.key==="ArrowUp"?-1:1)}
  if(e.key==="Enter")e.target.querySelector(".active")?.click()
}
$("find").onclick=$("shelf-find").onclick=()=>{
  $("query").value="";
  const tags=[...new Set(books.flatMap(tagsOf))].sort(collator.compare);
  $("tag-list").replaceChildren(...tags.map(tag=>{
    const chip=el("button","","#"+tag);
    chip.onclick=()=>{
      const parts=queryParts(),token="#"+tag;
      $("query").value=(parts.includes(token)?parts.filter(p=>p!==token):[...parts,token]).join(" ");
      searchTitles();
    };
    return chip;
  }));
  searchTitles();$("search-dialog").showModal();
};
function queryParts(){
  return $("query").value.normalize("NFKC").toLowerCase().split(/[\s,]+/).filter(Boolean);
}
$("query").oninput=searchTitles;
function searchTitles(){
  const results=$("results"),parts=queryParts();
  for(const chip of $("tag-list").children)chip.setAttribute("aria-pressed",parts.includes(chip.textContent));
  results.replaceChildren();
  for(const book of sortBooks(books)){
    const tags=tagsOf(book),labels=tags.map(t=>"#"+t).join("  ");
    const text=[book.title,category(book.category).name,labels].join(" ").normalize("NFKC").toLowerCase();
    if(!parts.every(p=>p.startsWith("#")?tags.includes(p.slice(1)):text.includes(p)))continue;
    const row=el("button","rowlink",book.title);
    row.append(el("small","",labels));
    row.onclick=()=>{$("search-dialog").close();navigate("reader",book.category,book)};
    results.append(row);
  }
  const count=results.childElementCount;
  $("matches").textContent=count+(count===1?" book":" books");
  if(!count)results.append(el("p","",books.length?"No matches. Try removing a tag or changing the title.":"Add your first book to start searching."));
}
const defaults={type:"original",size:"11",measure:"740",spacing:"",light:"on"}
$("quiet").onclick=()=>{
  $("preferences").close()
  marks.read();$("reader").classList.add("quiet")
  $("leave-quiet").focus({preventScroll:true})
  meter()
}
function leaveQuiet(){
  $("reader").classList.remove("quiet")
  meter()
}
$("leave-quiet").onclick=leaveQuiet
$("chapter-content").onclick=()=>{if(getSelection().isCollapsed)leaveQuiet()}
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&!document.querySelector("dialog[open]"))leaveQuiet()
})
function meter(){
  const sc=$("reading-scroll")
  $("meter").style.setProperty("--progress",(100*sc.scrollTop/Math.max(1,sc.scrollHeight-sc.clientHeight))+"%")
}
$("reading-scroll").addEventListener("scroll",meter,{passive:true})
function typeset(){
  const r=$("reader"),sc=$("reading-scroll"),ratio=sc.scrollTop/Math.max(1,sc.scrollHeight-sc.clientHeight)
  r.dataset.type=$("type").value;r.dataset.light=$("light").value
  r.classList.toggle("spaced",!!$("spacing").value)
  r.style.setProperty("--spacing",$("spacing").value)
  r.style.setProperty("--size",$("size").value+"pt")
  r.style.setProperty("--width",$("measure").value+"px")
  $("size-value").textContent=$("size").value+" pt"
  sc.scrollTop=ratio*Math.max(0,sc.scrollHeight-sc.clientHeight)
  meter()
}
for(const key in defaults){
  $(key).value=safeLocalGet("format:"+key)||defaults[key]
  $(key).oninput=()=>{safeLocalSet("format:"+key,$(key).value);typeset()}
}
$("reset-format").onclick=()=>{
  for(const key in defaults){$(key).value=defaults[key];safeLocalSet("format:"+key,defaults[key])}
  typeset()
}
typeset()
$("format").onclick=()=>$("preferences").showModal()

// Anchors use character offsets, independent of fonts and inline Word styles.
let draft=null,noteBook=null,noteScope=null
function cleanNotes(list){
  return Array.isArray(list)?list.filter(n=>n&&Number.isInteger(n.chapter)&&Number.isInteger(n.start)&&n.start>=0&&typeof n.quote==="string"&&n.quote.length&&typeof n.memo==="string"&&typeof n.id==="string"):[]
}
function noteRange(n){
  const root=$("chapter-content")
  if(n.chapter!==currentChapter||root.textContent.slice(n.start,n.start+n.quote.length)!==n.quote)return null
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),range=new Range()
  let node,offset=0,started=false
  while(node=walk.nextNode()){
    const end=offset+node.length
    if(!started&&end>n.start){range.setStart(node,n.start-offset);started=true}
    if(started&&end>=n.start+n.quote.length){range.setEnd(node,n.start+n.quote.length-offset);return range}
    offset=end
  }
  return null
}
function highlight(){
  const notes=cleanNotes(currentBook.notes)
  $("notes").textContent=notes.length?"Notes · "+notes.length:"Notes"
  if(CSS.highlights&&window.Highlight)CSS.highlights.set("sun",new Highlight(...notes.map(noteRange).filter(Boolean)))
}
function selected(){
  const s=getSelection(),root=$("chapter-content")
  if(currentBook?.pdf||!s.rangeCount||s.isCollapsed||!root.contains(s.anchorNode)||!root.contains(s.focusNode))return null
  const r=s.getRangeAt(0),prefix=new Range()
  prefix.selectNodeContents(root);prefix.setEnd(r.startContainer,r.startOffset)
  const quote=r.toString()
  if(!quote.trim())return null
  return {chapter:currentChapter,start:prefix.toString().length,quote,memo:"",id:crypto.randomUUID()}
}
let pending=null
document.addEventListener("selectionchange",()=>{
  pending=currentScreen==="reader"&&!document.querySelector("dialog[open]")?selected():null
  $("annotate").hidden=!pending
})
$("annotate").onpointerdown=e=>e.preventDefault()
$("annotate").onclick=()=>{if(pending)editNote(pending)}
function openNotes(){
  noteBook=currentBook;noteScope=activeScope
  leaveQuiet()
  $("note-status").textContent=""
  $("annotate").hidden=true
  if(!$("notebook").open)$("notebook").showModal()
}
function editNote(n){
  openNotes();draft=n
  $("entries").hidden=true;$("note-form").hidden=false
  $("passage").textContent=n.quote;$("memo").value=n.memo
  $("erase").hidden=!cleanNotes(currentBook.notes).some(item=>item.id===n.id)
  getSelection().removeAllRanges()
}
$("notes").onclick=()=>{
  if(pending){editNote(pending);return}
  openNotes()
  const box=$("entries");box.replaceChildren();box.hidden=false;$("note-form").hidden=true
  box.append(el("p","","Select text in the chapter to highlight it or add a note."))
  for(const n of cleanNotes(currentBook.notes).sort((a,b)=>a.chapter-b.chapter||a.start-b.start)){
    const jump=el("button","rowlink",n.quote),edit=el("button","edit","Edit note")
    jump.append(el("small","",(currentBook.chapters[n.chapter]?.title||"Chapter "+(n.chapter+1))+"  ·  "+(n.memo||"Highlight")))
    jump.onclick=()=>{
      $("notebook").close()
      if(currentBook.chapters[n.chapter])renderChapter(n.chapter,true)
      const range=noteRange(n)
      if(!range){notify("The passage has changed. Your saved quotation is still in Notes.");return}
      const sc=$("reading-scroll")
      sc.scrollTop+=range.getBoundingClientRect().top-sc.getBoundingClientRect().top-50
    }
    edit.onclick=()=>editNote(n)
    box.append(jump,edit)
  }
}
async function saveNote(remove){
  if(noteBook!==currentBook||noteScope!==activeScope||currentScreen!=="reader"){
    $("note-status").textContent="The book changed. Reopen Notes before saving.";return
  }
  const notes=cleanNotes(currentBook.notes).filter(item=>item.id!==draft.id)
  if(!remove)notes.push({...draft,memo:$("memo").value})
  const updated={...currentBook,notes,updated:Date.now()}
  const controls=$("note-form").querySelectorAll("button")
  controls.forEach(b=>b.disabled=true)
  try{
    await storeBooks([updated])
    if(noteBook===currentBook&&activeScope===noteScope){currentBook=updated;highlight()}
    $("notebook").close()
  }catch{$("note-status").textContent="Could not save. Check available browser storage."}
  finally{controls.forEach(b=>b.disabled=false)}
}
$("note-form").onsubmit=e=>{e.preventDefault();saveNote(false)}
$("erase").onclick=()=>{if(confirm("Remove this highlight and its note?"))saveNote(true)}

try{
  await loadBooks();
  if(cloudConfigured){initCloud();}
  else{restoreRoute();updateSyncUI();}
}catch(err){show("entrance");notify("Browser storage is unavailable. Books cannot be saved in this session.");}

if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>notify("Offline reload is unavailable in this browser."));