const test=require('node:test')
const assert=require('node:assert/strict')
const {Writable}=require('node:stream')
const {randomUUID}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {execFileSync}=require('node:child_process')
const delivery=(req,res)=>require('../api/admin-api')({...req,query:{...req.query,delivery:'1'}},res)
const payment=require('../api/cbk-pay')
const origin='https://www.capturedbykam.com'
global.Deno={env:{get:()=> 'mock'}}
async function request(handler,query={},body,cookie=''){
 const parts=[],headers={}
 const res=Object.assign(new Writable({write(chunk,_,cb){parts.push(chunk);cb()}}),{
  code:200,setHeader(k,v){headers[k]=v},status(code){this.code=code;return this},json(data){this.data=data}
 })
 await handler({query,headers:{cookie,origin},method:body?'POST':'GET',body},res)
 return {code:res.code,data:res.data,bytes:Buffer.concat(parts),cookie:headers['Set-Cookie']?.split(';')[0]}
}
test('private delivery lifecycle against isolated storage',async()=>{
 const {handle}=await import('../supabase/functions/cbk-delivery/index.mjs')
 const objects=new Map()
 let record
 global.fetch=async(url,opts)=>{
  const {pathname,searchParams:q}=new URL(url)
  const data=opts.body&&JSON.parse(opts.body)
  if(pathname.endsWith('/cbk-delivery')&&pathname.includes('/functions/'))return handle(new Request(url,opts))
  if(pathname.endsWith('/cbk-auth'))return Response.json({passkey_enabled:true},{status:opts.headers['x-cbk-admin-token']==='ok'?200:401})
  if(pathname==='/rest/v1/cbk_deliveries'){
   if(opts.method==='POST')record={...data,id:randomUUID(),revision:0,photos:[],token:null}
   if(!record||['token','id','revision','listed'].some(k=>q.get(k)?.startsWith('eq.')&&q.get(k)!=='eq.'+record[k]))return Response.json([])
   if(q.get('token')?.startsWith('like.')&&!record.token?.startsWith(q.get('token').slice(5,-1)))return Response.json([])
   if(opts.method==='PATCH')Object.assign(record,data)
   const r=Response.json([record])
   if(opts.method==='DELETE')record=null
   return r
  }
  assert.ok(pathname.includes('/cbk-delivery'))
  if(pathname==='/storage/v1/object/sign/cbk-delivery')return Response.json(data.paths.map(path=>({path,signedURL:'/object/sign/cbk-delivery/'+path+'?token=test'})))
  if(pathname.includes('/upload/sign/'))return Response.json({url:'/signed?token=test'})
  if(opts.method==='DELETE'){
   data.prefixes.forEach(k=>objects.delete(k));return Response.json([])
  }
  const bytes=objects.get(pathname.split('/cbk-delivery/')[1])
  return new Response(bytes,{headers:{'content-length':bytes.length}})
 }
 const admin=async(action,fields={})=>{
  const r=await request(delivery,{}, {admin:true,action,id:record?.id,...fields},'cbk_admin_session=ok')
  assert.equal(r.code,200,JSON.stringify(r.data));return r.data
 }
 assert.equal((await request(delivery,{},{admin:true,action:'list'})).code,401)
 for(const invalid of ['abcd1234','ABCD1234','Abc12345','Abcd123','Abcd12345']){
  assert.equal((await request(delivery,{},{admin:true,action:'create',name:'Family',password:invalid},'cbk_admin_session=ok')).code,400)
 }
 const password='aBcD0012'
 const {id}=await admin('create',{name:'Family',password,archive:true,individual:true})
 const before=record.password_hash
 assert.ok(before&&!before.includes(password))
 await admin('edit',{name:'Family',password:'',archive:true,individual:true})
 assert.equal(record.password_hash,before)
 const original=readFileSync('assets/img/cbk-hero-bridge.jpg')
 for(let i=0;i<2;i++){
  const file=await admin('prepare',{filename:'frame.jpg',size:original.length})
  objects.set(file.original.path,original);objects.set(file.preview.path,original.subarray(0,400))
  await admin('finish',{photo:file.photo})
 }
 await admin('publish')
 assert.equal((await request(delivery,{list:'1'})).code,404)
 const token=record.token
 const open=(password,link=token)=>request(delivery,{},{action:'open',token:link,password})
 const short=Buffer.from(token.slice(0,32),'hex').toString('base64url')
 assert.equal((await open(undefined,short)).code,401)
 assert.equal((await open(undefined,short.slice(0,20)+'**')).code,404)
 assert.equal((await open(undefined,short.slice(1))).code,404)
 assert.equal((await open(undefined,(short[0]==='a'?'b':'a')+short.slice(1))).code,404)
 assert.equal((await open('wrong',short)).code,401)
 assert.equal((await open(password,'a'.repeat(64))).code,404)
 assert.equal((await open(password)).code,429)
 record.next_attempt=null
 const {cookie,data}=await open(password,short)
 record.next_attempt=null
 assert.equal((await open(password)).code,200)
 assert.ok(cookie&&data.photos.length===2&&!data.password_hash)
 assert.equal(data.grant,undefined);assert.equal(data.token,undefined);assert.equal(record.listed,false)
 const photo=data.photos[0].id
 const get=(mode,fields={},body)=>request(delivery,{id,mode,photo,...fields},body,cookie)
 assert.equal((await request(delivery,{id,photo,mode:'file'})).code,403)
 assert.equal((await get('file',{photo:randomUUID()})).code,403)
 assert.equal((await get('file',{id:randomUUID()})).code,404)
 assert.equal((await get('zip',{},{selection:randomUUID()})).code,400)
 assert.deepEqual((await get('file')).bytes,original)
 assert.equal((await get('preview')).bytes.length,400)
 for(const count of [1,2]){
  const archive=await get('zip',{},count===1?{selection:photo}:undefined)
  execFileSync('python3',['-c',`import sys,zipfile,io
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
assert len(z.namelist())==${count}
assert all(z.read(n)==open('assets/img/cbk-hero-bridge.jpg','rb').read() for n in z.namelist())`],{input:archive.bytes})
 }
 await admin('edit',{name:'Family',individual:false,archive:false})
 assert.equal((await get('file')).code,403)
 assert.equal((await get('zip')).code,403)
 assert.equal((await get('zip',{},{selection:photo})).code,403)
 await admin('deactivate')
 assert.equal((await open(undefined,short)).code,404)
 assert.equal((await get('preview')).code,404)
 await admin('edit',{name:'Family',listed:true,removePassword:true,individual:true,archive:true})
 await admin('publish')
 assert.equal((await open(password)).code,404)
 assert.equal((await get('file')).code,403)
 assert.equal((await open(undefined,record.token)).code,200)
 assert.equal((await open(undefined,short)).code,404)
 assert.equal((await open(undefined,Buffer.from(record.token.slice(0,32),'hex').toString('base64url'))).code,200)
 await admin('delete',{confirm:'Family'})
 assert.ok(!record&&objects.size===0)
})
test('paid gallery checkout rejects invalid and declined payments, returns completed delivery',async()=>{
 Object.assign(process.env,{SQUARE_APPLICATION_ID:'sandbox-x',SQUARE_ACCESS_TOKEN:'mock',SQUARE_LOCATION_ID:'mock'})
 let complete=false
 global.fetch=async(url,opts)=>{
  const data=JSON.parse(opts.body)
  if(data.action==='paymentContext')return data.checkout_token.startsWith('x')?Response.json({error:'Invalid'},{status:403}):Response.json({order_code:'TEST',amount:25})
  if(url.endsWith('/payments')){
   assert.equal(data.amount_money.amount,2500)
   return data.source_id==='valid'?Response.json({payment:{id:'test'}}):Response.json({errors:[]},{status:402})
  }
  if(data.action==='completePayment'){complete=true;return Response.json({downloads:['test']})}
  if(data.action==='cancelOrder')return Response.json({})
  throw Error('Unexpected request')
 }
 const pay=(source_id,checkout_token='a'.repeat(64))=>request(payment,{},{source_id,order_id:'mock',checkout_token})
 assert.equal((await pay('valid','')).code,400)
 assert.equal((await pay('valid','x'.repeat(64))).code,403)
 assert.equal((await pay('declined')).code,402)
 assert.equal(complete,false)
 assert.deepEqual((await pay('valid')).data.downloads,['test'])
})
test('booking requires consent, confirms receipt and keeps email fallback',async()=>{
 const vm=require('node:vm')
 const status={},button={},values=new Map([['name','Test'],['email','test@example.org'],['shoot_type','Portraits'],['message','Test']])
 let submit,reset=false,failed=false,calls=0
 const form={addEventListener:(_,fn)=>submit=fn,querySelector:()=>button,reset:()=>reset=true}
 const window={location:{},CBK_SUPABASE:{key:'mock'}}
 const document={querySelector:s=>({'#cbk-booking-form':form,'#booking-status':status})[s]}
 vm.runInNewContext(readFileSync('assets/js/main.js','utf8'),{document,window,FormData:function(){return values},fetch:async(url,opts)=>{
  calls++;assert.ok(url.endsWith('booking_inquiries'));assert.equal(JSON.parse(opts.body).status,'new')
  return new Response(null,{status:failed?500:201})
 }})
 const send=()=>submit({preventDefault(){}})
 await send();assert.equal(calls,0)
 values.set('terms','on');await send();assert.equal(reset,true);assert.match(status.textContent,/received/)
 failed=true;await send();assert.match(window.location.href,/^mailto:kam@capturedbykam.com/);assert.equal(button.disabled,false)
})

