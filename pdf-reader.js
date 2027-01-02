const $=id=>document.getElementById(id)
export async function openPDF(data){
  const lib=await import('./assets/pdfjs/pdf.min.mjs')
  const path=name=>new URL('./assets/pdfjs/'+name,import.meta.url).href
  lib.GlobalWorkerOptions.workerSrc=path('pdf.worker.min.mjs')
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),c=>c.charCodeAt(0))
  const task=lib.getDocument({data:bytes,isEvalSupported:false,cMapUrl:path('cmaps/'),cMapPacked:true,standardFontDataUrl:path('standard_fonts/'),wasmUrl:path('wasm/'),iccUrl:path('iccs/')})
  try{return await task.promise}catch(e){
    await task.destroy()
    throw Error(e.name==='PasswordException'?'Choose an unlocked PDF.':'This PDF could not be opened. Check the original file.')
  }
}
export function spread(page,count,dual){
  const start=dual?page-page%2:page
  return dual&&start+1<count?[start,start+1]:[start]
}
export function twoPages(w,h,shortSide,touch){
  return w>h&&w>=720&&!(touch&&shortSide<600)
}
export function mountPDF(data,saved,remember,attach){
  const box=$('pdf-view'),row=$('pdf-pages'),status=$('pdf-status'),jump=$('pdf-jump')
  let doc,dead=false,seq=0,page=0,zoom=1,tasks=[],timer,start
  function dual(){
    return twoPages(innerWidth,innerHeight,Math.min(screen.width,screen.height,innerWidth,innerHeight),matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0)
  }
  function visible(){return spread(page,doc.numPages,dual())}
  function cancel(){seq++;tasks.forEach(t=>t.cancel());tasks=[]}
  async function paint(){
    if(!doc||dead||!box.clientWidth)return
    cancel()
    const ticket=seq,ids=visible()
    if(box.style)box.style.touchAction=zoom===1?"pan-y pinch-zoom":"auto"
    $('pdf-prev').disabled=ids[0]===0
    $('pdf-next').disabled=ids.at(-1)===doc.numPages-1
    jump.value=page+1;jump.max=doc.numPages
    $('pdf-count').textContent=(ids.length===2?'–'+(ids[1]+1):'')+' / '+doc.numPages
    jump.value=ids[0]+1
    $('pdf-fit').textContent=zoom===1?'Fit':Math.round(zoom*100)+'%'
    $('pdf-less').disabled=zoom<=1
    $('pdf-more').disabled=zoom>=4
    row.replaceChildren()
    status.textContent='Opening pages…'
    try{
      const pages=await Promise.all(ids.map(i=>doc.getPage(i+1)))
      if(dead||ticket!==seq)return
      const sizes=pages.map(p=>p.getViewport({scale:1}))
      const fit=Math.min((box.clientWidth-20)/sizes.reduce((n,v)=>n+v.width,0),(box.clientHeight-20)/Math.max(...sizes.map(v=>v.height)))
      if(fit<=0)return
      const nodes=pages.map((p,i)=>{
        const c=document.createElement('canvas'),size=sizes[i],scale=fit*zoom
        const pixel=Math.min(scale*Math.max(1.5,devicePixelRatio),Math.sqrt(4800000/(size.width*size.height)),4096/Math.max(size.width,size.height))
        const viewport=p.getViewport({scale:pixel})
        c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height)
        c.style.width=size.width*scale+'px';c.style.height=size.height*scale+'px'
        c.setAttribute('aria-label','PDF page '+(ids[i]+1))
        tasks.push(p.render({canvasContext:c.getContext('2d'),viewport}))
        const sheet=document.createElement('div')
        sheet.className='pdf-sheet'
        sheet.append(c)
        attach(sheet,'pdf-'+ids[i])
        return sheet
      })
      await Promise.all(tasks.map(t=>t.promise))
      if(dead||ticket!==seq)return
      status.textContent=''
      row.replaceChildren(...nodes)
      box.scrollTop=0;box.scrollLeft=0
      pages.forEach(p=>p.cleanup())
    }catch(e){if(!dead&&ticket===seq)status.textContent='Could not display this page. Try Fit or reopen the book.'}
  }
  function go(n){
    if(!doc||!Number.isInteger(n))return
    page=Math.max(0,Math.min(doc.numPages-1,n))
    remember(page);paint()
  }
  function turn(dir){
    if(!doc)return
    const ids=visible(),target=dir>0?ids.at(-1)+1:ids[0]-(dual()?2:1)
    if(target>=0&&target<doc.numPages)go(target)
  }
  $('pdf-prev').onclick=()=>turn(-1);$('pdf-next').onclick=()=>turn(1)
  jump.onchange=()=>go(Number(jump.value)-1)
  jump.onkeydown=e=>{if(e.key==='Enter')jump.blur()}
  function resize(z){zoom=Math.min(4,Math.max(1,z));paint()}
  $('pdf-less').onclick=()=>resize(zoom-.5);$('pdf-more').onclick=()=>resize(zoom+.5);$('pdf-fit').onclick=()=>resize(1)
  function key(e){
    if(e.target.closest('textarea,input')||!doc||document.querySelector('dialog[open]')||e.target===jump||e.altKey||e.ctrlKey||e.metaKey)return
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();turn(e.key==='ArrowLeft'?-1:1)}
  }
  box.ontouchstart=e=>{start=!e.target.closest(".mark-layer")&&e.touches.length===1&&zoom===1?e.touches[0]:null}
  box.ontouchend=e=>{
    if(!start)return
    const t=e.changedTouches[0],dx=t.clientX-start.clientX,dy=t.clientY-start.clientY
    start=null
    if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5)turn(dx<0?1:-1)
  }
  document.addEventListener('keydown',key)
  // Keep the editor mounted while a mobile keyboard changes the viewport.
  function repaintAfterTyping(){
    clearTimeout(timer)
    timer=setTimeout(()=>{
      if(dead)return
      const active=document.activeElement
      const editor=active?.shadowRoot?.activeElement
      if(row.contains(active)&&editor?.tagName==='TEXTAREA'){
        editor.addEventListener('blur',repaintAfterTyping,{once:true})
        return
      }
      paint()
    },120)
  }
  const observer=new ResizeObserver(repaintAfterTyping)
  observer.observe(box)
  status.textContent='Opening PDF…'
  openPDF(data).then(pdf=>{
    if(dead)return pdf.destroy()
    doc=pdf;page=Math.min(pdf.numPages-1,Math.max(0,Number.isInteger(saved)?saved:0));paint()
  }).catch(e=>{if(!dead)status.textContent=e.message})
  return ()=>{dead=true;cancel();clearTimeout(timer);observer.disconnect();document.removeEventListener('keydown',key);box.ontouchstart=box.ontouchend=null;row.replaceChildren();doc?.destroy()}
}
