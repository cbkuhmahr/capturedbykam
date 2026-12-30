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
   find('client').querySelector('.tag').textContent=g.listed?'Complimentary gallery':'Private client gallery'
   find('client').querySelector('h1').textContent=g.name
   notice.textContent='Your photographs are ready. '+g.photos.length+' photos'+(g.archive||g.individual?' · Complimentary Download | Full Resolution':' · Preview only')
   const url='/api/admin-api?delivery=1&id='+g.id+'&mode='
   link('View Photos ↓','#photos',controls,'outline')
   if(g.archive)link('Download All Photos',url+'zip')
   const selected=new Set()
   const choose=g.archive&&g.individual
   const submit=document.createElement('button')
   if(choose){
    const download=document.createElement('form')
    download.action=url+'zip';download.method='post'
    const input=document.createElement('input');input.type='hidden';input.name='selection'
    submit.className='outline';submit.disabled=true;submit.textContent='Download Selected'
    download.onsubmit=()=>{input.value=[...selected].join(',')}
    download.append(input,submit);controls.append(download)
   }
   for(const p of g.photos){
    const item=document.createElement('article'),view=document.createElement('button'),img=new Image()
    view.dataset.frame='';img.alt=p.name;img.loading='lazy';img.src=url+'preview&photo='+p.id
    img.onerror=()=>{notice.textContent='A photo could not load. Refresh to check access.'}
    view.append(img);item.append(view)
    if(choose){
     const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox'
     box.onchange=()=>{
      if(box.checked)selected.add(p.id);else selected.delete(p.id)
      submit.disabled=!selected.size;submit.textContent='Download Selected ('+selected.size+')'
     }
     label.append(box,' Select');item.append(label)
    }
    if(g.individual)link('Download JPEG',url+'file&photo='+p.id,item,'').setAttribute('aria-label','Download '+p.name)
    photos.append(item)
   }
  }catch(e){notice.textContent=e.message}
 }
 form.onsubmit=e=>{e.preventDefault();open(form.querySelector('input').value)}
 window.addEventListener('hashchange',()=>location.reload())
 open()
})()
