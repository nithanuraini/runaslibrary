const clamp=(n,max=1)=>Math.max(0,Math.min(n,max))
const valid=n=>Number.isFinite(n)&&n>=0&&n<=1
export function cleanMarks(list){
  if(!Array.isArray(list))return []
  return list.filter(m=>m&&typeof m.page==='string'&&/^(pdf|chapter)-\d+$/.test(m.page)&&
    (m.kind==='sticky'?valid(m.x)&&valid(m.y)&&typeof m.text==='string':
    ['pen','marker'].includes(m.kind)&&Array.isArray(m.points)&&m.points.length&&
      m.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(valid))))
}
const style=`
svg{display:block;position:absolute;inset:0;width:100%;height:100%;pointer-events:var(--capture,none);cursor:var(--cursor,auto);touch-action:none;user-select:none}
path{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke:var(--pen,#992042);stroke-width:2}
.marker{stroke:#ffcd14;stroke-width:17;opacity:.4}
.paper{position:absolute;pointer-events:auto;background:linear-gradient(135deg,#fff7bc,#ffeb98);border-radius:2px 2px 12px 2px;box-shadow:0 4px 13px #45280029;color:#633c23;font:12px system-ui;text-align:left}
.paper:focus-within,.paper:hover{z-index:3}
header{display:flex;background:#eebf4440;align-items:center}
button{background:none;color:inherit;cursor:pointer;border:0;height:32px;min-width:32px;font-size:18px}
button:hover{background:#bf853322}
.handle{flex:1;cursor:grab;touch-action:none;text-align:left;font:12px system-ui;padding-left:10px;user-select:none}
textarea{display:block;width:100%;box-sizing:border-box;height:104px;resize:none;font:16px/1.35 Georgia,serif;background:transparent;color:#513014;border:0;padding:8px 11px;outline-offset:-3px}
.fold textarea,.fold .handle,.fold .remove{display:none}
.fold{width:36px!important;border-radius:2px 2px 9px 2px}
.fold button{width:100%}
`
export function setupMarks(getBook,save,notify){
  const reader=document.getElementById('reader'),tools=document.querySelectorAll('#mark-tools button')
  let mode='read'
  function choose(next){
    mode=next
    reader.dataset.mark=mode
    tools.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===next)))
    if(next!=='read')getSelection().removeAllRanges()
  }
  for(const b of tools)b.onclick=()=>{
    choose(mode===b.dataset.mode?'read':b.dataset.mode)
    if(mode==='sticky')notify('Tap the page where you want your note.')
  }
  function attach(sheet,page){
    const [original,owner]=getBook()
    const host=document.createElement('div')
    host.className='mark-layer'
    sheet.append(host)
    const root=host.attachShadow({mode:'open'})
    root.innerHTML='<style>'+style+'</style><svg aria-label="Page drawings"></svg>'
    const svg=root.querySelector('svg')
    const pageMarks=()=> (getBook()[0].marks||[]).filter(m=>m.page===page)
    const commit=(add,remove)=>{
      const [book,scope]=getBook()
      if(!host.isConnected||reader.hidden||book?.id!==original.id||scope!==owner)return
      book.marks=(book.marks||[]).filter(m=>m!==remove)
      if(add)book.marks.push(add)
      save(book,scope)
    }
    const point=e=>{
      const r=host.getBoundingClientRect()
      return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)]
    }
    const paths=new Map()
    function pathFor(m){
      const p=document.createElementNS(svg.namespaceURI,'path')
      p.setAttribute('class',m.kind)
      svg.append(p);paths.set(m,p)
      draw(m,p)
      return p
    }
    function draw(m,p){
      const w=host.clientWidth,h=host.clientHeight
      p.setAttribute('d','M'+m.points.map(([x,y])=>x*w+' '+y*h).join(' L')+' l0.01 0')
    }
    function paper(m,fresh=false){
      const note=document.createElement('div')
      note.className='paper'
      note.innerHTML='<header><button class="handle" aria-label="Move sticky note">⠿ Note</button><button class="toggle"></button><button class="remove" aria-label="Delete sticky note">×</button></header><textarea aria-label="Sticky note" placeholder="A thought to keep…"></textarea>'
      root.append(note)
      const [grip,toggle,remove]=note.querySelectorAll('button'),area=note.querySelector('textarea')
      area.value=m.text
      function layout(){
        note.classList.toggle('fold',!!m.fold)
        toggle.textContent=m.fold?'✎':'−'
        toggle.title=m.fold?'Open sticky note':'Fold sticky note'
        note.style.width=Math.min(184,host.clientWidth)+'px'
        const h=Math.min(136,host.clientHeight)
        area.style.height=Math.max(0,h-32)+'px'
        note.style.left=clamp(m.x*host.clientWidth,host.clientWidth-note.offsetWidth)+'px'
        note.style.top=clamp(m.y*host.clientHeight,host.clientHeight-note.offsetHeight)+'px'
      }
      note.reposition=layout
      layout()
      let drag,timer
      grip.onpointerdown=e=>{
        const r=note.getBoundingClientRect()
        drag=[e.clientX-r.left,e.clientY-r.top]
        grip.setPointerCapture(e.pointerId)
      }
      grip.onpointermove=e=>{
        if(!drag)return
        const r=host.getBoundingClientRect()
        m.x=clamp(e.clientX-r.left-drag[0],r.width-note.offsetWidth)/r.width
        m.y=clamp(e.clientY-r.top-drag[1],r.height-note.offsetHeight)/r.height
        layout()
      }
      grip.onlostpointercapture=()=>{if(drag){drag=null;commit()}}
      toggle.onclick=()=>{m.fold=!m.fold;layout();commit()}
      remove.onclick=()=>{if(!m.text||confirm('Delete this sticky note?')){clearTimeout(timer);note.remove();commit(null,m)}}
      const flush=()=>{if(timer){clearTimeout(timer);timer=null;commit()}}
      area.oninput=()=>{m.text=area.value;clearTimeout(timer);timer=setTimeout(flush,450)}
      area.onblur=flush
      area.onkeydown=e=>{if(e.key==='Escape')area.blur()}
      if(fresh)area.focus({preventScroll:true})
    }
    for(const m of pageMarks())m.kind==='sticky'?paper(m):pathFor(m)
    new ResizeObserver(()=>{
      paths.forEach((p,m)=>draw(m,p))
      root.querySelectorAll('.paper').forEach(n=>n.reposition())
    }).observe(host)
    let stroke,id
    svg.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||mode==='read')return
      e.preventDefault()
      const [x,y]=point(e)
      if(mode==='sticky'){
        const m={kind:mode,page,x,y,text:''}
        document.getElementById("toast").hidden=true;commit(m);choose('read');paper(m,true);return
      }
      if(mode==='erase'){
        const pt=new DOMPoint(x*host.clientWidth,y*host.clientHeight)
        for(const [m,p] of [...paths].reverse()){
          p.style.strokeWidth='22'
          const hit=p.isPointInStroke(pt)
          p.style.strokeWidth=''
          if(hit){p.remove();paths.delete(m);commit(null,m);break}
        }
        return
      }
      id=e.pointerId;svg.setPointerCapture(id)
      stroke={kind:mode,page,points:[[x,y]]}
      pathFor(stroke)
    }
    svg.onpointermove=e=>{
      if(!stroke||id!==e.pointerId)return
      const [x,y]=point(e),[a,b]=stroke.points.at(-1)
      if(Math.hypot((x-a)*host.clientWidth,(y-b)*host.clientHeight)<1)return
      stroke.points.push([x,y]);draw(stroke,paths.get(stroke))
    }
    svg.onlostpointercapture=()=>{if(stroke){commit(stroke);stroke=null}}
  }
  window.addEventListener('pagehide',()=>document.activeElement?.shadowRoot?.activeElement?.blur())
  return {attach,read:()=>choose('read')}
}
