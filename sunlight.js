// Project translucent, independently moving clusters of shade onto the white surface.
const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d')
const still=matchMedia('(prefers-reduced-motion: reduce)')
let seed=537, frame, last=-100, clusters=[]
function random(){seed=seed*16807%2147483647;return seed/2147483647}
function resize(){
  const scale=Math.min(1,840/Math.max(innerWidth,innerHeight))
  const w=canvas.width=Math.ceil(innerWidth*scale),h=canvas.height=Math.ceil(innerHeight*scale)
  const unit=Math.sqrt(w*h)
  seed=537
  clusters=[]
  // Trails of shade fall inward from off-screen branches.
  for(const [x,y,dx,dy,count] of [
    [-.09,.63,.57,-.68,12],[-.06,.32,.39,-.4,10],[.19,-.04,.59,.15,11],
    [1.08,.1,-.26,.51,10],[1.05,.49,-.47,.6,12],[1.1,.69,-.25,.46,8],
    [-.04,.98,.39,-.29,7],[-.09,.47,.25,.46,7]
  ]){
    const phase=random()*6
    for(let i=0;i<count;i++){
      const f=i/count,a=Math.atan2(dy*h,dx*w)+(random()-.5)*2.5
      const tile=document.createElement('canvas'),g=tile.getContext('2d')
      tile.width=tile.height=200
      g.translate(100,100);g.rotate(a)
      g.fillStyle='#4d514b'
      for(let j=0;j<18;j++){
        const u=random()*132-66,v=(random()-.5)*108
        g.globalAlpha=.35+.6*random()
        g.beginPath()
        g.ellipse(u,v,12+random()*21,5+random()*10,v*.016+random()-.5,0,Math.PI*2)
        g.fill()
      }
      clusters.push({tile,x:(x+dx*f+.14*(random()-.5))*w,y:(y+dy*f+.16*(random()-.5))*h,
        size:unit*(.19+random()*.21),phase:phase+f*2,offset:random()*6,alpha:.12+.15*random()})
    }
  }
  refresh()
}
function paint(now){
  if(now-last>=40||still.matches){
    last=now
    const t=now*.001
    ctx.clearRect(0,0,canvas.width,canvas.height)
    for(const c of clusters){
      const wave=Math.sin(t*.95+c.phase),rustle=Math.sin(1.63*t+c.offset)
      ctx.save()
      ctx.translate(c.x+c.size*(.064*wave+.024*rustle),c.y+c.size*.047*Math.cos(t*1.12+c.phase))
      ctx.rotate(.14*wave+.09*rustle)
      ctx.globalAlpha=c.alpha*(.89+.11*rustle)
      ctx.drawImage(c.tile,-c.size/2,-c.size/2,c.size,c.size)
      ctx.restore()
    }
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
