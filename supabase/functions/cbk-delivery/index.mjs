import {randomBytes,randomUUID,createHmac,timingSafeEqual} from 'node:crypto'
import {Buffer} from 'node:buffer'
const keyValue=()=>Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
async function derive(password,salt){
 const bytes=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits'])
 return Buffer.from(await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes.encode(salt),iterations:600000,hash:'SHA-256'},key,256))
}
const root='https://waiopvueoobwrnlctmua.supabase.co'
const bucket='cbk-delivery'
const table='/rest/v1/cbk_deliveries'
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x)
function check(ok,status=400,message='Gallery unavailable. Check your link.'){
 if(!ok)throw Object.assign(Error(message),{status})
}
function path(g,p,preview=false){
 check(uuid(g.id)&&uuid(p.id))
 return bucket+'/'+g.id+'/'+p.id+(preview?'-preview':'')+'.jpg'
}
async function backend(route,method='GET',data,extra={}){
 const key=keyValue()
 check(key,503,'Delivery is not configured.')
 const headers={apikey:key,'Content-Type':'application/json',...extra}
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
 const r=await fetch(root+route,{method,headers,body:JSON.stringify(data),redirect:'error',cache:'no-store'})
 check(r.ok,502,'Storage unavailable. Retry or refresh the gallery.')
 return r
}
async function rows(query,method,body){
 const r=await backend(table+'?'+query,method,body,{Prefer:'return=representation'})
 return r.json()
}
async function update(g,fields){
 const [result]=await rows('id=eq.'+g.id+'&revision=eq.'+g.revision,'PATCH',{...fields,revision:g.revision+1})
 check(result,409,'Gallery changed. Refresh and retry.')
 return result
}
async function settings(b){
 const name=String(b.name||'').trim()
 check(name&&name.length<=120,400,'Enter a gallery name.')
 const fields={name,individual:b.individual===true,archive:b.archive===true,listed:false}
 if(b.removePassword)fields.password_hash=null
 if(b.password){
  const generated=typeof b.password==='string'&&/^(?=.*[A-Z])(?=.*[a-z])[A-Za-z]{4}[0-9]{4}$/.test(b.password)
  check(generated||(typeof b.password==='string'&&b.password.length>=10&&b.password.length<=128),400,'Use four mixed-case letters and four digits, or a custom password of 10–128 characters.')
  const salt=randomBytes(16).toString('hex')
  fields.password_hash=salt+':'+(await derive(b.password,salt)).toString('hex')
 }
 return fields
}
async function manage(req,b){
 const session=req.headers['x-cbk-admin-token']
 check(session,401,'Unlock Studio Admin again.')
 const auth=await fetch(root+'/functions/v1/cbk-auth',{method:'POST',headers:{'Content-Type':'application/json','x-cbk-admin-token':session,Origin:req.headers.origin},body:JSON.stringify({action:'securityStatus'})})
 check(auth.ok&&!(await auth.json()).error,401,'Unlock Studio Admin again.')
 if(b.action==='list'){
  const items=await rows('select=*&order=created_at.desc')
  return {items:items.map(({password_hash,photos,...g})=>({...g,locked:!!password_hash,count:photos.filter(p=>p.ready).length,pending:photos.some(p=>!p.ready)}))}
 }
 if(b.action==='create'){
  const [g]=await rows('select=id','POST',await settings(b))
  return {id:g.id}
 }
 check(uuid(b.id))
 let [g]=await rows('id=eq.'+b.id)
 check(g&&(!g.deleting||b.action==='delete'),409,'Refresh your gallery list.')
 if(b.action==='delete'){
  check(b.confirm===g.name)
  g=await update(g,{deleting:true,token:null})
  const prefixes=g.photos.flatMap(p=>[path(g,p),path(g,p,true)]).map(s=>s.slice(bucket.length+1))
  while(prefixes.length)await backend('/storage/v1/object/'+bucket,'DELETE',{prefixes:prefixes.splice(0,100)})
  await rows('id=eq.'+g.id+'&deleting=is.true','DELETE')
  return {}
 }
 if(b.action==='edit'){
  const fields=await settings(b)
  if((g.listed&&!fields.listed)||Object.hasOwn(fields,'password_hash'))fields.token=null
  await update(g,fields)
 }else if(b.action==='publish'){
  check(!g.token&&g.photos.length&&g.photos.every(p=>p.ready),409,'Finish all uploads first.')
  await update(g,{token:randomBytes(32).toString('hex')})
 }else if(b.action==='deactivate'){
  await update(g,{token:null})
 }else{
  check(!g.token,409,'Deactivate before adding photos.')
  if(b.action==='prepare'){
   check(typeof b.filename==='string'&&/\.jpe?g$/i.test(b.filename)&&Number.isSafeInteger(b.size)&&b.size>0,400,'Choose a JPEG.')
   check(g.photos.reduce((n,p)=>n+p.size,b.size)<4000000000&&g.photos.length<2000,400,'Split this delivery into smaller galleries.')
   const name=b.filename.replace(/\.jpe?g$/i,'').replace(/[^a-z0-9_-]/gi,'_').slice(0,100)+'.jpg'
   const p=g.photos.find(p=>!p.ready&&p.name===name&&p.size===b.size)||{id:randomUUID(),size:b.size,name}
   if(!g.photos.includes(p))await update(g,{photos:[...g.photos,p]})
   async function sign(preview){
    const key=path(g,p,preview)
    const r=await backend('/storage/v1/object/upload/sign/'+key,'POST',{})
    const {url}=await r.json()
    const token=new URL(url,root).searchParams.get('token')
    check(token,502)
    return {token,path:key.slice(bucket.length+1)}
   }
   return {photo:p.id,original:await sign(false),preview:await sign(true)}
  }
  check(b.action==='finish')
  const p=g.photos.find(p=>p.id===b.photo&&!p.ready)
  check(p)
  for(const preview of [false,true]){
   const r=await backend('/storage/v1/object/authenticated/'+path(g,p,preview),'GET',undefined,{Range:'bytes=0-2'})
   const size=Number(r.headers.get('content-range')?.split('/')[1]||r.headers.get('content-length'))
   const bytes=Buffer.from(await r.arrayBuffer())
   check(bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&(preview||size===p.size),400,'JPEG verification failed.')
  }
  p.ready=true
  await update(g,{photos:g.photos})
 }
 return {}
}
export async function handle(request){
 const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private, no-store'}})
 try{
  check(request.method==='POST',405)
  const {q={},b={},method}=await request.json()
  const req={method,headers:Object.fromEntries(request.headers)}
  check(['POST','GET'].includes(method))
  if(method==='POST'&&b.admin===true)return json(await manage(req,b))
  const opening=req.method==='POST'&&b.action==='open'
  let filter
  if(opening){
   check(typeof b.token==='string',404)
   if(/^[a-f0-9]{64}$/.test(b.token)){
    filter='token=eq.'+b.token
   }else{
    // New links carry exactly 128 random bits, with no user-supplied wildcards.
    check(/^[A-Za-z0-9_-]{22}$/.test(b.token),404)
    const bytes=Buffer.from(b.token,'base64url')
    check(bytes.length===16&&bytes.toString('base64url')===b.token,404)
    filter='token=like.'+bytes.toString('hex')+'*'
   }
  }else{
   check(uuid(q.id),404)
   filter='id=eq.'+q.id
  }
  const matches=await rows(filter+'&deleting=is.false&limit=2')
  check(matches.length===1,404)
  const [g]=matches
  check(g?.token&&g.photos.length&&g.photos.every(p=>p.ready),404)

  const grant=createHmac('sha256',keyValue()).update(g.token+':'+(g.password_hash||'')).digest('hex')
  const authorized=request.headers.get('x-gallery-access')===grant
  if(opening){
   if(g.password_hash&&!authorized){
    check(typeof b.password==='string'&&b.password.length>0&&b.password.length<=128,401,'Enter your gallery password.')
    check(!g.next_attempt||Date.parse(g.next_attempt)<=Date.now(),429,'Wait a few seconds before retrying.')
    // Reserve a per-gallery attempt atomically, including across server instances.
    await update(g,{next_attempt:new Date(Date.now()+2000).toISOString()})
    const [salt,hash]=g.password_hash.split(':')
    check(timingSafeEqual(await derive(b.password,salt),Buffer.from(hash,'hex')),401,'Incorrect password.')
   }
   return json({grant,id:g.id,name:g.name,individual:g.individual,archive:g.archive,photos:g.photos.map(({id,name})=>({id,name}))})
  }
  check(authorized,403,'Reopen your private gallery link.')
  let files
  if(q.mode==='zip'){
   check(g.archive,403)
   files=g.photos
   if(method==='POST'){
    check(g.individual&&typeof b.selection==='string',403)
    const ids=new Set(b.selection.split(','))
    files=files.filter(p=>ids.has(p.id))
    check(files.length&&files.length===ids.size)
   }
  }else{
   const p=g.photos.find(p=>p.id===q.photo)
   check(p&&method==='GET'&&(q.mode==='preview'||(q.mode==='file'&&g.individual)),403)
   files=[p]
  }
  // Sign only paths derived from the private delivery manifest.
  const items=[]
  for(let i=0;i<files.length;i+=100){
   const group=files.slice(i,i+100)
   const paths=group.map(p=>path(g,p,q.mode==='preview').slice(bucket.length+1))
   const result=await backend('/storage/v1/object/sign/'+bucket,'POST',{expiresIn:300,paths})
   const signed=await result.json()
   for(const [j,p] of group.entries()){
    const item=signed.find(entry=>entry.path===paths[j])
    check(item?.signedURL,502,'Photo unavailable.')
    items.push({name:p.name,size:p.size,url:item.signedURL})
   }
  }
  return json({items})
 }catch(e){return json({error:e.status?e.message:'Delivery unavailable. Please retry.'},e.status||500)}
}
