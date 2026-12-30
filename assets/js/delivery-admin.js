(()=>{
 const type=document.querySelector('#deliveryType'),panel=document.querySelector('#deliveries')
 const storage=()=>window.supabase.createClient(window.CBK_SUPABASE.url,window.CBK_SUPABASE.key,{auth:{persistSession:false}}).storage.from('cbk-delivery')
 panel.innerHTML=`<form id="freeForm"><h2>Free client delivery</h2>
 <label>Gallery name <input name="title" required maxlength="120" placeholder="Smith Family – Final Portraits"></label>
 <label><input type="checkbox" name="single" checked> Individual downloads</label>
 <label><input type="checkbox" name="archive" checked> ZIP downloads</label>
 <p>Private and unlisted. Only people with your link can open this gallery.</p>
 <label>Optional password <input name="secret" type="password" autocomplete="new-password" minlength="10" maxlength="128" placeholder="10 or more characters"></label>
 <label hidden><input type="checkbox" name="remove"> Remove password</label>
 <p id="editNote" hidden>Leave the password blank to keep it. Changing password protection requires republishing.</p>
 <button>Create Gallery</button><button type="button" hidden>Cancel</button></form>
 <p role="status" tabindex="-1"></p><button id="refreshFree">Refresh galleries</button><div id="freeList"></div>`
 const form=panel.querySelector('form'),fields=form.elements,message=panel.querySelector('[role=status]'),list=panel.querySelector('#freeList')
 const [save,cancel]=form.querySelectorAll('button')
 let editing=null,busy=false
 async function call(action,body={}){
  const response=await fetch('/api/admin-api?delivery=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,admin:true,action})})
  const data=await response.json()
  if(!response.ok)throw Error(data.error||'Please retry.')
  return data
 }
 async function run(fn){
  if(busy)return
  busy=true;panel.inert=true;message.textContent='Working…'
  try{message.textContent=await fn()||'';if(message.textContent)message.scrollIntoView({block:'nearest'})}catch(e){message.textContent=e.message;message.scrollIntoView({block:'center'})}
  finally{busy=false;panel.inert=false}
 }
 function edit(g){
  editing=g;form.reset();cancel.hidden=!g
  fields.remove.parentNode.hidden=!g?.locked
  panel.querySelector('#editNote').hidden=!g
  save.textContent=g?'Save changes':'Create Gallery'
  if(g){
   fields.title.value=g.name;fields.single.checked=g.individual;fields.archive.checked=g.archive
   fields.title.focus()
  }
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const data={id:editing?.id,name:fields.title.value,individual:fields.single.checked,archive:fields.archive.checked,listed:false,password:fields.secret.value,removePassword:fields.remove.checked}
  if(data.listed&&!confirm('Show this gallery and its link publicly in Find Your Photos?'))return
  if(data.removePassword&&!confirm('Remove password protection?'))return
  run(async()=>{
   const result=await call(editing?'edit':'create',data)
   edit(null);await refresh()
   if(result.id)document.getElementById(result.id)?.scrollIntoView({block:'center'})
   return result.id?'Draft created. Select your finished JPEGs below.':'Changes saved.'
  })
 }
 cancel.onclick=()=>edit(null)
 async function upload(g,files){
  if(!files.length)throw Error('Select JPEG files first.')
  const store=storage()
  for(const [i,file] of files.entries()){
   message.textContent='Uploading '+(i+1)+' of '+files.length+' · '+file.name
   if(!/\.jpe?g$/i.test(file.name)||file.type!=='image/jpeg')throw Error('Choose JPEG files only.')
   const image=await createImageBitmap(file)
   const scale=Math.min(1,1440/Math.max(image.width,image.height))
   const canvas=document.createElement('canvas')
   canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale)
   canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);image.close()
   const preview=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86))
   if(!preview)throw Error('Could not prepare preview.')
   const info=await call('prepare',{id:g.id,filename:file.name,size:file.size})
   for(const [key,blob] of [[info.preview,preview],[info.original,file]]){
    const {error}=await store.uploadToSignedUrl(key.path,key.token,blob,{contentType:'image/jpeg',upsert:false,cacheControl:'0'})
    if(error&&!/already exists|duplicate/i.test(error.message))throw error
   }
   await call('finish',{id:g.id,photo:info.photo})
  }
 }
 async function refresh(){
  const {items}=await call('list')
  list.replaceChildren()
  for(const g of items){
   const row=document.createElement('article');row.id=g.id
   const name=document.createElement('strong');name.textContent=g.name;row.append(name)
   const info=document.createElement('p')
   info.textContent=[g.deleting?'Deletion pending':g.token?'Published':'Draft',g.count+' photos',g.listed?'Public listing':'Unlisted',g.locked?'Password protected':'Link access',g.pending?'Retry incomplete uploads':''].filter(Boolean).join(' · ')
   row.append(info)
   function button(label,fn){
    const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=fn;row.append(el);return el
   }
   function change(action,body={}){
    run(async()=>{await call(action,{id:g.id,...body});edit(null);await refresh();return action==='publish'?'Published. Copy the link below.':'Gallery updated.'})
   }
   if(!g.deleting){
    button('Edit',()=>edit(g))
    if(!g.token){
     const input=document.createElement('input')
     input.type='file';input.multiple=true;input.accept='image/jpeg';input.setAttribute('aria-label','JPEGs for '+g.name);row.append(input)
     button('Upload JPEGs',()=>run(async()=>{
      try{await upload(g,[...input.files])}finally{await refresh()}
      return 'Upload complete. Publish when ready.'
     }))
     button('Publish',()=>{if(!g.listed||confirm('Publish this gallery in the public directory?'))change('publish')}).disabled=!g.count||g.pending
    }else{
     const url=location.origin+'/client.html#'+g.token
     button('Copy Link',()=>run(async()=>{try{await navigator.clipboard.writeText(url);return 'Link copied.'}catch{prompt('Copy this link',url)}}))
     button('View',()=>window.open(url,'_blank','noopener'))
     button('Deactivate',()=>{if(confirm('Revoke this link and stop downloads?'))change('deactivate')})
    }
   }
   button('Delete permanently',()=>{if(prompt('Permanently delete all files? Type the gallery name to confirm: '+g.name)===g.name)change('delete',{confirm:g.name})}).className='danger'
   list.append(row)
  }
 }
 panel.querySelector('#refreshFree').onclick=()=>run(refresh)
 type.onchange=()=>{
  panel.hidden=type.value!=='free';document.querySelector('#paidPanel').hidden=!panel.hidden
  if(!panel.hidden)run(refresh)
 }
 function clear(){list.replaceChildren();edit(null);type.value='paid';type.onchange();message.textContent=''}
 const dash=document.querySelector('#adminDashboard')
 new MutationObserver(()=>{if(dash.hidden)clear()}).observe(dash,{attributes:true,attributeFilter:['hidden']})
 clear()
})()
