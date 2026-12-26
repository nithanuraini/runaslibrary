// All file parsing occurs on the user's device, using bundled PDF.js for PDFs.
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const child = (n,k) => n && [...n.children].find(x=>x.localName===k);
const kids = (n,k) => n ? [...n.children].filter(x=>x.localName===k) : [];
const att = (el,k) => el?.getAttributeNS(W,k) ?? el?.getAttribute("w:"+k) ?? el?.getAttribute(k);
const val = (n,k) => att(child(n,k),"val");
const clamp = (x,min,max) => Math.min(max,Math.max(min,x));
const twips = v => v!=null && Number.isFinite(+v) ? clamp(+v/20,-72,120) : undefined;
const xml = str => {
  const d = new DOMParser().parseFromString(str,"application/xml");
  if(d.querySelector("parsererror")) throw new Error("The Word file contains unreadable XML.");
  return d;
};
async function unzipFile(buffer, wanted){
  const a = new Uint8Array(buffer), view = new DataView(buffer);
  if(a.length<22) throw new Error("This file is not a valid DOCX.");
  let e = a.length-22;
  for(;e>=Math.max(0,a.length-65557);e--) if(view.getUint32(e,true)===0x06054b50) break;
  if(e<0 || view.getUint32(e,true)!==0x06054b50) throw new Error("This file is not a valid DOCX.");
  const count=view.getUint16(e+10,true), start=view.getUint32(e+16,true);
  if(count===65535 || start>=a.length) throw new Error("This DOCX uses an unsupported ZIP format.");
  let p=start;const result={};const decoder=new TextDecoder("utf-8");
  for(let i=0;i<count;i++){
    if(p+46>a.length || view.getUint32(p,true)!==0x02014b50) throw new Error("Invalid DOCX archive.");
    const method=view.getUint16(p+10,true), compressed=view.getUint32(p+20,true), length=view.getUint32(p+24,true),
      fn=view.getUint16(p+28,true),extra=view.getUint16(p+30,true),comment=view.getUint16(p+32,true),off=view.getUint32(p+42,true);
    const name=decoder.decode(a.subarray(p+46,p+46+fn));
    if(wanted.includes(name)){
      if(length>70*1024*1024)throw new Error("The document is too large to parse.");
      if(off+30>a.length||view.getUint32(off,true)!==0x04034b50) throw new Error("Invalid DOCX entry.");
      const begin=off+30+view.getUint16(off+26,true)+view.getUint16(off+28,true);
      if(begin+compressed>a.length)throw new Error("Corrupted DOCX archive.");
      const bytes=a.slice(begin,begin+compressed);
      if(method===0)result[name]=decoder.decode(bytes);
      else if(method===8){
        try{
          const ds=new DecompressionStream("deflate-raw");
          const stream=new Blob([bytes]).stream().pipeThrough(ds);
          result[name]=decoder.decode(await new Response(stream).arrayBuffer());
        }catch(err){throw new Error("Unable to decompress this Word file. Try a current version of Chrome, Edge, Firefox or Safari.");}
      }else throw new Error("Unsupported DOCX compression format.");
    }
    p+=46+fn+extra+comment;
  }
  return result;
}
function paragraphProperties(p){
  if(!p)return {};
  const sp=child(p,"spacing"), ind=child(p,"ind"), align=val(p,"jc");
  const res={};
  const before=twips(att(sp,"before")),after=twips(att(sp,"after")),
   first=twips(att(ind,"firstLine")), left=twips(att(ind,"left")??att(ind,"start"));
  if(before!==undefined)res.before=before;
  if(after!==undefined)res.after=after;
  if(first!==undefined)res.indent=first;
  else if(att(ind,"hanging")!=null)res.indent=-twips(att(ind,"hanging"));
  if(left!==undefined)res.left=left;
  if(align==="both"||align==="distribute")res.align="justify";
  else if(["left","center","right"].includes(align))res.align=align;
  const line=Number(att(sp,"line"));
  if(line>0 && (att(sp,"lineRule")??"auto")==="auto")res.lineHeight=clamp(line/240,0.9,3);
  if(att(sp,"beforeAutospacing")==="1")res.before=6;
  if(att(sp,"afterAutospacing")==="1")res.after=6;
  return res;
}
function runProperties(r){
  const res={}; if(!r)return res;
  const check = key => {
    const el=child(r,key);
    if(!el)return undefined;
    return !["0","false","off","none"].includes(att(el,"val"));
  };
  for(const [k,n] of [["bold","b"],["italic","i"],["underline","u"]]){
    const x=check(n);if(x!==undefined)res[k]=x;
  }
  return res;
}
function parseWordParagraph(p, styleMap, defaults, defaultStyle){
  const pPr=child(p,"pPr"), styleId=val(pPr,"pStyle")||defaultStyle;
  const sty=styleMap(styleId), styleName=sty.name||styleId||"";
  const format={...defaults.p,...sty.p,...paragraphProperties(pPr)};
  const inheritRuns={...defaults.r,...sty.r,...runProperties(child(pPr,"rPr"))};
  const runs=[];
  for(const r of p.getElementsByTagNameNS(W,"r")){
    // The closest paragraph is this one (avoids nested text boxes).
    let ancestor=r.parentElement;
    while(ancestor && ancestor.localName!=="p")ancestor=ancestor.parentElement;
    if(ancestor!==p)continue;
    let str="";
    for(const n of r.children){
      if(n.localName==="t")str+=n.textContent;
      else if(n.localName==="tab")str+="\t";
      else if(n.localName==="br"||n.localName==="cr")str+="\n";
    }
    if(str){
      const rp=child(r,"rPr"), rs=styleMap(val(rp,"rStyle"));
      runs.push({text:str,...inheritRuns,...rs.r,...runProperties(rp)});
    }
  }
  const text=runs.map(r=>r.text).join("");
  return {text,runs,...format,heading:/heading|judul|kepala|标题|標題/i.test(styleName)||!!child(pPr,"outlineLvl")};
}
export async function parseDocx(file){
  const entries=await unzipFile(await file.arrayBuffer(),["word/document.xml","word/styles.xml"]);
  if(!entries["word/document.xml"])throw new Error("The Word document has no readable body.");
  const doc=xml(entries["word/document.xml"]), styles=entries["word/styles.xml"]?xml(entries["word/styles.xml"]):null;
  const defs={p:{},r:{}};const map=new Map(),cache=new Map();let defaultStyle="Normal";
  if(styles){
    const st=styles.documentElement, dd=child(st,"docDefaults");
    defs.p=paragraphProperties(child(child(dd,"pPrDefault"),"pPr"));defs.r=runProperties(child(child(dd,"rPrDefault"),"rPr"));
    for(const style of kids(st,"style")){
      const id=att(style,"styleId");
      if(att(style,"default")==="1"&&att(style,"type")==="paragraph")defaultStyle=id;
      map.set(id,{base:val(style,"basedOn"),name:val(style,"name")||id,p:paragraphProperties(child(style,"pPr")),r:runProperties(child(style,"rPr"))});
    }
  }
  function resolve(id,seen=new Set()){
    if(!id||!map.has(id)||seen.has(id))return {name:id,p:{},r:{}};
    if(cache.has(id))return cache.get(id);
    seen.add(id);const me=map.get(id),base=resolve(me.base,seen);
    const result={name:me.name,p:{...base.p,...me.p},r:{...base.r,...me.r}};cache.set(id,result);return result;
  }
  const body=doc.getElementsByTagNameNS(W,"body")[0];
  if(!body)throw new Error("No document body found.");
  const paragraphs=[...body.getElementsByTagNameNS(W,"p")].map(p=>parseWordParagraph(p,resolve,defs,defaultStyle));
  if(!paragraphs.some(p=>p.text.trim()))throw new Error("The Word file contains no readable text.");
  return paragraphs;
}
let pdfjs;
export async function parsePdf(file,onProgress=()=>{}){
  pdfjs ||= await import("./assets/pdfjs/pdf.min.mjs");
  const base=new URL("./assets/pdfjs/",import.meta.url);
  pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdf.worker.min.mjs",base).href;
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:new URL("cmaps/",base).href,cMapPacked:true,standardFontDataUrl:new URL("standard_fonts/",base).href,wasmUrl:new URL("wasm/",base).href,iccUrl:new URL("iccs/",base).href});
  let doc;const paras=[];
  try{
    doc=await task.promise;
    for(let no=1;no<=doc.numPages;no++){
      onProgress(no,doc.numPages);
      const page=await doc.getPage(no), view=page.getViewport({scale:1}), content=await page.getTextContent();
      const lines=[];
      for(const item of content.items){
        if(!("str" in item)||!item.str.trim())continue;
        const x=item.transform[4],y=item.transform[5],h=Math.abs(item.height||item.transform[3]||11);
        const last=lines.at(-1);
        if(last && Math.abs(last.y-y)<Math.max(h,last.h)*.45){
          const sep=(last.end!=null && x-last.end>h*.13 && !last.text.endsWith(" "))?" ":"";
          last.text+=sep+item.str;last.end=x+(item.width||0);last.h=Math.max(h,last.h);
        }else lines.push({text:item.str,x,y,h,end:x+(item.width||0)});
      }
      const clean=lines.filter(l=>!( /^\s*\d{1,4}\s*$/.test(l.text) && (l.y<view.height*.07||l.y>view.height*.95) ));
      const sizes=clean.map(l=>l.h).sort((a,b)=>a-b),usual=sizes[Math.floor(sizes.length/2)]||11;
      let p=null,last=null;
      const flush=()=>{if(p?.text.trim())paras.push(p);p=null;};
      for(const line of clean){
        const t=line.text.trim(), heading=chapterHeading(t,line.h>usual*1.25,line.h>usual*1.25);
        const gap=last?Math.abs(last.y-line.y):0;
        const isNew= !last || !!heading || (gap>Math.max(usual*1.9,last.h*1.8)) || (p && line.x>last.x+usual*1.2 && /[.!?。！？…"'”’]$/.test(last.text.trim()));
        if(isNew)flush();
        if(heading||line.h>usual*1.35){
          flush();paras.push({text:t,heading:!!heading||line.h>usual*1.35,after:8,runs:[{text:t}]});
        }else{
          if(!p)p={text:t,runs:[],after:8};
          else p.text+=(p.text.endsWith("-")?"":" ")+t;
          p.runs=[{text:p.text}];
        }
        last=line;
      }
      flush();page.cleanup();
    }
  }finally{if(doc)await doc.destroy();else await task.destroy();}
  if(!paras.some(p=>p.text.trim()))throw new Error("No selectable text was found. Scanned/image-only PDFs need OCR before they can be imported.");
  return paras;
}
function romanNumber(s){
  const values={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};let total=0,last=0;
  for(const c of s.toUpperCase().split("").reverse()){const n=values[c];if(!n)return null;total+=n<last?-n:n;last=Math.max(last,n);}
  return total>0&&total<=999?total:null;
}
export function chapterHeading(text,allowBare=false,allowLoose=false){
  const s=text.replace(/^[#\s]+|\s+$/g,"").trim();
  if(s.length>150||s.includes("\n"))return null;
  const isSuffix=tail=>!tail.trim() || /^\s*[:–—.-]\s*/.test(tail) || (allowLoose && tail.length<90 && /^\s+/.test(tail));
  let m=s.match(/^(?:prolog(?:ue)?|prologe|序章)(.*)$/i);
  if(m&&isSuffix(m[1]))return {label:"P",title:s};
  m=s.match(/^(?:epilog(?:ue)?|epiloge|后记|後記|终章|終章)(.*)$/i);
  if(m&&isSuffix(m[1]))return {label:"E",title:s};
  m=s.match(/^(?:chapter|chap\.?|bab|ch\.?)\s*([0-9]{1,3}|[ivxlcdm]+)(.*)$/i);
  if(!m)m=s.match(/^第\s*(\d{1,3})\s*章(.*)$/);
  if(m&&isSuffix(m[2])){let n=/^\d+$/.test(m[1])?Number(m[1]):romanNumber(m[1]);if(n!=null)return {label:String(n),title:s};}
  if(allowBare&&(m=s.match(/^(\d{1,3})(?:\s*[.:–—-]\s*[^\n]{0,70})?$/)))return {label:String(Number(m[1])),title:s};
  return null;
}
export function splitChapters(paragraphs,title=""){
  const chapters=[];let current={label:"1",title:"",paragraphs:[]},found=false;
  const nonempty=ps=>ps.some(p=>p.text.trim());
  for(const p of paragraphs){
    let h=chapterHeading(p.text,p.heading || /^\s*\d{1,3}\s*$/.test(p.text),p.heading);
    if(h){
      if(nonempty(current.paragraphs)){
        if(!found){
          const useful=current.paragraphs.filter(p=>p.text.trim());
          if(useful.length===1 && useful[0].text.trim().toLowerCase()===title.trim().toLowerCase())current.paragraphs=[];
          else{current.label="Intro";current.title="Introduction";chapters.push(current);}
        }else chapters.push(current);
      }else if(found)chapters.push(current);
      current={...h,paragraphs:[]};found=true;
    }else current.paragraphs.push(p);
  }
  if(nonempty(current.paragraphs)||found)chapters.push(current);
  if(!chapters.length)chapters.push({label:"1",title:"",paragraphs:[]});
  return chapters;
}
export function toChapterText(chapters){
  return chapters.map(c=>{
    const standard=c.label==="P"?"Prolog":c.label==="E"?"Epilog":c.label==="Intro"?"Introduction":"Chapter "+c.label;
    const recognized=chapterHeading(c.title||"",true,true);
    const heading=recognized?.label===c.label?c.title:(c.title&&c.title!==standard?standard+" — "+c.title:standard);
    return "## "+heading+"\n"+c.paragraphs.map(p=>p.text).join("\n\n");
  }).join("\n\n");
}
export function fromChapterText(str){
  const result=[];let current={label:"1",title:"",paragraphs:[]};let buffer=[];
  const flush=()=>{for(const p of buffer.join("\n").trim().split(/\n\s*\n/)){if(p.trim())current.paragraphs.push({text:p.trim(),runs:[{text:p.trim()}],after:8});}buffer=[];};
  for(const line of str.split(/\r?\n/)){
    if(/^##\s+/.test(line)){
      flush();if(current.title||current.paragraphs.length)result.push(current);
      let title=line.replace(/^##\s+/,"").trim();
      const h=chapterHeading(title,true,true);
      current={label:h?.label??(title.toLowerCase()==="introduction"?"Intro":String(result.length+1)),title,paragraphs:[]};
    }else buffer.push(line);
  }
  flush();if(current.title||current.paragraphs.length)result.push(current);
  return result.length?result:[{label:"1",title:"",paragraphs:[]}];
}