test('password switch starts off, generates mixed-case codes and respects saved passwords',()=>{
 const src=readFileSync('assets/js/delivery-admin.js','utf8')
 const fields={protect:{checked:false},secret:{}},tools={},copy={},note={},renew={}
 const context={crypto:require('node:crypto').webcrypto,fields,tools,copy,note,form:{querySelector:()=>renew},editing:null}
 require('node:vm').runInNewContext(src.slice(src.indexOf(' function generatePassword'),src.indexOf(' async function copyPassword')),context)
 context.passwordMode(false)
 assert.ok(tools.hidden&&fields.secret.disabled)
 fields.protect.checked=true
 fields.protect.onchange()
 assert.ok(fields.secret.required&&!tools.hidden&&!copy.hidden)
 for(let i=0;i<1000;i++){
  assert.match(fields.secret.value,/^(?=.*[A-Z])(?=.*[a-z])[A-Za-z]{4}[0-9]{4}$/)
  renew.onclick()
 }
 fields.protect.checked=false
 fields.protect.onchange()
 assert.ok(fields.secret.disabled&&!fields.secret.value)
 context.editing={locked:true}
 fields.protect.checked=true
 context.passwordMode(false)
 assert.ok(!fields.secret.value&&!fields.secret.required&&copy.hidden)
})

