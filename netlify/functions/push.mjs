import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import webpush from 'web-push';

const json = (body, status = 200) => Response.json(body, {
  status, headers: {'Cache-Control': 'no-store'}
});

function validSubscription(subscription) {
  if (!subscription || typeof subscription.endpoint !== 'string' || subscription.endpoint.length > 2048) return false;
  let url;
  try { url = new URL(subscription.endpoint); } catch { return false; }
  // Send only to established push providers, never arbitrary caller-supplied hosts.
  const allowed = url.hostname === 'fcm.googleapis.com' ||
    url.hostname === 'updates.push.services.mozilla.com' ||
    url.hostname === 'web.push.apple.com' ||
    url.hostname.endsWith('.push.apple.com') ||
    url.hostname.endsWith('.notify.windows.com');
  if (!allowed || url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  const {p256dh, auth} = subscription.keys || {};
  return typeof p256dh === 'string' && /^[A-Za-z0-9_-]{87}=?$/.test(p256dh) &&
    typeof auth === 'string' && /^[A-Za-z0-9_-]{22}={0,2}$/.test(auth);
}

async function signingKeys(store) {
  let keys = await store.get('vapid', {type: 'json'});
  if (!keys) {
    await store.setJSON('vapid', webpush.generateVAPIDKeys(), {onlyIfNew: true});
    keys = await store.get('vapid', {type: 'json'});
  }
  return keys;
}

export default async function handler(request) {
  if (request.method !== 'POST') return json({error: 'Method not allowed'}, 405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({error: 'Origin rejected'}, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error: 'JSON required'}, 415);
  const raw = await request.text();
  if (raw.length > 6000) return json({error: 'Request too large'}, 413);
  let data;
  try { data = JSON.parse(raw); } catch { return json({error: 'Invalid JSON'}, 400); }
  if (!['key', 'subscribe', 'test', 'unsubscribe'].includes(data?.action)) return json({error: 'Unknown action'}, 400);
  if (data.action !== 'key' && !/^[a-f0-9]{64}$/.test(data.token || '')) return json({error: 'Device token required'}, 400);
  try {
    const store = getStore({name: 'clive-push', consistency: 'strong'});
    if (data.action === 'key') {
      const keys = await signingKeys(store);
      return json({publicKey: keys.publicKey});
    }
    const deviceKey = 'devices/' + createHash('sha256').update(data.token).digest('hex');
    if (data.action === 'unsubscribe') {
      await store.delete(deviceKey);
      return json({ok: true});
    }
    if (data.action === 'subscribe') {
      if (!validSubscription(data.subscription)) return json({error: 'Invalid push subscription'}, 400);
      await store.setJSON(deviceKey, {subscription: data.subscription, updatedAt: new Date().toISOString()});
      return json({ok: true});
    }
    const device = await store.get(deviceKey, {type: 'json'});
    if (!device) return json({error: 'Enable notifications on this device first'}, 404);
    const keys = await signingKeys(store);
    try {
      await webpush.sendNotification(device.subscription, JSON.stringify({type: 'connection-test'}), {
        vapidDetails: {subject: new URL(request.url).origin, publicKey: keys.publicKey, privateKey: keys.privateKey},
        TTL: 120, urgency: 'normal', timeout: 8000
      });
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await store.delete(deviceKey);
        return json({error: 'Subscription expired. Disable and enable notifications again.'}, 410);
      }
      return json({error: 'Push delivery failed. Please try again.'}, 502);
    }
    return json({ok: true});
  } catch {
    return json({error: 'Notification service is unavailable. Please try again.'}, 503);
  }
}

export const config = {rateLimit: {windowLimit: 20, windowSize: 60, aggregateBy: ['ip']}};
