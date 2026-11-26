# Clive productivity and Direct Chat implementation roadmap

Branch: `feature/clive-chat-productivity` (not production). Do not merge or deploy without explicit review.

## Implemented on this branch
- Dedicated `/clive-chat.html` AI workspace using the existing `/.netlify/functions/clive` endpoint, with return-to-dashboard navigation, local conversation history, new chat, export, in-app profanity control, response errors and keyboard accessibility.
- Tappable overlay on the existing LiDAR face plus an always-visible alternate Chat link. Original face rendering and device tilt handlers are not modified.
- Clear notice that AI chat is **not** end-to-end encrypted messaging. No AI access to Private Comms is introduced.

## Existing capabilities to preserve
- Existing Mission Mode, Memory, Daily briefing and Aura systems in `command.js`.
- Existing iPhone companion, holographic panels, facial animation, notifications and Netlify functions.
- Memory must be user-controlled, with explicit opt-in before sharing with AI.
- External notifications must always be profanity-free.

## Remaining development (not implemented by this branch yet)
1. **Reliability and privacy foundation (P0):** server-side authorization, rate limits, per-user isolation, durable encrypted storage, audit logs, retention and deletion controls. Browser localStorage is not secure cross-device storage.
2. **Mission Control (P0):** extend existing Mission Mode to goals, task dependencies, milestones, progress, and explicit confirmation of consequential actions.
3. **Autonomous workflows (P0):** connector-specific permission scopes, action previews, confirmation gates, idempotency, retries, cancellation, and activity logs. Never claim work was performed unless connector confirms.
4. **Knowledge Vault (P0):** searchable documents, source references, consent-controlled AI retrieval, attachment security and deletion.
5. **Daily Briefings (P1):** opt-in schedules, deduplication, data freshness, timezone handling, no external profanity.
6. **Opportunity Radar (P1):** opt-in monitors with verified source links, change detection, deduplication and unsubscribe.
7. **Visual Intelligence (P1):** file size/type limits, malware scanning, private-by-default uploads, consent before third-party AI processing.
8. **Aura Progress (P2):** verifiable task-derived achievements; no fabricated completions or coercive streaks.
9. **AI provider routing (P0):** staged local router is a prototype, not integrated. Add secure server-side OpenAI/Gemini routing with cost and fallback policy, short default answers, privacy exclusions, and live provider tests.
10. **Private Comms:** separate from AI chat. Do not present simulated encryption as production E2EE; release gate remains blocked until vetted SDK and adversarial tests.

## Acceptance checks before any merge
- Existing dashboard and iPhone layout remain functional.
- Tap/click and keyboard activation of the face opens Direct Chat; return control navigates home.
- Tilt and facial animations continue while dashboard is visible.
- Mobile touch targets at least 44 CSS px; reduced-motion preference respected by existing animation layer.
- Chat content rendered as text (not HTML); no accidental execution of model output.
- Errors do not silently replace real AI output with invented responses.
- Private Comms content is never automatically included in AI requests.
- Live provider, security, accessibility and end-to-end regression tests required before production.
