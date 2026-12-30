(()=>{
 const find=id=>document.getElementById(id)
 const form=find('unlock'),notice=find('notice'),controls=find('controls'),photos=find('photos')
 function link(label,url,target=controls,style='primary'){
  const a=document.createElement('a');a.textContent=label;a.href=url;a.className=style;target.append(a);return a
 }
 async function open(password){
  try{
   const response=await fetch('/api/admin-api?delivery=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'open',token:location.hash.slice(1),password})})
   const g=await response.json()
   form.hidden=![401,429,409].includes(response.status)
   form.reset()
   if(!response.ok)throw Error(g.error||'Please reopen your link.')
   document.querySelector('.tag').textContent=g.listed?'Complimentary gallery':'Private client gallery'
   find('client').querySelector('h1').textContent=g.name
   notice.textContent=g.photos.length+(g.photos.length===1?' photo':' photos')+
    (g.archive||g.individual?' · Full resolution':' · Preview only')
   const url='/api/admin-api?delivery=1&id='+g.id+'&mode='
   const all=g.archive&&link('Download all',url+'zip')
   if(all)all.setAttribute('aria-label','Download all photos as a ZIP')
   const selected=new Set()
   let selecting=false
   const submit=document.createElement('button')
   if(g.archive&&g.individual){
    const toggle=document.createElement('button')
    toggle.textContent='Select'
    const download=document.createElement('form')
    download.action=url+'zip';download.method='post';download.hidden=true
    const input=document.createElement('input');input.type='hidden';input.name='selection'
    submit.className='primary';submit.disabled=true;submit.textContent='Download selected'
    download.onsubmit=()=>{input.value=[...selected].join(',')}
    download.append(input,submit);controls.append(download,toggle)
    toggle.onclick=()=>{
     selecting=!selecting
     toggle.textContent=selecting?'Cancel':'Select'
     all.hidden=selecting;download.hidden=!selecting
     selected.clear();submit.disabled=true;submit.textContent='Download selected'
     for(const frame of photos.children){
      if(selecting)frame.setAttribute('aria-pressed','false')
      else frame.removeAttribute('aria-pressed')
     }
    }
   }
   for(const [i,p] of g.photos.entries()){
    const view=document.createElement('button'),img=new Image()
    view.dataset.frame=''
    if(g.individual)view.dataset.file=url+'file&photo='+p.id
    img.alt='Photo '+(i+1)
    if(i>=12)img.loading='lazy'
    img.src=url+'preview&photo='+p.id
    img.onerror=()=>{notice.textContent='A photo could not load. Refresh to check access.'}
    view.onclick=e=>{
     if(!selecting)return
     e.stopPropagation()
     if(selected.has(p.id))selected.delete(p.id)
     else selected.add(p.id)
     view.setAttribute('aria-pressed',String(selected.has(p.id)))
     submit.disabled=!selected.size
     submit.textContent=selected.size?'Download ('+selected.size+')':'Download selected'
    }
    view.append(img);photos.append(view)
   }
  }catch(e){notice.textContent=e.message}
 }
 form.onsubmit=e=>{e.preventDefault();open(form.querySelector('input').value)}
 window.addEventListener('hashchange',()=>location.reload())
 open()
})()
