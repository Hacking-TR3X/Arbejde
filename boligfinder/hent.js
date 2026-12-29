// Henter oversigtssider i Chromium og gemmer dem i cache.
// Én side ad gangen pr. site, pause imellem og ingen billeder, så siderne ikke belastes.
// Kun sites, hvis robots.txt tillader det. BoligPortal kræver skriftlig tilladelse og er derfor udeladt.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const CACHE = process.env.BOLIG_CACHE || path.join(__dirname, 'cache');
const TIMER = 6, PAUSE = 4000;
const SITES = {
  lejebolig: ['koege', 'solroed-strand', 'havdrup', 'borup', 'herfoelge', 'haslev', 'lille-skensved'].map(b => [b, `https://www.lejebolig.dk/lejeboliger/${b}`]),
  akutbolig: ['koege', 'solroed-strand', 'havdrup', 'borup', 'herfoelge', 'haslev', 'lille-skensved'].map(b => [b, `https://www.akutbolig.dk/${b}`]),
};
const lejebolig = () => [...document.querySelectorAll('.lease-item-inner')].map(e => {
  const a = e.querySelector('a.lease-info'), s = [...e.querySelectorAll('.lease-spec span')].map(x => x.textContent.trim());
  return { url: a.href.split('?')[0], titel: a.querySelector('h2').textContent.trim(), sted: a.querySelector('.lease-sub-header').textContent.trim(),
    pris: e.querySelector('.rent').textContent.trim(), m2: s[0], vaer: s[1], periode: s[2], tekst: '' };
});
const akutbolig = () => [...document.querySelectorAll('[data-cy=item]')].map(e => {
  const f = e.querySelector('form');
  return { url: f ? new URL(f.getAttribute('action'), location.origin).href : null, titel: e.querySelector('h2')?.textContent.trim(), sted: e.querySelector('h4')?.textContent.trim(), raa: e.innerText };
});
(async () => {
  fs.mkdirSync(CACHE, { recursive: true });
  const browser = await chromium.launch();
  const krit = JSON.parse(fs.readFileSync(path.join(__dirname, 'kriterier.json')));
  const DET = path.join(CACHE, 'detaljer'); fs.mkdirSync(DET, { recursive: true });
  await Promise.all(Object.entries(SITES).map(async ([site, sider]) => {
    const page = await browser.newPage();
    await page.route('**/*', r => ['image', 'font', 'media'].includes(r.request().resourceType()) ? r.abort() : r.continue());
    for (const [by, url] of sider) {
      const fil = path.join(CACHE, `${site}-${by}.json`);
      if (fs.existsSync(fil) && Date.now() - fs.statSync(fil).mtimeMs < TIMER * 36e5) { console.log(site, by, 'fra cache'); continue; }
      try {
        const svar = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        if ([403, 429].includes(svar.status())) { console.log(site, by, svar.status(), 'siden afviser, stopper her'); break; }
        if (svar.status() !== 200) { console.log(site, by, svar.status()); }
        else {
          await page.waitForTimeout(1000);
          const boliger = await page.evaluate(site === 'lejebolig' ? lejebolig : akutbolig);
          fs.writeFileSync(fil, JSON.stringify({ site, by, url: page.url(), hentet: new Date().toISOString(), boliger }, null, 1));
          console.log(site, by, boliger.length, page.url(), await page.title());
        }
      } catch (e) { console.log(site, by, 'fejl:', e.message.split('\n')[0]); }
      await page.waitForTimeout(PAUSE);
    }
    // Trin 2: åbn højst 6 nye detaljesider pr. kørsel, kun for boliger tæt på kravene.
    const { laes } = require('./laes');
    const alle = laes(CACHE), slags = b => [b.site, b.post, b.m2, b.rum, b.leje || b.id].join('|');
    const kendt = new Set(alle.filter(b => b.detalje).map(slags)); // ens annoncer åbnes kun én gang
    const nye = alle.filter(b => b.site === site && krit.postnumre.includes(b.post) && b.m2 >= krit.minM2 && b.rum >= krit.minRum
      && (!b.leje || b.leje <= krit.maksIalt + 1000) && !b.laast && !kendt.has(slags(b)) && kendt.add(slags(b))).sort((a, b) => (a.leje || 0) - (b.leje || 0)).slice(0, 6);
    for (const b of nye) {
      try {
        const svar = await page.goto(b.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        if ([403, 429].includes(svar.status())) break;
        await page.waitForTimeout(800);
        if (svar.status() === 200) fs.writeFileSync(path.join(DET, b.id + '.txt'), await page.evaluate(() => document.body.innerText));
        console.log(site, 'detalje', b.id, svar.status());
      } catch (e) { console.log(site, b.id, 'fejl:', e.message.split('\n')[0]); }
      await page.waitForTimeout(PAUSE);
    }
  }));
  await browser.close();
})();
