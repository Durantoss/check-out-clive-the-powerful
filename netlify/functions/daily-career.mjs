import {cacheJobs} from './research.mjs';
export default async function(){await cacheJobs();return new Response(null,{status:204})}
export const config={schedule:'0 12 * * *'};
