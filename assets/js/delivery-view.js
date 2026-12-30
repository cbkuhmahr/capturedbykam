(()=>{
 document.addEventListener('click',event=>{
  const target=event.target.closest('[data-frame]')
  if(!target)return
  const frames=[...target.closest('.frames').querySelectorAll('[data-frame]:not([hidden]) img')]
  let index=frames.indexOf(target.querySelector('img')),x,y
  const viewer=document.createElement('dialog')
  viewer.className='viewer'
  viewer.setAttribute('aria-label','Photograph viewer')
  viewer.innerHTML='<img alt=""><div><button aria-label="Previous photo">←</button><span aria-live="polite"></span><button aria-label="Next photo">→</button><button>Close</button></div>'
  const img=viewer.querySelector('img')
  function show(delta){
   index=(index+delta+frames.length)%frames.length
   img.src=frames[index].src;img.alt=frames[index].alt
   viewer.querySelector('span').textContent=(index+1)+' / '+frames.length
  }
  const [prev,next,close]=viewer.querySelectorAll('button')
  prev.onclick=()=>show(-1);next.onclick=()=>show(1);close.onclick=()=>viewer.close()
  viewer.onkeydown=e=>{if(e.key==='ArrowLeft')show(-1);if(e.key==='ArrowRight')show(1)}
  viewer.ontouchstart=e=>{x=e.touches[0].clientX;y=e.touches[0].clientY}
  viewer.ontouchend=e=>{const t=e.changedTouches[0],dx=t.clientX-x;if(Math.abs(dx)>Math.max(45,Math.abs(t.clientY-y)))show(dx<0?1:-1)}
  viewer.onclose=()=>viewer.remove()
  document.body.append(viewer);show(0);viewer.showModal()
 })
})()