test('Copy Message includes the matching password only for protected galleries',async()=>{
 const src=readFileSync('assets/js/delivery-admin.js','utf8')
 const saved=new Map([['one','AbcD0099'],['two','zXyA3412']])
 let copied,entered
 const context={saved,location:{origin},btoa,prompt:()=>entered,
  navigator:{clipboard:{writeText:t=>{copied=t}}},
  document:{createElement:()=>({append(){},setAttribute(){}})}}
 require('node:vm').runInNewContext(src.slice(src.indexOf(' function galleryLink'),src.indexOf(' async function refresh')),context)
 function buttons(id,locked){
  const actions={}
  context.shareControls({id,locked,individual:true,token:'ab'.repeat(32)},{append(){}},(label,fn)=>{actions[label]=fn;return {}})
  return actions
 }
 const a=buttons('one',true)
 await a['Copy Link']()
 const url=copied
 assert.equal(url,context.galleryLink('ab'.repeat(32)))
 await a['Copy Message']()
 assert.ok(copied.includes(url+'\n\nPassword: AbcD0099\n\nThanks'))
 const first=copied
 await a['Copy Message']()
 assert.equal(copied,first)
 await buttons('two',true)['Copy Message']()
 assert.ok(copied.includes('zXyA3412')&&!copied.includes('AbcD0099'))
 await buttons('one',false)['Copy Message']()
 assert.doesNotMatch(copied,/password|AbcD0099/i)
 copied=null
 const reopened=buttons('other',true)
 await reopened['Copy Message']()
 assert.equal(copied,null)
 entered='WeRt0077'
 await reopened['Copy Message']()
 assert.ok(copied.includes('Password: WeRt0077'))
})
