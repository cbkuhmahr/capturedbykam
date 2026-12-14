const CHECKOUT_FUNCTION = "https://waiopvueoobwrnlctmua.supabase.co/functions/v1/cbk-checkout";

async function resolveSquareLocation(accessToken, host) {
  if (process.env.SQUARE_LOCATION_ID) return process.env.SQUARE_LOCATION_ID;

  const response = await fetch(host + "/v2/locations", {
    headers: {
      "Authorization": "Bearer " + accessToken,
      "Square-Version": "2026-09-16",
      "Content-Type": "application/json"
    }
  });

  if (!response.ok) return "";
  const body = await response.json().catch(() => ({}));
  const active = (body.locations || []).find((location) => location.status === "ACTIVE");
  return active?.id || "";
}

async function checkoutAction(action, payload = {}, headers = {}) {
  const response = await fetch(CHECKOUT_FUNCTION, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers
    },
    body: JSON.stringify({ action, ...payload })
  });

  const data = await response.json().catch(() => ({}));
  return { response, data };
}

function publicSquareMessage(body) {
  const code = body?.errors?.[0]?.code || "";
  if (["CARD_DECLINED", "GENERIC_DECLINE", "INSUFFICIENT_FUNDS", "TRANSACTION_LIMIT"].includes(code)) {
    return "Payment was declined. No charge was completed.";
  }
  if (code === "INVALID_EXPIRATION" || code === "VERIFY_CVV_FAILURE" || code === "VERIFY_AVS_FAILURE") {
    return "Payment could not be verified. Try another payment method.";
  }
  return "Payment could not be completed. Please try again.";
}


