# Boligfinder

Samler lejeboliger fra Lejebolig.dk og Akutbolig.dk og vurderer dem mod dine egne krav.

1. Kopiér `kriterier.eksempel.json` til `kriterier.json` og ret kravene.
2. `node hent.js` henter siderne i Chromium (kræver Playwright).
3. `node byg.js` laver `boliger.html`.

Hentningen er skånsom: én side ad gangen pr. site, 4 sekunders pause, ingen billeder og 6 timers cache.
Den stopper på et site, der svarer 403 eller 429. BoligPortal er udeladt, fordi deres robots.txt kræver skriftlig tilladelse.
Byerne, der hentes, står øverst i `hent.js`. Kommer der nye byer til, skal postnummeret også ind i `laes.js`.
