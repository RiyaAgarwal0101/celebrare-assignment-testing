import crypto from 'node:crypto';
import { authenticate } from 'mailauth';
// Bank-specific parsing is deliberately strict and must be adapted using real sample emails.
export function parseBankEmail(text){
 const get=(re)=>{const m=text.match(re);return m?.[1]?.trim()||null};
 const paymentRef=get(/ClRe\s+([a-f0-9]{24})/i);
 const transactionId=get(/(?:transaction\s*id|txn\s*id|reference\s*no|ref(?:erence)?\s*id)\s*[:#-]\s*([A-Z0-9-]{6,})/i);
 const utr=get(/(?:UTR|RRN)\s*[:#-]\s*([A-Z0-9]{8,})/i);
 const amountRaw=get(/(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i);
 const paidToUpi=get(/(?:to\s*UPI|beneficiary\s*UPI|VPA)\s*[:#-]\s*([\w.-]+@[\w.-]+)/i);
 const paidAtRaw=get(/(?:date|time|paid\s*on)\s*[:#-]\s*([\dT:/ .+-]{8,})/i);
 const amountPaise=amountRaw?Math.round(Number(amountRaw.replaceAll(',',''))*100):null;
 const paidAt=paidAtRaw?new Date(paidAtRaw):null;
 return {paymentRef,transactionId,utr,amountPaise,paidToUpi,paidAt:paidAt&&!Number.isNaN(+paidAt)?paidAt:null};
}
export async function verifyRawEmail(rawBuffer){
 // mailauth performs DKIM/SPF/DMARC authentication against DNS. A positive DKIM result
 // must align with the configured bank sender domain; never trust an arbitrary header alone.
 const result=await authenticate(rawBuffer,{ip:'127.0.0.1',helo:'clre-email-worker',sender:'',mta:'clre.local'});
 const dkim=Array.isArray(result.dkim?.results)?result.dkim.results:[];
 const spf=result.spf?.status?.result||result.spf?.result||'none';
 const dmarc=result.dmarc?.status?.result||result.dmarc?.result||'none';
 const pass=dkim.some(x=>x.status?.result==='pass'||x.status==='pass');
 const domains=dkim.filter(x=>x.status?.result==='pass'||x.status==='pass').map(x=>x.signingDomain||x.domain).filter(Boolean);
 return {authenticated:pass,dkimDomains:domains,spf,dmarc,raw:result};
}
export function safeEqual(a,b){if(!a||!b)return false;const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&crypto.timingSafeEqual(aa,bb)}
