// Stream stored JPEGs with data descriptors. Node 22.2+, no recompression.
const {crc32}=require('node:zlib')
function record(...fields){
 const out=Buffer.alloc(fields.reduce((n,[bytes])=>n+bytes,0))
 let offset=0
 for(const [bytes,value] of fields) offset=out.writeUIntLE(value,offset,bytes)
 return out
}
async function* zip(files,open){
 const directory=[]
 let offset=0
 for(const file of files){
  const response=await open(file)
  const name=Buffer.from(file.name)
  const common=[[2,20],[2,0x808],[2,0],[2,0],[2,33]]
  const tail=[[2,name.length],[2,0]]
  const header=record([4,0x04034b50],...common,[4,0],[4,0],[4,0],...tail)
  yield header;yield name
  let crc=0,size=0
  for await(const chunk of response.body){
   size+=chunk.length
   if(size>file.size)throw Error('Invalid size')
   crc=crc32(chunk,crc)
   yield chunk
  }
  if(size!==file.size)throw Error('Incomplete file')
  const info=[[4,crc],[4,size],[4,size]]
  yield record([4,0x08074b50],...info)
  directory.push(record([4,0x02014b50],[2,20],...common,...info,...tail,[2,0],[2,0],[2,0],[4,0],[4,offset]),name)
  offset+=header.length+name.length+size+16
 }
 yield* directory
 yield record([4,0x06054b50],[2,0],[2,0],[2,files.length],[2,files.length],[4,directory.reduce((n,b)=>n+b.length,0)],[4,offset],[2,0])
}
module.exports=zip