const CAMPAIGN_FUNCTION = "https://waiopvueoobwrnlctmua.supabase.co/functions/v1/cbk-campaigns";
async function campaignRelay(action,payload,secret){
 const response=await fetch(CAMPAIGN_FUNCTION,{method:"POST",headers:{"Content-Type":"application/json","x-cbk-campaign-relay":secret},body:JSON.stringify({...payload,action})});
 return {response,data:await response.json().catch(()=>({}))};
}
async function campaignPayment(body,res,config){
 const {accessToken,resendKey,host,environment}=config,secret=process.env.CBK_CAMPAIGN_RELAY_SECRET||"";
 if(secret.length<32||process.env.CBK_CAMPAIGN_PAYMENTS_ENABLED!=="true"||environment!=="production")return res.status(503).json({error:"Campaign checkout is not open."});
 const sourceId=String(body.source_id||"");
 if(!sourceId||sourceId.length>4000||!resendKey)return res.status(400).json({error:"Secure payment is unavailable."});
 let held;
 try{
 const locationId=await resolveSquareLocation(accessToken,host);
 if(!locationId)return res.status(503).json({error:"Payment location unavailable."});
 const {slug,name,email,phone,participant,date,terms_version,request_id,minor,adult,guardian,terms,notes}=body;
 held=await campaignRelay("reserve",{slug,name,email,phone,participant,date,terms_version,request_id,minor,adult,guardian,terms,notes},secret);
 if(!held.response.ok)return res.status(held.response.status).json({error:held.data.error||"Registration could not be started."});
 const id=held.data.id,amount=held.data.amount_cents;
 if(!id||!Number.isInteger(amount)||amount<100)return res.status(503).json({error:"Reservation unavailable."});
 if(held.data.existing){
  if(["paid","scheduled","completed","delivered"].includes(held.data.state))return res.status(200).json({paid:true,reference:id,amount_cents:amount,receipt_sent:!!held.data.receipt_sent_at});
  return res.status(409).json({error:"This payment attempt is already recorded. Do not pay again; contact CBK with reference "+id+".",pending:true,reference:id});
 }
 const squareResponse=await fetch(host+"/v2/payments",{method:"POST",headers:{"Authorization":"Bearer "+accessToken,"Square-Version":"2026-09-16","Content-Type":"application/json"},body:JSON.stringify({source_id:sourceId,idempotency_key:id,amount_money:{amount,currency:"USD"},autocomplete:true,location_id:locationId,reference_id:id,note:"CBK campaign reservation "+id})});
 const squareBody=await squareResponse.json().catch(()=>({})),payment=squareBody.payment;
 if(!squareResponse.ok||!payment?.id){
  const decline=["CARD_DECLINED","GENERIC_DECLINE","INSUFFICIENT_FUNDS","TRANSACTION_LIMIT","INVALID_EXPIRATION","VERIFY_CVV_FAILURE","VERIFY_AVS_FAILURE","INVALID_CARD_DATA"].includes(squareBody?.errors?.[0]?.code||"")&&squareResponse.status<500;
  await campaignRelay("paymentResult",{id,outcome:decline?"declined":"uncertain"},secret).catch(()=>{});
  return res.status(decline?402:409).json({error:decline?"Payment declined. No charge completed.":"Payment status needs verification. Do not pay again; contact CBK with reference "+id+".",pending:!decline,reference:id});
 }
 if(payment.status!=="COMPLETED"||payment.amount_money?.amount!==amount||payment.amount_money?.currency!=="USD"||payment.reference_id!==id||payment.location_id!==locationId){
  await campaignRelay("paymentResult",{id,outcome:"uncertain"},secret).catch(()=>{});
  return res.status(409).json({error:"Payment needs verification. Do not pay again.",pending:true,reference:id});
 }
 const completion=await campaignRelay("paymentResult",{id,outcome:"paid",amount_cents:amount,currency:"USD",reference:id,payment_id:payment.id},secret);
 if(!completion.response.ok||!completion.data.paid)return res.status(409).json({error:"Payment was received by the processor; reservation needs reconciliation. Do not pay again.",pending:true,reference:id});
 let receiptSent=!!completion.data.receipt_sent;
 if(!receiptSent){
 try{
 const msg="Your CBK reservation is confirmed.\nReference: "+id+"\nPaid: $"+(amount/100).toFixed(2)+" USD. Balance: $0.00.\nCBK will contact you to confirm the session date and location.\n\nAccepted agreement ("+completion.data.terms_version+"):\n"+completion.data.terms_text+"\n\nQuestions: kam@capturedbykam.com";
 const mail=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json","Idempotency-Key":"cbk-campaign-"+id},body:JSON.stringify({from:"Captured by Kam <hello@capturedbykam.com>",to:[completion.data.email],subject:"CBK campaign booking confirmed",text:msg})});
 if(mail.ok){receiptSent=true;await campaignRelay("receiptSent",{id},secret).catch(()=>{});}
 }catch{}
 }
 return res.status(200).json({paid:true,reference:id,amount_cents:amount,receipt_sent:receiptSent});
 }catch{
 if(held?.data?.id){await campaignRelay("paymentResult",{id:held.data.id,outcome:"uncertain"},secret).catch(()=>{});return res.status(409).json({pending:true,reference:held.data.id,error:"Payment status needs review. Do not pay again."});}
 return res.status(503).json({error:"Checkout temporarily unavailable. No payment was initiated by this request."});
 }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  res.setHeader("Cache-Control", "no-store");

  const applicationId = process.env.SQUARE_APPLICATION_ID || "";
  const accessToken = process.env.SQUARE_ACCESS_TOKEN || "";
  const resendKey = process.env.RESEND_API_KEY || "";
  const explicitEnvironment = (process.env.SQUARE_ENVIRONMENT || "").toLowerCase();
  const environment = explicitEnvironment === "sandbox" || applicationId.startsWith("sandbox-")
    ? "sandbox"
    : "production";
  const host = environment === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";

  if (!applicationId || !accessToken) {
    return res.status(503).json({ error: "Express checkout is not configured yet." });
  }

  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }

  if (body.action === "campaignPay") return campaignPayment(body,res,{accessToken,resendKey,host,environment});
  const sourceId = String(body.source_id || "");
  const orderId = String(body.order_id || "");
  const checkoutToken = String(body.checkout_token || "");

  if (!sourceId || !orderId || checkoutToken.length < 40) {
    return res.status(400).json({ error: "Checkout session is incomplete." });
  }

  try {
    const locationId = await resolveSquareLocation(accessToken, host);
    if (!locationId) return res.status(503).json({ error: "Square location is not configured." });

    const contextResult = await checkoutAction("paymentContext", {
      order_id: orderId,
      checkout_token: checkoutToken
    });

    if (!contextResult.response.ok) {
      return res.status(contextResult.response.status).json({
        error: contextResult.data?.error || "Checkout session could not be verified."
      });
    }

    const context = contextResult.data;
    let squarePaymentId = context.square_payment_id || null;

    if (context.payment_status !== "confirmed") {
      const amountCents = Math.round(Number(context.amount) * 100);
      const squareResponse = await fetch(host + "/v2/payments", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + accessToken,
          "Square-Version": "2026-09-16",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          source_id: sourceId,
          idempotency_key: String(context.order_code).slice(0, 45),
          amount_money: {
            amount: amountCents,
            currency: "USD"
          },
          autocomplete: true,
          location_id: locationId,
          reference_id: String(context.order_code).slice(0, 40),
          note: "Capturedby_Kam digital photo order " + context.order_code
        })
      });

      const squareBody = await squareResponse.json().catch(() => ({}));
      if (!squareResponse.ok || !squareBody.payment?.id) {
        if (squareResponse.status < 500) {
          await checkoutAction("cancelOrder", {
            order_id: orderId,
            checkout_token: checkoutToken,
            reason: squareBody?.errors?.[0]?.code || "Payment was not completed."
          }).catch(() => {});
        }
        return res.status(402).json({
          error: publicSquareMessage(squareBody),
          code: squareBody?.errors?.[0]?.code || null
        });
      }

      squarePaymentId = squareBody.payment.id;
    }

    const completion = await checkoutAction("completePayment", {
      order_id: orderId,
      checkout_token: checkoutToken,
      square_payment_id: squarePaymentId
    }, {
      "x-cbk-square-key": accessToken,
      "x-cbk-resend-key": resendKey,
      "x-cbk-square-location": locationId,
      "x-cbk-square-environment": environment
    });

    if (!completion.response.ok) {
      return res.status(200).json({
        ok: true,
        paid: true,
        order_code: context.order_code,
        amount: Number(context.amount),
        delivery_pending: true,
        error: completion.data?.error || "Payment is confirmed. Delivery needs attention."
      });
    }

    return res.status(200).json(completion.data);
  } catch {
    return res.status(502).json({
      error: "Payment service is temporarily unavailable. Please try again."
    });
  }
};
