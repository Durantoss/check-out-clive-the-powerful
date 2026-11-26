const cliveNames = (() => {
  const key = 'clive-in-app-profanity';
  const names = {
  "Dashboard": [
    "Adult Supervision",
    "Where’s My Staff?"
  ],
  "Clive Chat": [
    "Unsolicited Counsel",
    "Ask This Asshole"
  ],
  "Tasks": [
    "Pending Nonsense",
    "Handle Your Shit"
  ],
  "Career": [
    "Professional Limbo",
    "They’ll Be in Touch™"
  ],
  "Career Radar": [
    "Now Hiring, Allegedly",
    "Fuck Around & Find Work"
  ],
  "Housing & Projects": [
    "Questionable Renovations",
    "Build Some Shit"
  ],
  "Milestones": [
    "Delusions of Grandeur",
    "Watch Me Fucking Do It"
  ],
  "Aura Awards": [
    "Evidence of Greatness",
    "Fuck Yeah, Eric"
  ],
  "Music": [
    "Sound Decisions",
    "Disturb the Peace"
  ],
  "Memory": [
    "Per My Last Email",
    "Shit You Told Me"
  ],
  "Mission Mode": [
    "Special Assignments",
    "Well, That Escalated"
  ],
  "Daily briefing": [
    "While You Were Out",
    "Now What?"
  ],
  "Settings": [
    "Clive Control",
    "Adjust My Attitude"
  ],
  "Now playing": [
    "The Alleged Music",
    "Probable Cause"
  ]
};
  function read() {
    try {
      const preference = localStorage.getItem(key);
      if (preference !== null) return preference === 'true';
      return JSON.parse(localStorage.getItem('clive-powerful-demo-21'))?.profanity !== false;
    } catch { return true; }
  }
  function apply(enabled) {
    for (const node of document.querySelectorAll('[data-section-name]')) {
      const section = node.dataset.sectionName;
      if (names[section]) {
        node.textContent = names[section][Number(enabled)];
        node.title = section;
      }
    }
    const toggle = document.querySelector('#spicy');
    if (toggle) toggle.checked = enabled;
  }
  function set(enabled) {
    localStorage.setItem(key, String(enabled));
    apply(enabled);
  }
  function sync() {
    const enabled = read();
    apply(enabled);
    document.dispatchEvent(new CustomEvent('clive-tone-sync', {detail:enabled}));
  }
  window.addEventListener('pageshow', sync);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
  });
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('#spicy')?.addEventListener('change', event => set(event.target.checked));
    sync();
  });
  return { read, apply, set };
})();
