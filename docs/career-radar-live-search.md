# Career Radar live retrieval setup

Career Radar now has a server-side Adzuna search adapter and browser search UI.

## Required Netlify configuration

1. Register for an Adzuna developer API application at https://developer.adzuna.com/ .
2. In the Netlify site, add environment variables **ADZUNA_APP_ID** and **ADZUNA_APP_KEY**. Never paste credentials into GitHub, browser code, or chat.
3. Redeploy the site after variables are configured. Test `/.netlify/functions/job-search?q=warehouse%20receiving&where=Manassas%2C%20Virginia&distance=20`.
4. A successful response includes `jobs`, `fetchedAt`, `provider`, `total`, and `query`. Missing credentials return HTTP 503 `provider_not_configured`.

## Data and security constraints

- Provider data is fresh *at request time*, not a guarantee that an employer still accepts applications.
- Every result links to the original provider-supplied job URL. Open it to verify requirements and availability.
- The API key is held server-side; only normalized fields are sent to the browser.
- Searches are IP rate-limited by Netlify configuration; browser input lengths and provider timeouts are bounded.
- Do not automatically apply, upload a resume, or claim an employer has reviewed a candidate.
- The local qualification score is a heuristic, not a probability of getting hired. Unknowns remain unknown.
- The imported description must be reviewed and split into individual requirements before comparison. Do not treat every word in a job description as a verified mandatory requirement.
- Live job search is provider-dependent. Adzuna may not include every LinkedIn, TeamWork Online, or employer-hosted opening.

## Follow-on work

Add supported employer ATS sources (Greenhouse/Lever) and other licensed job feeds; deduplicate jobs by employer/title/location; classify must-have versus preferred requirements; evidence-based matching against a user-approved resume; user-controlled search preferences; server-side scheduled refresh with source freshness and status checks; UI integration into conversational Clive Chat.
