import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const env=(k:string)=>Deno.env.get(k)||"";
const mode=env("CBK_SENIOR_MODE");
const stripeKey=env("CBK_SENIOR_STRIPE_KEY");
const hookSecret=env("CBK_SENIOR_STRIPE_WEBHOOK_SECRET");
const live=mode==="live";
const ready=(mode==="test"||live)&&stripeKey.startsWith(live?"sk_live_":"sk_test_")&&hookSecret.startsWith("whsec_")&&(!live||(!!env("CBK_SENIOR_RESEND_KEY")&&env("CBK_SENIOR_RELEASE_APPROVED")==="2026-12-14"&&!!env("CBK_SENIOR_TURNSTILE_SECRET")&&!!env("CBK_SENIOR_TURNSTILE_SITEKEY")));
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
const table="cbk_senior_reservations",base="https://www.capturedbykam.com/senior-portraits/";
const origins=new Set(["https://www.capturedbykam.com","https://capturedbykam.com"]);
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const clean=(v:unknown,n:number)=>String(v??"").trim().slice(0,n);
async function stripe(path:string,params?:URLSearchParams,idempotency?:string){
 const headers:Record<string,string>={Authorization:"Bearer "+stripeKey};
 if(params)headers["Content-Type"]="application/x-www-form-urlencoded";
 if(idempotency)headers["Idempotency-Key"]=idempotency;
 const r=await fetch("https://api.stripe.com/v1/"+path,{method:params?"POST":"GET",headers,body:params});const data=await r.json();if(!r.ok)throw Error("Payment provider unavailable");return data;
}
async function receipt(row:any){
 const message="Payment received: $100.00 USD. Balance: $0.00. Reference: "+row.id+". Package: cap and gown, two outfit changes, two Toledo-area locations, up to 90 minutes, 15 digital images within 14 business days. Preferred date: "+row.preferred_date+" (subject to confirmation). Contact kam@capturedbykam.com for scheduling, refunds and terms. Terms version 2026-12-14: "+base;
 const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env("CBK_SENIOR_RESEND_KEY"),"Content-Type":"application/json","Idempotency-Key":"senior-receipt-"+row.id},body:JSON.stringify({from:"Captured by Kam <hello@capturedbykam.com>",to:[row.email],subject:"CBK senior portrait payment confirmation",text:message})});if(!r.ok)throw Error("Receipt pending");
 const a=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env("CBK_SENIOR_RESEND_KEY"),"Content-Type":"application/json","Idempotency-Key":"senior-owner-"+row.id},body:JSON.stringify({from:"Captured by Kam <hello@capturedbykam.com>",to:["kam@capturedbykam.com"],subject:"CBK senior reservation paid",text:"Reservation "+row.id+" is paid. Check the private reservation dashboard."})});if(!a.ok)throw Error("Owner notification pending");
}
async function reconcile(session:any,notify:boolean){
 const id=session.metadata?.cbk_senior_id;
 if(!/^[a-f0-9-]{36}$/i.test(id||"")||session.metadata?.campaign!=="senior-2027"||session.livemode!==live)return null;
 const {data:row,error}=await db.from(table).select("*").eq("id",id).eq("mode",mode).maybeSingle();
 if(error)throw Error("Database unavailable");if(!row||row.stripe_session_id!==session.id)return null;
 if(session.status==="expired"&&session.payment_status==="unpaid"&&row.status==="held"){
 const {error}=await db.from(table).update({status:"expired"}).eq("id",id).eq("status","held");if(error)throw Error("Expiry pending");return null;
 }
 if(session.status!=="complete"||session.payment_status!=="paid"||session.amount_total!==10000||session.currency!=="usd"||typeof session.payment_intent!=="string")return null;
 if(row.status==="held"){const {error}=await db.from(table).update({status:"paid",paid_at:new Date().toISOString(),payment_intent:session.payment_intent}).eq("id",id).eq("status","held");if(error)throw Error("Confirmation pending");}
 if(!["held","paid","scheduled","completed","delivered"].includes(row.status))return null;
 if(notify&&live)await receipt(row);return {paid:true,reference:id};
}
async function verify(body:string,header:string){
 const parts=header.split(","),ts=parts.find(x=>x.startsWith("t="))?.slice(2),sigs=parts.filter(x=>x.startsWith("v1=")).map(x=>x.slice(3));
 if(!ts||Math.abs(Date.now()/1000-Number(ts))>300||!Number.isFinite(Number(ts)))return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(hookSecret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const bytes=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(ts+"."+body));const hex=Array.from(new Uint8Array(bytes)).map(x=>x.toString(16).padStart(2,"0")).join("");
 return sigs.some(s=>{if(s.length!==hex.length)return false;let d=0;for(let i=0;i<s.length;i++)d|=s.charCodeAt(i)^hex.charCodeAt(i);return d===0});
}
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://www.capturedbykam.com","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
 const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
 const raw=await req.text();if(raw.length>18000)return json({error:"Request too large"},413);
 const signature=req.headers.get("stripe-signature");
 const testAuthorized=mode==="test"&&env("CBK_SENIOR_TEST_TOKEN").length>=32&&req.headers.get("x-cbk-senior-test")===env("CBK_SENIOR_TEST_TOKEN");
 if(signature){if(!ready||!await verify(raw,signature))return json({error:"Invalid webhook"},400);const event=JSON.parse(raw);if(["checkout.session.completed","checkout.session.expired","checkout.session.async_payment_succeeded"].includes(event.type)){const id=event.data?.object?.id;if(typeof id!=="string")return json({error:"Invalid event"},400);await reconcile(await stripe("checkout/sessions/"+encodeURIComponent(id)),true);}return json({received:true});}
 if(!origins.has(origin)&&!testAuthorized)return json({error:"Origin not allowed"},403);
 const b=JSON.parse(raw);
 if(b.action==="availability"){if(!ready||(!live&&!testAuthorized)||(live&&today()>"2026-12-31"))return json({open:false,remaining:0,sold_out:false});const {count,error}=await db.from(table).select("id",{count:"exact",head:true}).eq("mode",mode).neq("status","expired");if(error)throw Error();const {count:paid,error:pe}=await db.from(table).select("id",{count:"exact",head:true}).eq("mode",mode).not("paid_at","is",null);if(pe)throw Error();return json({open:true,remaining:Math.max(0,20-(count||0)),sold_out:(paid||0)>=20,sitekey:live?env("CBK_SENIOR_TURNSTILE_SITEKEY"):undefined});}
 if(!ready||(!live&&!testAuthorized))return json({error:"Checkout is not open."},503);
 if(b.action==="status"){const id=clean(b.session_id,150);if(!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id))return json({error:"Invalid session"},400);return json(await reconcile(await stripe("checkout/sessions/"+encodeURIComponent(id)),false)||{paid:false});}
 if(b.action!=="create"||(live&&today()>"2026-12-31"))return json({error:"Checkout is not open."},503);
 const name=clean(b.name,120),senior=clean(b.senior,120),email=clean(b.email,254).toLowerCase(),phone=clean(b.phone,40),date=clean(b.date,10);
 if(name.length<2||senior.length<2||!/^\S+@\S+\.\S+$/.test(email)||phone.length<7||!["yes","no"].includes(b.minor)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<today()||date>"2027-05-31"||b.adult!=="on"||b.terms!=="on"||b.terms_version!=="2026-12-14")return json({error:"Complete the required fields and accept the terms."},400);
 if(live){const token=clean(b["cf-turnstile-response"],2048);if(!token)return json({error:"Complete the security check."},400);const verification=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret:env("CBK_SENIOR_TURNSTILE_SECRET"),response:token})});const check=await verification.json();if(!verification.ok||check.success!==true||!["www.capturedbykam.com","capturedbykam.com"].includes(check.hostname)||check.action!=="senior-booking")return json({error:"Security check failed. Reload and try again."},400);}
 const id=crypto.randomUUID();const {data:hold,error}=await db.rpc("cbk_senior_hold",{p_id:id,p_mode:mode,p_name:name,p_senior:senior,p_school:clean(b.school,120),p_email:email,p_phone:phone,p_minor:b.minor==="yes",p_date:date,p_notes:clean(b.notes,500)});
 if(error)throw Error("Reservation unavailable");if(!hold)return json({error:"All reservations are currently held or sold out."},409);
 const p=new URLSearchParams({mode:"payment","payment_method_types[0]":"card","line_items[0][price_data][currency]":"usd","line_items[0][price_data][product_data][name]":"CBK Senior Portraits — Holiday Special","line_items[0][price_data][unit_amount]":"10000","line_items[0][quantity]":"1",customer_email:email,success_url:base+"?session_id={CHECKOUT_SESSION_ID}",cancel_url:base+"?payment=cancelled","metadata[cbk_senior_id]":id,"metadata[campaign]":"senior-2027",expires_at:String(Math.floor(Date.now()/1000)+31*60)});
 // Uncertain provider failures keep the hold for manual reconciliation; never oversell.
 const s=await stripe("checkout/sessions",p,"cbk-senior-"+id);
 const {error:save}=await db.from(table).update({stripe_session_id:s.id}).eq("id",id).eq("status","held");if(save)throw Error("Reservation confirmation unavailable");
 return json({url:s.url});
 }catch{return json({error:"Booking service temporarily unavailable. If payment may have been submitted, contact CBK before retrying."},503)}
});