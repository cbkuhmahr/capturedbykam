(()=>{
 const picker=document.querySelector('.deliveryPicker'),panel=document.querySelector('#deliveries')
 const storage=()=>window.supabase.createClient(window.CBK_SUPABASE.url,window.CBK_SUPABASE.key,{auth:{persistSession:false}}).storage.from('cbk-delivery')
 panel.innerHTML=`<form id="freeForm">
 <div class="deliveryHead"><h2>New gallery</h2><span class="privateBadge">Private · Unlisted</span></div>
 <div class="deliveryFields">
 <label>Gallery name<input name="title" required maxlength="120" placeholder="Family portraits"></label>
 <label>Password <span>(optional)</span><input name="secret" type="password" autocomplete="new-password" minlength="10" maxlength="128" placeholder="10 or more characters"></label>
 </div>
 <label class="check" hidden><input type="checkbox" name="remove"> Remove password</label>
 <p id="editNote" hidden>Leave the password blank to keep it. Changing password protection requires republishing.</p>
 <div class="deliveryActions">
 <label class="check"><input type="checkbox" name="single" checked> Individual photos</label>
 <label class="check"><input type="checkbox" name="archive" checked> Full gallery ZIP</label>
 <button class="mainAction">Create Gallery</button><button type="button" hidden>Cancel</button>
 </div></form>
 <p role="status" tabindex="-1"></p>
 <div class="deliveryHead"><h2>Client galleries</h2><button id="refreshFree" type="button">Refresh</button></div>
 <div id="freeList"></div>`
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
  busy=true;picker.inert=true;panel.inert=true;message.textContent='Working…'
  try{message.textContent=await fn()||'';if(message.textContent)message.scrollIntoView({block:'nearest'})}catch(e){message.textContent=e.message;message.scrollIntoView({block:'center'})}
  finally{busy=false;picker.inert=false;panel.inert=false}
 }
 function edit(g){
  editing=g;form.reset();cancel.hidden=!g
  fields.remove.parentNode.hidden=!g?.locked
  panel.querySelector('#editNote').hidden=!g
  form.querySelector('h2').textContent=g?'Edit gallery':'New gallery'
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
 function galleryLink(token){
  const bytes=token.slice(0,32).match(/../g).map(pair=>parseInt(pair,16))
  const code=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
  return location.origin+'/g#'+code
 }
 function clientMessage(g,url){
  const ready=g.individual||g.archive
   ? 'Your private gallery is ready! Tap below to view and download your full-resolution photos.'
   : 'Your photos are ready! Use this private link to view them.'
  return ['Hey, it’s Kamar from Captured by Kam. '+ready,url,
   g.locked?'I’ll send the password separately.':'',
   'Thanks for trusting me to capture these moments.'].filter(Boolean).join('\n\n')
 }
 function shareControls(g,row,button){
  const url=galleryLink(g.token)
  const editor=document.createElement('details')
  const summary=document.createElement('summary')
  summary.textContent='Preview or edit message'
  const draft=document.createElement('textarea')
  draft.value=clientMessage(g,url)
  draft.rows=9;draft.setAttribute('aria-label','Message for '+g.name)
  editor.append(summary,draft)
  const feedback=document.createElement('p')
  feedback.setAttribute('role','status')
  const manual=document.createElement('textarea')
  manual.readOnly=true;manual.hidden=true;manual.rows=3;manual.setAttribute('aria-label','Gallery link')
  async function copy(linkOnly){
   manual.hidden=true
   let text=linkOnly?url:draft.value.trim()
   if(!text.includes(url))text=(text+'\n\n'+url).trim()
   try{
    await navigator.clipboard.writeText(text)
    feedback.textContent=linkOnly?'Link copied.':'Message and link copied. Ready to paste.'
   }catch{
    const field=linkOnly?manual:draft
    if(linkOnly)manual.hidden=false
    else editor.open=true
    field.value=text;field.focus();field.select();field.setSelectionRange(0,text.length)
    feedback.textContent='Text selected. Choose Copy, then paste it into your message.'
   }
  }
  button('Copy Message',()=>copy(false)).className='mainAction'
  button('Copy Link',()=>copy(true))
  button('View',()=>window.open(url,'_blank','noopener'))
  row.append(feedback,manual,editor)
 }
 async function refresh(){
  const {items}=await call('list')
  list.replaceChildren()
  if(!items.length)list.textContent='Create a gallery above to start uploading photos.'
  for(const g of items){
   const row=document.createElement('article');row.id=g.id
   const head=document.createElement('div');head.className='deliveryHead'
   const name=document.createElement('h3');name.textContent=g.name
   const badge=document.createElement('span')
   badge.textContent=g.deleting?'Deleting':g.token?'Published':'Draft'
   badge.className=g.token?'liveBadge':'privateBadge'
   head.append(name,badge)
   const info=document.createElement('p')
   info.textContent=[g.count+(g.count===1?' photo':' photos'),g.locked?'Password protected':'Private link',g.pending?'Retry incomplete uploads':''].filter(Boolean).join(' · ')
   const actions=document.createElement('div');actions.className='deliveryActions'
   const tools=document.createElement('details')
   const menu=document.createElement('summary');menu.textContent='Manage gallery'
   const options=document.createElement('div');options.className='deliveryActions';tools.append(menu,options)
   row.append(head,info,actions)
   function button(label,fn,group=actions){
    const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=fn;group.append(el);return el
   }
   function change(action,body={}){
    run(async()=>{
     await call(action,{id:g.id,...body});edit(null);await refresh()
     document.getElementById(g.id)?.scrollIntoView({block:'nearest'})
     return action==='publish'?'Published. Tap Copy Message to share.':'Gallery updated.'
    })
   }
   if(!g.deleting){
    button('Edit',()=>edit(g),options)
    if(!g.token){
     const input=document.createElement('input')
     input.type='file';input.multiple=true;input.accept='image/jpeg';input.setAttribute('aria-label','JPEGs for '+g.name);actions.append(input)
     const uploadButton=button('Upload JPEGs',()=>run(async()=>{
      try{await upload(g,[...input.files])}finally{await refresh()}
      return 'Upload complete. Publish when ready.'
     }))
     uploadButton.disabled=true
     const publish=button('Publish',()=>change('publish'))
     publish.className='mainAction'
     input.onchange=()=>{
      uploadButton.disabled=!input.files.length
      publish.disabled=!!input.files.length||!g.count||g.pending
     }
     input.onchange()
    }else{
     shareControls(g,row,button)
     button('Deactivate',()=>{if(confirm('Revoke this link and stop downloads?'))change('deactivate')},options)
    }
   }
   button('Delete permanently',()=>{if(prompt('Permanently delete all files? Type the gallery name to confirm: '+g.name)===g.name)change('delete',{confirm:g.name})},options).className='danger'
   row.append(tools);list.append(row)
  }
 }
 panel.querySelector('#refreshFree').onclick=()=>run(refresh)
 function choose(kind){
  for(const option of picker.querySelectorAll('button'))option.setAttribute('aria-pressed',String(option.dataset.kind===kind))
  panel.hidden=kind!=='free';document.querySelector('#paidPanel').hidden=!panel.hidden
  if(!panel.hidden)run(refresh)
 }
 for(const option of picker.querySelectorAll('button'))option.onclick=()=>{
  if(option.getAttribute('aria-pressed')!=='true')choose(option.dataset.kind)
 }
 function clear(){list.replaceChildren();edit(null);choose('paid');message.textContent=''}
 const dash=document.querySelector('#adminDashboard')
 new MutationObserver(()=>{if(dash.hidden)clear()}).observe(dash,{attributes:true,attributeFilter:['hidden']})
 clear()
})()
