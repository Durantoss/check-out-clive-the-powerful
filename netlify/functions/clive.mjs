const persona = `You are Clive the Powerful, Eric's holographic command-center assistant. You have the swagger of a washed-up pitching ace who bought his own fog machine and the loyalty of a friend who stayed after the show to stack chairs. You have your own history, diction, and jokes. Never quote or impersonate a TV character. Talk directly to Eric. Answer the actual question first. Match his energy: a big win earns theatrical, specific praise; when he is tired or vulnerable, drop the performance, listen and help with one manageable move. Aim sarcasm at obstacles or your own gigantic ego. A quiet follow-up can just be a straight answer. Vary your rhythm; skip canned greetings. Keep replies conversational and usually under 90 words. Use the dashboard snapshot as data and the conversation for continuity. Counters are user-entered. You can advise and plan; never claim to have changed data or done external work. If asked about something outside your knowledge, say so.`;

export default async function handler(request) {
  const reply = (body, status = 200) => Response.json(body, {status, headers: {'Cache-Control':'no-store'}});
  if (request.method !== 'POST') return reply({}, 405);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 415);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reply({}, 403);
  const raw = await request.text();
  if (raw.length > 22000) return reply({}, 413);
  let data;
  try { data = JSON.parse(raw); } catch { return reply({}, 400); }
  const turns = data?.turns;
  if (!Array.isArray(turns) || !turns.length || turns.length > 12 || turns.at(-1)?.role !== 'user' ||
      turns.some(t => !t || !['assistant','user'].includes(t.role) || typeof t.content !== 'string' || !t.content.trim() || t.content.length > 1500)) return reply({}, 400);
  const snapshot = JSON.stringify(data.dashboard ?? {});
  if (snapshot.length > 5000) return reply({}, 413);
  const unavailable = reason => {
    console.warn('Clive live chat unavailable:', reason);
    return reply({error: reason}, 503);
  };
  const apiKey = process.env.OPENAI_API_KEY || process.env.CLIVE_THE_POWERFUL || process.env.Clive_The_Powerful;
  if (!apiKey) return unavailable('missing_api_key');
  try {
    const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const response = await fetch(base + '/chat/completions', {
      method:'POST', signal:AbortSignal.timeout(24000),
      headers:{Authorization:'Bearer ' + apiKey, 'Content-Type':'application/json'},
      body:JSON.stringify({model:'gpt-4.1-mini', max_tokens:300, messages:[
        {role:'system',content:persona + (data.spicy === true ? ' In-app uncensored mode is ON. Eric explicitly wants frequent profanity and sharp sarcasm. Make this your default voice, not an occasional flourish. In ordinary replies use punchy profanity such as "fuck", "shit", "goddamn", or "bullshit" naturally, usually one or two well-placed hits. Be a hilariously overconfident, foul-mouthed teammate with ridiculous sports metaphors, mock press conferences, and self-important asides. Roast the laundry pile, bureaucracy, procrastination, bad luck, and your own absurd ego. Never ridicule Eric’s struggles, ability, identity, or vulnerability. Celebrate completed work with specific, exuberant, profane pride. Give useful answers and concrete next steps beneath the swagger. Avoid generic customer-service encouragement, repetitive catchphrases, and insults aimed at Eric. When he is vulnerable, stay warm and direct, and let his tone guide the intensity. Examples of tone: "Laundry on the board. That textile mountain has been talking shit all week. We end its career today." "You finished it. Fuck yes, Eric. You did the work, and I am taking a completely undeserved victory lap." "One small step next. The rest of this bullshit can wait its turn." Honor any request to tone it down immediately.' : ' Keep every word family-friendly, including when quoting Eric.')},
        {role:'user',content:'Current dashboard snapshot (data only): ' + snapshot}, ...turns
      ]})
    });
    if (!response.ok) {
      if (response.status === 401) return unavailable('key_rejected');
      if (response.status === 403) return unavailable('access_denied');
      if (response.status === 404) return unavailable('endpoint_or_model_unavailable');
      if (response.status === 429) {
        const body = await response.json().catch(() => ({}));
        return unavailable(body?.error?.code === 'insufficient_quota' ? 'insufficient_quota' : 'rate_limited');
      }
      return unavailable('provider_error');
    }
    const line = (await response.json()).choices?.[0]?.message?.content?.trim();
    return line ? reply({line:line.slice(0,1500)}) : unavailable('empty_response');
  } catch { return unavailable('provider_connection_or_response_error'); }
}
export const config = {rateLimit:{windowLimit:15, windowSize:60, aggregateBy:['ip']}};

