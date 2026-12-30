(()=>{
 document.addEventListener('click',event=>{
  const target=event.target.closest('[data-frame]')
  if(!target||target.hasAttribute('aria-pressed'))return
  const frames=[...target.closest('.frames').querySelectorAll('[data-frame]:not([hidden]) img')]
  let index=frames.indexOf(target.querySelector('img')),x,y
  const viewer=document.createElement('dialog')
  viewer.className='viewer'
  viewer.setAttribute('aria-label','Photograph viewer')
  viewer.innerHTML='<div class="top"><a hidden>Download</a><button>Close</button></div><img alt=""><div><button aria-label="Previous photo">‹</button><span aria-live="polite"></span><button aria-label="Next photo">›</button></div>'
  const img=viewer.querySelector('img')
  function show(delta){
   index=(index+delta+frames.length)%frames.length
   const file=frames[index].parentElement.dataset.file
   const save=viewer.querySelector('a')
   save.hidden=!file
   if(file)save.href=file
   img.src=frames[index].src;img.alt=frames[index].alt
   viewer.querySelector('span').textContent=(index+1)+' / '+frames.length
  }
  const [close,prev,next]=viewer.querySelectorAll('button')
  prev.onclick=()=>show(-1);next.onclick=()=>show(1);close.onclick=()=>viewer.close()
  viewer.onkeydown=e=>{if(e.key==='ArrowLeft')show(-1);if(e.key==='ArrowRight')show(1)}
  viewer.ontouchstart=e=>{if(e.touches.length!==1){x=null;return}x=e.touches[0].clientX;y=e.touches[0].clientY}
  viewer.ontouchend=e=>{if(x===null)return;const t=e.changedTouches[0],dx=t.clientX-x;if(Math.abs(dx)>Math.max(45,Math.abs(t.clientY-y)))show(dx<0?1:-1)}
  viewer.onclose=()=>viewer.remove()
  document.body.append(viewer);show(0);viewer.showModal()
 })
})()