(() => {
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const tokenKey = 'clive-push-device';
  let busy = false;
  let message = '';
  let installPrompt;
  let publicKey;
  let registration;

  async function api(action, extra = {}) {
    const response = await fetch('/.netlify/functions/push', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, ...extra}), signal: AbortSignal.timeout(15000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.error || 'Notification service is unavailable. Please try again.');
    return data;
  }

  function token() {
    let value = localStorage.getItem(tokenKey);
    if (!value) {
      value = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(tokenKey, value);
    }
    return value;
  }

  function keyBytes(key) {
    const decoded = atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - key.length % 4) % 4));
    return Uint8Array.from(decoded, char => char.charCodeAt(0));
  }

  async function prepare() {
    registration = await navigator.serviceWorker.register('/sw.js', {scope: '/'});
    registration = await navigator.serviceWorker.ready;
    publicKey = (await api('key')).publicKey;
  }

  async function perform(action) {
    if (busy) return;
    busy = true;
    try {
      if (action === 'enable') {
        // iOS requires this call directly inside the button gesture, before any await.
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw Error('Notifications are blocked. Allow them in iPhone Settings for Clive, then return here.');
        if (!publicKey || !registration) await prepare();
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) subscription = await registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(publicKey)});
        await api('subscribe', {token: token(), subscription: subscription.toJSON()});
        localStorage.setItem(tokenKey + '-connected', 'true');
        message = 'Notifications enabled on this device. Tap Send test notification to check delivery.';
      } else if (action === 'test') {
        await api('test', {token: token()});
        message = 'Test sent to Apple’s push service. Check your notifications. Focus settings can silence alerts.';
      } else if (action === 'disable') {
        // Remove the server record first. A retry remains possible if that fails.
        await api('unsubscribe', {token: token()});
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription && !await subscription.unsubscribe()) throw Error('Please retry turning notifications off.');
        localStorage.removeItem(tokenKey);
        localStorage.removeItem(tokenKey + '-connected');
        message = 'Clive notifications are off on this device.';
      }
    } catch (error) {
      message = error.name === 'AbortError' || error.name === 'TimeoutError' ? 'The connection timed out. Please try again.' : error.message;
    } finally {
      busy = false;
      await drawPhoneSettings();
    }
  }

  async function drawPhoneSettings() {
    if (page !== 'Settings') return;
    document.getElementById('phone-settings')?.remove();
    const panel = document.createElement('section');
    panel.id = 'phone-settings';
    panel.className = 'card';
    panel.innerHTML = '<h3>Clive on your phone</h3><p id="phone-install"></p><div class="row" id="phone-actions"></div><p id="phone-status" role="status" aria-live="polite"></p><p>Notifications use clean language. Scheduled reminders will need a time and trigger configured.</p>';
    panel.querySelector('#phone-install').textContent = installed() ? 'Clive is installed on your Home Screen.' : iphone ? 'In Safari, tap Share → Add to Home Screen. Open Clive from his new icon, then enable notifications here. Download a progress backup first if you already have tasks in Safari.' : 'Install Clive from your browser’s app menu to open your command center in its own window.';
    document.querySelector('.work').append(panel);
    panel.querySelector('#phone-actions').dispatchEvent(new Event('clive-phone-settings',{bubbles:true}));
    const status = panel.querySelector('#phone-status');
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || (iphone && !installed())) {
      status.textContent = iphone && !installed() ? 'iPhone push notifications become available after opening Clive from the Home Screen.' : 'Push notifications are unavailable in this browser.';
      return;
    }
    try {
      if (!registration || !publicKey) await prepare();
      if (!panel.isConnected) return;
      const subscription = await registration.pushManager.getSubscription();
      const enabled = Boolean(subscription && localStorage.getItem(tokenKey) && localStorage.getItem(tokenKey + '-connected') && Notification.permission === 'granted');
      status.textContent = message || (enabled ? 'Notifications are connected on this device.' : 'Enable notifications to connect this device.');
      for (const [label, action] of enabled ? [['Send test notification', 'test'], ['Turn notifications off', 'disable']] : [['Enable notifications', 'enable']]) {
        const button = document.createElement('button');
        button.type = 'button';button.textContent = label;button.disabled = busy;
        button.onclick = () => {
          button.disabled = true;
          perform(action);
        };
        panel.querySelector('#phone-actions').append(button);
      }
    } catch (error) {
      status.textContent = error.message;
      const retry = document.createElement('button');
      retry.type = 'button';retry.textContent = 'Retry connection';retry.onclick = drawPhoneSettings;
      panel.querySelector('#phone-actions').append(retry);
    }
    if (installPrompt && !installed()) {
      const button = document.createElement('button');
      button.type = 'button';button.textContent = 'Install Clive';
      button.onclick = async () => {await installPrompt.prompt();installPrompt = null;};
      panel.querySelector('#phone-actions').append(button);
    }
  }

  addEventListener('beforeinstallprompt', event => {event.preventDefault();installPrompt = event;drawPhoneSettings();});
  const previousRender = render;
  render = function () {previousRender();drawPhoneSettings();};
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', {scope: '/'}).catch(() => {});
  drawPhoneSettings();
  // Clive 2.0: keep the original dense LiDAR portrait at its established scale.
  // Add ambient neon reactions and frame the face without covering interactive controls.
  function installClive2Visuals() {
    if (document.getElementById('clive2-visuals')) return;
    const style = document.createElement('style');
    style.id = 'clive2-visuals';
    style.textContent = `
      :root { --clive2-cyan: #32f5ed; --clive2-pink: #ff48c7; --clive2-amber: #ffbd63; }
      #portrait { isolation:isolate; filter:drop-shadow(0 0 23px rgba(20,231,246,.17)); }
      /* Diagnostic: remove the entire overlay layer, not just its motion. */
      #portrait::after { display:none!important; content:none!important; }
      #portrait::after {
        /* Override the legacy clive-beam sweep while retaining ambient glow. */
        animation:none!important; height:auto; left:12%; right:12%; top:3%; bottom:3%;
        box-shadow:none;
        content:""; position:absolute; inset:3% 12%; pointer-events:none; z-index:2;
        background:radial-gradient(ellipse at var(--clive2-x,50%) var(--clive2-y,43%),rgba(54,242,239,.10),transparent 47%),
                   radial-gradient(ellipse at 22% 52%,rgba(245,48,186,.08),transparent 50%),
                   radial-gradient(ellipse at 83% 57%,rgba(255,168,77,.07),transparent 50%);
        mix-blend-mode:screen; transition:opacity .4s ease; opacity:.75;
      }
      .rail, .holo, .work-surface, #comms {
        box-shadow:inset 0 0 24px rgba(40,238,248,.055),0 0 19px rgba(24,206,235,.055);
      }
      #comms { border-image:none; }
      #comms:focus-within { box-shadow:0 0 24px rgba(60,245,238,.16); }
      #clive2-motion-status { color:#91dfe4; font-size:11px; letter-spacing:.04em; }
      @media (max-width: 700px) {
        #portrait { height:clamp(340px,58svh,670px); inset:clamp(105px,16vh,150px) 0 auto; }
        header,main,.notice { width:min(100% - 24px,1450px); }
        #comms { width:calc(100% - 24px); }
        #comms .transmission { flex-wrap:wrap; }
        #comms .transmission #clive-line { flex-basis:55%; }
        button,input { min-height:42px; }
      }
      @media (prefers-reduced-motion:reduce) {
        #portrait::after { transition:none; }
      }
    `;
    document.head.append(style);
    const portrait = document.getElementById('portrait');
    if (!portrait) return;
    let raf = 0, x = 50, y = 43;
    function setGlow(nx,ny) {
      x += (nx-x)*.24; y += (ny-y)*.24;
      portrait.style.setProperty('--clive2-x',x.toFixed(1)+'%');
      portrait.style.setProperty('--clive2-y',y.toFixed(1)+'%');
    }
    document.addEventListener('pointermove',event=>{
      if (matchMedia('(prefers-reduced-motion:reduce)').matches || raf) return;
      raf=requestAnimationFrame(()=>{
        raf=0;
        setGlow(Math.max(10,Math.min(90,event.clientX/innerWidth*100)),
                Math.max(10,Math.min(90,event.clientY/innerHeight*100)));
      });
    },{passive:true});
    // Ambient illumination only. The existing WebGL portrait controls actual head rotation,
    // eye tracking, blinking, and iOS motion permission.
    window.addEventListener('deviceorientation',event=>{
      if (!Number.isFinite(event.gamma) || !Number.isFinite(event.beta) || document.hidden) return;
      setGlow(Math.max(20,Math.min(80,50+event.gamma*.55)),
              Math.max(20,Math.min(80,43+(event.beta-45)*.3)));
    },{passive:true});
  }
  installClive2Visuals();


  // Clive Alive v1: visual-only state cues; no AI, identity, or portrait geometry changes.
  function installCliveAlive() {
    const portrait = document.getElementById('portrait');
    if (!portrait || document.getElementById('clive-alive-style')) return;
    const style = document.createElement('style');
    style.id = 'clive-alive-style';
    style.textContent = `
      #portrait { --alive-focus:0; --alive-lift:0px; }
      #portrait::after {
        opacity:calc(.68 + var(--alive-focus) * .22);
        transform:translateY(var(--alive-lift));
        transition:opacity .65s ease, transform .9s ease;
      }
      #portrait[data-alive="thinking"] { --alive-focus:.7; --alive-lift:2px; }
      #portrait[data-alive="responding"] { --alive-focus:1; --alive-lift:-5px; }
      #portrait[data-alive="idle"] { --alive-focus:0; --alive-lift:0px; }
      @media(prefers-reduced-motion:reduce) {
        #portrait::after { transition:none!important; transform:none!important; }
      }
    `;
    document.head.append(style);
    let settle;
    const state = (next, duration=0) => {
      if (!portrait.isConnected || document.hidden) return;
      clearTimeout(settle);
      portrait.dataset.alive = next;
      // Drive the EXISTING WebGL facial rig, not the portrait container.
      // Its shader already supports gaze, brow, smirk, blink, nod and head pose.
      if (typeof cueClive === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (next === 'thinking') cueClive('thinking', duration || 12000);
        if (next === 'responding') cueClive('curious', duration || 2600);
      }
      if (duration) settle=setTimeout(()=>{ if(portrait.isConnected) portrait.dataset.alive='idle'; },duration);
    };
    portrait.dataset.alive='idle';
    // A request triggers focus; a completed visible reply triggers the reaction.
    document.addEventListener('submit', event => {
      if (event.target?.closest?.('#comms, .chat, #app')) state('thinking', 12000);
    }, true);
    const replies = document.getElementById('clive-line');
    if (replies) {
      const observer = new MutationObserver(() => {
        if (replies.textContent?.trim()) state('responding', 2600);
      });
      observer.observe(replies,{subtree:true,childList:true,characterData:true});
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(settle);portrait.dataset.alive='idle';}});
    window.addEventListener('pagehide',()=>clearTimeout(settle),{once:true});
  }
  installCliveAlive();

})();
