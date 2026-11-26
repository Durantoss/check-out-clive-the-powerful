const respond=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const url=s=>{try{const u=new URL(s);return u.protocol==='https:'&&u.hostname.includes('.')?u.href:null}catch{return null}};
const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const parse=s=>{const t=s.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\x60\x60\x60$/,'');try{return JSON.parse(t)}catch{const a=t.indexOf('{'),b=t.lastIndexOf('}');if(a>=0&&b>a)try{return JSON.parse(t.slice(a,b+1))}catch{}return null}};
export default async function handler(req){
 if(req.method!=='GET')return respond({error:'method_not_allowed'},405);
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return respond({error:'origin_denied'},403);
 const p=new URL(req.url).searchParams,q=clean(p.get('q')||'warehouse receiving').slice(0,100),where=clean(p.get('where')||'Manassas Virginia').slice(0,100),distance=Math.min(30,Math.max(5,Number(p.get('distance'))||20));
 if(!q||!where)return respond({error:'invalid_query'},400);
 const key=process.env.GEMINI_API_KEY||process.env.GOOGLE_API_KEY||process.env.GOOGLE_GEMINI_API_KEY;
 if(!key)return respond({error:'gemini_not_configured',message:'Gemini key missing. Configure GEMINI_API_KEY (or GOOGLE_API_KEY) in Netlify site environment variables.'},503);
 const model=process.env.GEMINI_SEARCH_MODEL||'gemini-3.8-flash';
 const prompt='Use Google Search to find currently advertised job openings for '+JSON.stringify({keywords:q,location:where,radiusMiles:distance})+'. Focus on actual employer career pages and current job boards, not general articles. Respond with ONLY a JSON object with a jobs array of up to 10 entries. Each entry: title, company, location, description, url, salaryMin (number or null), contractTime (full_time, part_time or null). Use only job posting URLs you actually found in Google Search, not guessed links. If no trustworthy matches, return {"jobs":[]}. Do not claim a salary unless explicitly listed.';
 try{
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],tools:[{google_search:{}}],generationConfig:{temperature:0.1}}),signal:AbortSignal.timeout(26000)});
  if(!response.ok){let reason='';try{const e=await response.json();reason=clean(e.error?.message).slice(0,240)}catch{}return respond({error:'gemini_provider_error',providerStatus:response.status,retryAfter:response.headers.get('retry-after')||null,message:response.status===400?'Google Search grounding request rejected. Check Gemini model support.':response.status===403?'Gemini key lacks access to the requested model or Google Search grounding.':response.status===429?(reason||'Gemini quota or rate limit reached. Check Google AI Studio usage and billing for this model.'):reason||'Gemini provider error.'},502)}
  const data=await response.json(),c=data.candidates?.[0],text=(c?.content?.parts||[]).map(x=>x.text||'').join(''),parsed=parse(text);
  const chunks=(c?.groundingMetadata?.groundingChunks||[]).map(x=>({url:url(x.web?.uri),title:clean(x.web?.title)})).filter(x=>x.url);
  const jobs=[],seen=new Set();
  for(const x of Array.isArray(parsed?.jobs)?parsed.jobs:[]){const link=url(x.url),title=clean(x.title).slice(0,160),company=clean(x.company).slice(0,130);if(!link||!title||!company||seen.has(link))continue;seen.add(link);jobs.push({title,company,location:clean(x.location).slice(0,160),description:clean(x.description).slice(0,3000),url:link,salaryMin:Number.isFinite(x.salaryMin)?x.salaryMin:null,contractTime:['full_time','part_time'].includes(x.contractTime)?x.contractTime:null,source:'Gemini Google Search',verification:'AI-extracted; verify original posting'});}
  // Grounding links often use Google redirect URLs, so exact hostname matching drops legitimate results.
  // Preserve search-provided links, but explicitly label them as unverified until opened.
  return respond({jobs:jobs.slice(0,12),provider:'Gemini with Google Search',fetchedAt:new Date().toISOString(),sourceCount:chunks.length,grounded:chunks.length>0,note:chunks.length?'Google Search grounding was returned. Listing URLs are AI-extracted and must be verified.':'No grounding citations were returned; do not treat these results as verified.',warning:chunks.length===0?'No Google Search grounding evidence returned.':null});
 }catch(e){return respond({error:'provider_unavailable',message:e?.name==='TimeoutError'?'Gemini request timed out.':'Gemini search could not complete.'},502)}
}
export const config={rateLimit:{windowLimit:8,windowSize:60,aggregateBy:['ip']}};
