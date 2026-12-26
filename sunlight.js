// Coconut fronds projected onto glass. Each tapered leaflet bends with its midrib.
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
const still=matchMedia('(prefers-reduced-motion: reduce)')
let frame,last=-100
function resize(){
  const scale=Math.min(1,920/Math.max(innerWidth,innerHeight))
  canvas.width=Math.ceil(innerWidth*scale)
  canvas.height=Math.ceil(innerHeight*scale)
  refresh()
}
function frond(t,x,y,length,angle,curve,phase,opacity,mirror=1){
  const sway=Math.sin(t*.8+phase)
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(mirror,1)
  ctx.rotate(angle+.034*sway)
  ctx.scale(length,length)
  ctx.fillStyle='#484d46'
  ctx.globalAlpha=opacity
  const arc=curve+.028*Math.sin(t*.94+phase)
  ctx.beginPath()
  ctx.moveTo(0,-.012)
  ctx.quadraticCurveTo(.52,-.005,1,arc)
  ctx.quadraticCurveTo(.52,.009,0,.012)
  ctx.fill()
  for(const side of [-1,1]){
    for(let i=0;i<33;i++){
      const n=i*17.51+side*5+phase
      const u=.015+i*.029+side*.004+.004*Math.sin(n)
      const a=arc*u*u
      const size=Math.pow(1-u,.51)*(.29+.045*Math.sin(n*3))
      const wind=.033*Math.sin(1.4*t+phase+5*u)+.012*Math.sin(t*2+n)
      const dx=size*(.38+.83*u+.12*Math.sin(n)+wind)
      const dy=size*(side*(.81-.22*u)+.29+wind)+dx*2*arc*u
      const bend=size*(.22+.07*Math.cos(n)+wind)
      const width=.019*(1-.5*u)*(1+.3*Math.sin(n))
      ctx.beginPath()
      ctx.moveTo(u,a)
      ctx.quadraticCurveTo(u+dx*.56+width,a+dy*.5-bend,u+dx,a+dy)
      ctx.quadraticCurveTo(u+dx*.56-width,a+dy*.5-bend,u,a)
      ctx.fill()
    }
  }
  ctx.restore()
}
function paint(now){
  if(now-last>=40||still.matches){
    last=now
    const t=now*.001,w=canvas.width,h=canvas.height,s=Math.sqrt(w*h)
    ctx.clearRect(0,0,w,h)
    frond(t,-.13*w,.09*h,.92*s,-.22,.31,1,.22)
    frond(t,-.05*w,-.08*h,.87*s,.69,.52,4,.21)
    frond(t,1.1*w,-.08*h,.74*s,.44,.45,2,.14,-1)
    frond(t,1.13*w,.68*h,.87*s,-.15,.47,5,.20,-1)
    frond(t,1.02*w,.59*h,.76*s,.86,.36,3,.13,-1)
    frond(t,-.17*w,.85*h,.59*s,-.44,.55,0,.13)
  }
  if(!still.matches)frame=requestAnimationFrame(paint)
}
function refresh(){
  cancelAnimationFrame(frame)
  const host=document.querySelector('.screen:not([hidden]):not(.night) .breeze')
  if(!host||document.hidden)return
  if(canvas.parentNode!==host)host.append(canvas)
  last=-100;paint(performance.now())
}
const observer=new MutationObserver(refresh)
document.querySelectorAll('.screen').forEach(s=>observer.observe(s,{attributes:true,attributeFilter:['hidden','class']}))
document.addEventListener('visibilitychange',refresh)
still.addEventListener('change',refresh)
window.addEventListener('resize',resize)
resize()
