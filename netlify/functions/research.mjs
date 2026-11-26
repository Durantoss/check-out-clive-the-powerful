import {getStore} from '@netlify/blobs';

const boardNames=['axs','seatgeek'];
const cities=['Manassas','Chantilly','Sterling','Alexandria','Fairfax','Arlington','Ashburn'];
const local=/Virginia|Manassas|Chantilly|Sterling|Alexandria|Fairfax|Arlington|Ashburn|Washington,? DC|Bristow|Gainesville/i;
const relevant=/operations|production|logistics|warehouse|inventory|event|receiving|courier|shipping|venue|equipment|dispatch|material handler/i;
async function json(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Provider unavailable');
  return response.json();
}
export async function gatherJobs(){
  const sources=boardNames.map(name=>({name,read:async()=>{
    const data=await json('https://boards-api.greenhouse.io/v1/boards/'+name+'/jobs');
    return data.jobs.map(j=>({title:j.title,location:j.location?.name||'',url:j.absolute_url,employer:name}));
  }}));
  for(const city of cities)sources.push({name:'AECOM · '+city,read:async()=>{
    const data=await json('https://api.smartrecruiters.com/v1/companies/AECOM/postings?country=us&limit=100&city='+city);
    return data.content.map(j=>({title:j.name,location:[j.location.city,j.location.region].join(', '),employer:'AECOM',url:'https://jobs.smartrecruiters.com/AECOM/'+encodeURIComponent(j.id),employment:j.typeOfEmployment?.label||''}));
  }});
  const results=await Promise.allSettled(sources.map(s=>s.read()));
  if(results.every(r=>r.status==='rejected'))throw Error('Job sources could not be reached');
  const jobs=new Map(),failed=[];
  results.forEach((r,i)=>{if(r.status==='rejected'){failed.push(sources[i].name);return}
    for(const j of r.value)if(local.test(j.location)&&relevant.test(j.title)&&j.url?.startsWith('https://'))jobs.set(j.url,j);
  });
  return {checked:new Date().toISOString(),jobs:[...jobs.values()],failed};
}
export async function cacheJobs(){
  const result=await gatherJobs();await getStore('clive-public-research').setJSON('jobs',result);return result;
}
export default async function handler(request){
  if(request.method!=='GET')return new Response(null,{status:405});
  const url=new URL(request.url),q=(url.searchParams.get('q')||'').trim().slice(0,120),kind=url.searchParams.get('kind');
  try{
    if(kind==='jobs'){
      const cached=await getStore('clive-public-research').get('jobs',{type:'json'});
      if(cached&&Date.now()-Date.parse(cached.checked)<86400000)return Response.json(cached);
      return Response.json(await cacheJobs());
    }
    if(kind==='releases'&&q){
      const data=await json('https://itunes.apple.com/search?media=music&entity=album&country=US&limit=50&term='+encodeURIComponent(q));
      return Response.json({items:data.results.sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate)).map(a=>({title:a.collectionName+' · '+a.artistName,date:a.releaseDate.slice(0,10),url:a.collectionViewUrl}))});
    }
    if(kind==='concerts'){
      if(!process.env.TICKETMASTER_API_KEY)return Response.json({error:'Concert search needs a Ticketmaster Discovery API key in Netlify (TICKETMASTER_API_KEY).'}, {status:503});
      const params=new URLSearchParams({apikey:process.env.TICKETMASTER_API_KEY,classificationName:'music',countryCode:'US',postalCode:'20110',radius:'150',unit:'miles',sort:'date,asc',size:'40',keyword:q});
      const data=await json('https://app.ticketmaster.com/discovery/v2/events.json?'+params);
      return Response.json({items:(data._embedded?.events||[]).map(x=>({title:x.name+' · '+(x._embedded?.venues?.[0]?.name||''),date:x.dates.start.localDate,url:x.url}))});
    }
    return Response.json({error:'Choose a search and enter an artist.'},{status:400});
  }catch{return Response.json({error:'The research source is unavailable. Try again later.'},{status:502})}
}
export const config={rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip']}};
