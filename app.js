import {parseDocx,parsePdf,splitChapters,toChapterText,fromChapterText} from "./parsers.js";

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;};
const categories=[
 {id:"stories",name:"stories",color:"#6A0A1F",text:"#F5F2EE"},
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
const dbReady=new Promise((resolve,reject)=>{
  const request=indexedDB.open("runa-library-v2",1);
  request.onupgradeneeded=()=>{request.result.createObjectStore("books",{keyPath:"id"});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
});
async function loadBooks(){
  db=await dbReady;
  books=await new Promise((res,rej)=>{const req=db.transaction("books").objectStore("books").getAll();req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error);});
  books.sort((a,b)=>(b.updated||0)-(a.updated||0));
}
async function storeBooks(records){
  db ||= await dbReady;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("books","readwrite"), os=tx.objectStore("books");
    records.forEach(b=>os.put(b));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
  await loadBooks();
}
async function removeBook(id){
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("books","readwrite");tx.objectStore("books").delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
  await loadBooks();
}
function notify(message){
  $("toast").textContent=message;$("toast").hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$("toast").hidden=true,4500);
}
function safeLocalGet(key){try{return localStorage.getItem(key)}catch{return null}}
function safeLocalSet(key,value){try{localStorage.setItem(key,value)}catch{}}
function statePath(view,cat,book){
  if(view==="entrance")return "#door";
  if(view==="collections")return "#collections";
  if(view==="shelf")return "#shelf/"+cat;
  return "#read/"+encodeURIComponent(book.id);
}
function navigate(view,cat=currentCategory,book=null,replace=false){
  const hash=statePath(view,cat,book);
  if(location.hash!==hash)history[replace?"replaceState":"pushState"]({}, "",hash);
  show(view,cat,book);
}
function show(view,cat=currentCategory,book=null){
  if(view==="reader"&&!book)view="shelf";
  currentScreen=view;currentCategory=cat;
  for(const s of ["entrance","collections","shelf","reader"])$(s).hidden=s!==view;
  if(view==="entrance"){$("entrance").classList.remove("opening");$("door").disabled=false;$("enter-text").disabled=false;}
  if(view==="collections")renderCollections();
  if(view==="shelf")renderShelf(cat);
  if(view==="reader")renderReader(book);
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

function growIvy(){
  const ivy=$("ivy");
  // A hand-arranged winding branch geometry, with individually animated leaves and flowers.
  let seed=127;
  const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  const paths=[
    Array.from({length:30},(_,i)=>[7+7*Math.sin(i*.51)+i*.12,3+i*2.9]),
    Array.from({length:31},(_,i)=>[94+6*Math.sin(i*.49)-i*.1,0+i*2.8]),
    Array.from({length:20},(_,i)=>[8+i*4.55,5-7*Math.sin(i/19*Math.PI)+2.8*Math.sin(i*.62)])
  ];
  for(const path of paths){
    for(let i=0;i<path.length;i++){
      const [x,y]=path[i];
      if(i<path.length-1){
        const [x2,y2]=path[i+1];const branch=el("i","vine");
        // A segment in percentages of the ivy frame, sized on the dominant vertical axis.
        branch.style.left=x+"%";branch.style.top=y+"%";
        branch.style.height=Math.max(.7,Math.hypot((x2-x)*.65,y2-y))+"%";
        branch.style.setProperty("--angle",-Math.atan2((x2-x)*.65,y2-y)*180/Math.PI+"deg");
        ivy.append(branch);
      }
      for(let j=0;j<2;j++){
        const leaf=el("i","ivy-leaf"+(random()<.22?" gold":""));
        leaf.style.left=(x+(j?0.6:-1.9)+random()*2)+"%";
        leaf.style.top=(y-1+random()*1.5)+"%";
        leaf.style.setProperty("--leaf-size",(2.9+random()*2.8)+"dvh");
        leaf.style.setProperty("--r",(j?30+random()*100:145+random()*100)+"deg");
        leaf.style.setProperty("--time",(3.6+random()*3)+"s");
        leaf.style.setProperty("--delay",(-random()*8)+"s");
        ivy.append(leaf);
      }
      if(random()<.31){
        const flower=el("i","flower"+(random()<.45?" yellow":""));
        flower.style.left=(x-2.1+random()*3)+"%";flower.style.top=(y-1)+"%";
        flower.style.setProperty("--flower-size",(2.25+random()*1.65)+"dvh");
        flower.style.setProperty("--r",random()*90+"deg");flower.style.setProperty("--delay",(-random()*5)+"s");
        ivy.append(flower);
      }
    }
  }
}
growIvy();
async function enter(){
  if(transitioning)return;transitioning=true;
  $("door").disabled=true;$("enter-text").disabled=true;$("entrance").classList.add("opening");
  await wait(1170);navigate("collections");transitioning=false;
}
$("door").addEventListener("click",enter);$("enter-text").addEventListener("click",enter);
$("back-door").onclick=()=>navigate("entrance");
$("back-collections").onclick=()=>navigate("collections");
$("back-shelf").onclick=()=>navigate("shelf",currentCategory);
let loopHeight=0;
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
  const loop=$("collection-loop");loop.replaceChildren();
  for(let g=0;g<3;g++){
    const group=el("div","collection-group");
    categories.forEach(c=>group.append(folder(c,g)));
    loop.append(group);
  }
  requestAnimationFrame(()=>{loopHeight=loop.firstElementChild?.offsetHeight||0;loop.scrollTop=loopHeight;});
}
$("collection-loop").addEventListener("scroll",()=>{
  const loop=$("collection-loop");
  if(!loopHeight||currentScreen!=="collections")return;
  if(loop.scrollTop<loopHeight*.5)loop.scrollTop+=loopHeight;
  else if(loop.scrollTop>loopHeight*1.5)loop.scrollTop-=loopHeight;
},{passive:true});
window.addEventListener("resize",()=>{if(currentScreen==="collections"){
  const loop=$("collection-loop"),old=loopHeight;loopHeight=loop.firstElementChild?.offsetHeight||0;
  if(old&&loopHeight)loop.scrollTop=loop.scrollTop/old*loopHeight;
}});
function coverElement(b){
  const cover=el("span","book-cover");
  if(b.cover){
    const image=el("img");image.src=b.cover;image.alt="Cover of "+b.title;image.loading="lazy";cover.append(image);
  }else{const fallback=el("span","fallback-cover",b.title);fallback.append(el("small","","runa"));cover.append(fallback);}
  return cover;
}
function renderShelf(cat){
  const c=category(cat),list=bookByCategory(c.id);$("collection-title").textContent=c.name;
  const grid=$("book-grid");grid.replaceChildren();$("empty-shelf").hidden=!!list.length;
  $("book-count").textContent=list.length+" "+(list.length===1?"book":"books");
  for(const book of list){
    const card=el("button","book-card");card.type="button";card.setAttribute("aria-label","Read "+book.title);
    const cover=coverElement(book);
    card.append(cover,el("span","book-title",book.title));card.onclick=()=>openBook(book,cover);grid.append(card);
  }
  $("shelf-scroll").scrollLeft=0;
  requestAnimationFrame(()=>{if(currentScreen==="shelf"&&$("shelf-scroll").scrollWidth>$("shelf-scroll").clientWidth+5)$("book-count").textContent=list.length+" "+(list.length===1?"book":"books")+" · Scroll sideways ↔";});
}
$("shelf-scroll").addEventListener("wheel",e=>{
  const shelf=$("shelf-scroll");
  if(shelf.scrollWidth>shelf.clientWidth+5 && Math.abs(e.deltaY)>Math.abs(e.deltaX) && !e.ctrlKey){e.preventDefault();shelf.scrollLeft+=e.deltaY;}
},{passive:false});
async function openBook(book,cover){
  if(transitioning)return;transitioning=true;
  if(reduced()){navigate("reader",book.category,book);transitioning=false;return;}
  const ghost=$("transition-cover"),rect=cover.getBoundingClientRect();
  ghost.replaceChildren(...[...cover.children].map(n=>n.cloneNode(true)));
  Object.assign(ghost.style,{left:rect.left+"px",top:rect.top+"px",width:rect.width+"px",height:rect.height+"px",opacity:1});
  ghost.hidden=false;
  const targetHeight=Math.min(innerHeight*1.6,Math.max(innerHeight*1.18,innerWidth*1.12)),targetWidth=targetHeight*rect.width/rect.height;
  const scale=targetHeight/rect.height, x=(innerWidth-rect.width)/2-rect.left,y=(innerHeight-rect.height)/2-rect.top;
  const anim=ghost.animate([{transform:"translate(0,0) scale(1)",opacity:1},{transform:"translate("+x+"px,"+y+"px) scale("+scale+")",opacity:1,offset:.65},{transform:"translate("+x+"px,"+y+"px) scale("+(Math.max(scale,targetWidth/rect.width)*1.06)+")",opacity:0}],{duration:900,easing:"cubic-bezier(.25,.6,.26,1)",fill:"forwards"});
  await wait(545);navigate("reader",book.category,book);
  try{await anim.finished;}catch{}
  ghost.hidden=true;ghost.replaceChildren();ghost.getAnimations().forEach(a=>a.cancel());transitioning=false;
}
function renderReader(b){
  currentBook=b;currentCategory=b.category;$("reader-title").textContent=b.title;
  const saved=Number(safeLocalGet("chapter:"+b.id));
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
  currentChapter=index;safeLocalSet("chapter:"+currentBook.id,String(index));
  const article=$("chapter-content");article.replaceChildren();article.setAttribute("aria-labelledby","chapter-tab-"+index);
  [...$("chapter-tabs").children].forEach((btn,i)=>{btn.setAttribute("aria-selected",String(i===index));btn.tabIndex=i===index?0:-1;});
  if(chapter.title)article.append(el("p","chapter-heading",chapter.title));
  if(chapter.paragraphs.length)chapter.paragraphs.forEach(p=>addParagraph(article,p));
  else article.append(el("p","chapter-empty","This chapter is empty."));
  const sc=$("reading-scroll");sc.scrollTop=userAction?0:Number(safeLocalGet("scroll:"+currentBook.id+":"+index))||0;
  requestAnimationFrame(()=>{const tab=$("chapter-tab-"+index);if(!tab)return;const tabs=$("chapter-tabs");const rect=tab.getBoundingClientRect(),bounds=tabs.getBoundingClientRect();if(rect.left<bounds.left||rect.right>bounds.right)tabs.scrollLeft+=(rect.left+rect.right-bounds.left-bounds.right)/2;});
}
$("reading-scroll").addEventListener("scroll",()=>{if(currentScreen==="reader"&&currentBook)safeLocalSet("scroll:"+currentBook.id+":"+currentChapter,String($("reading-scroll").scrollTop));},{passive:true});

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
  editingId=book?.id||null;coverToken++;importedParagraphs=null;importedChapters=book?.chapters||null;reviewArea=null;originalReview="";parseToken++;isParsing=false;
  $("book-form").reset();$("dialog-title").textContent=book?"Book settings":"Add a book";
  $("book-title").value=book?.title||"";$("book-category").value=book?.category||cat;
  $("book-file").required=!book;$("delete-book").hidden=!book;$("save-book").disabled=false;
  setCover(book?.cover||"");$("chapter-review").hidden=true;$("chapter-review").replaceChildren();
  if(book){setStatus("Choose a new manuscript only if you want to replace the current one.");displayReview(book.chapters);}
  else setStatus("Chapter headings such as Prolog, Chapter 1, Bab 1 and Epilog are detected automatically.");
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
  const token=++parseToken;
  if(file.size>70*1024*1024){setStatus("Please choose a manuscript smaller than 70 MB.");$("book-file").value="";return;}
  if(!$("book-title").value.trim())$("book-title").value=file.name.replace(/\.(docx|pdf)$/i,"");
  importedParagraphs=null;importedChapters=null;reviewArea=null;$("chapter-review").hidden=true;
  isParsing=true;$("save-book").disabled=true;setStatus("Opening manuscript…");
  try{
    let paragraphs;
    if(/\.docx$/i.test(file.name))paragraphs=await parseDocx(file);
    else if(/\.pdf$/i.test(file.name))paragraphs=await parsePdf(file,(n,total)=>{if(token===parseToken)setStatus("Extracting PDF text: page "+n+" of "+total+"…");});
    else throw new Error("Choose a .docx or .pdf file.");
    if(token!==parseToken)return;
    importedParagraphs=paragraphs;importedChapters=splitChapters(paragraphs,$("book-title").value);
    displayReview(importedChapters);setStatus(/\.pdf$/i.test(file.name)?"PDF imported. Check the detected paragraphs and chapter breaks.":"Word manuscript imported. Original paragraph spacing and basic emphasis are retained.");
  }catch(error){
    if(token!==parseToken)return;
    setStatus(error.message||"Could not open this manuscript.");$("book-file").value="";
  }finally{if(token===parseToken){isParsing=false;$("save-book").disabled=false;}}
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
  if(!chapters?.some(c=>c.paragraphs?.some(p=>p.text.trim()))){setStatus("A readable manuscript is required.");return;}
  const updated={id:old?.id||crypto.randomUUID(),title,category:cat,cover:coverData,chapters,updated:Date.now()};
  $("save-book").disabled=true;
  try{
    await storeBooks([updated]);$("book-dialog").close();
    if(currentScreen==="reader"&&old)navigate("reader",cat,updated,true);
    else navigate("shelf",cat);
    notify(old?"Book updated.":"Book added to "+category(cat).name+".");
  }catch{setStatus("Couldn't save the book. Your browser storage may be full or unavailable.");}
  finally{$("save-book").disabled=false;}
});
$("delete-book").onclick=async()=>{
  if(!editingId||!confirm("Delete this book from this browser? You can restore it from an exported backup."))return;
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
  return {id:typeof book.id==="string"&&/^[a-zA-Z0-9-]{1,100}$/.test(book.id)?book.id:crypto.randomUUID(),title:book.title.slice(0,300),category:book.category,chapters,cover,updated:Number.isFinite(book.updated)?book.updated:Date.now()};
}
$("backup-file").addEventListener("change",async()=>{
  const f=$("backup-file").files[0];if(!f)return;
  $("backup-status").textContent="Checking backup…";
  try{
    const data=JSON.parse(await f.text());
    if(data?.format!=="runa-library"||data.version!==1||!Array.isArray(data.books))throw new Error("This is not a Runa library backup.");
    const records=data.books.map(sanitizeBackup);
    if(!confirm("Import "+records.length+" books? Matching book IDs will be updated; other books will remain.")){$("backup-status").textContent="Import cancelled.";return;}
    await storeBooks(records);$("backup-status").textContent="Imported "+records.length+" books.";
    if(currentScreen==="collections")renderCollections();else if(currentScreen==="shelf")renderShelf(currentCategory);
  }catch(e){$("backup-status").textContent=e.message||"Unable to import this backup.";}
});
try{await loadBooks();restoreRoute();}
catch(err){show("entrance");notify("Browser storage is unavailable. Books cannot be saved in this session.");}
