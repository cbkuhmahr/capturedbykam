const {Readable}=require('node:stream')
const {pipeline}=require('node:stream/promises')
const zip=require('./delivery-zip')
const root='https://waiopvueoobwrnlctmua.supabase.co'
const origins=['https://www.capturedbykam.com','https://capturedbykam.com','https://capturedbykam.vercel.app']
async function open(file){
 const url=new URL('/storage/v1'+file.url,root)
 if(url.origin!==root||!url.pathname.startsWith('/storage/v1/object/sign/cbk-delivery/'))throw Error('Invalid object')
 const r=await fetch(url.href,{redirect:'error',cache:'no-store'})
 if(!r.ok)throw Error('Download failed')
 return r
}
module.exports=async function delivery(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 res.setHeader('X-Robots-Tag','noindex, nofollow')
 try{
  const {method,query:q={}}=req
  if(!['GET','POST'].includes(method))return res.status(405).json({error:'Invalid method'})
  if(method==='POST'&&!origins.includes(req.headers.origin))return res.status(403).json({error:'Invalid origin'})
  let b=method==='POST'?req.body||{}:{}
  if(typeof b==='string')b=req.headers['content-type']?.includes('urlencoded')?Object.fromEntries(new URLSearchParams(b)):JSON.parse(b)
  const cookies=(req.headers.cookie||'').split(/;\s*/)
  const value=name=>cookies.find(part=>part.startsWith(name+'='))?.slice(name.length+1)||''
  const headers={'Content-Type':'application/json',Origin:origins[0]}
  if(b.admin===true)headers['x-cbk-admin-token']=value('cbk_admin_session')
  else if(q.id)headers['x-gallery-access']=value('__Secure-cbk_'+q.id)
  const response=await fetch(root+'/functions/v1/cbk-delivery',{method:'POST',headers,body:JSON.stringify({method,q,b}),redirect:'error'})
  const data=await response.json()
  if(!response.ok)return res.status(response.status).json({error:data.error||'Delivery unavailable.'})
  if(b.admin===true)return res.json(data)
  if(b.action==='open'){
   const {grant,...info}=data
   if(!grant||!info.id)throw Error('Missing gallery')
   res.setHeader('Set-Cookie','__Secure-cbk_'+info.id+'='+grant+'; Secure; HttpOnly; SameSite=Strict; Path=/api/admin-api; Max-Age=14400')
   return res.json(info)
  }
  if(q.mode==='zip'){
   const files=data.items.map((f,i)=>({...f,name:String(i+1).padStart(3,'0')+'-'+f.name}))
   res.setHeader('Content-Disposition','attachment; filename="Captured-by-Kam.zip"')
   res.setHeader('Content-Type','application/zip')
   return await pipeline(Readable.from(zip(files,open)),res)
  }
  const file=data.items[0]
  const r=await open(file)
  res.setHeader('Content-Type','image/jpeg')
  if(q.mode==='file')res.setHeader('Content-Disposition','attachment; filename="'+file.name+'"')
  await pipeline(Readable.fromWeb(r.body),res)
 }catch{
  if(res.headersSent)return res.destroy()
  res.status(502).json({error:'Delivery unavailable. Try again.'})
 }
}
