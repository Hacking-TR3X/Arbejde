// Læser cachen og gør annoncer fra begge sites ens.
const fs = require('fs'), path = require('path');
const POST = { 'Køge': '4600', 'Solrød Strand': '2680', 'Havdrup': '4622', 'Borup': '4140', 'Herfølge': '4681', 'Haslev': '4690', 'Lille Skensved': '4623' };
const tal = x => parseInt(String(x || '').replace(/,.*/, '').replace(/\D/g, ''), 10) || null;
const find = (t, r) => (t.match(r) || [])[1] || null;
function laes(cache) {
  const ud = new Map();
  for (const f of fs.readdirSync(cache).filter(f => f.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(cache, f)));
    for (const b of d.boliger) {
      if (!b.url || ud.has(b.url)) continue;
      const o = { site: d.site, url: b.url, hentet: d.hentet, titel: b.titel, tekst: '' };
      if (d.site === 'lejebolig') {
        o.id = 'l' + find(b.url, /lejebolig\/(\d+)/); o.by = b.sted.replace(/^.* i /, ''); o.post = POST[o.by] || null;
        o.type = b.sted.replace(/ i .*$/, ''); o.leje = tal(b.pris); o.m2 = tal(b.m2); o.rum = tal(b.vaer);
        o.vej = find(b.titel, /^([A-ZÆØÅ][^,\d]+), \d+ m2/) || find(b.titel, /på ([A-ZÆØÅ].*?)(?: i |$)/);
      } else {
        const r = b.raa, m = (b.sted || '').match(/^(?:(.*), )?(?:(\d{4}) )?(.*)$/);
        o.id = 'a' + find(b.url, /(dq\d+)/); o.vej = m[1] || null; o.post = m[2] || POST[m[3]] || null; o.by = m[3];
        o.leje = tal(find(r, /([\d.]+),-/)); o.m2 = tal(find(r, /(\d+) m²/)); o.rum = tal(find(r, /(\d+) (?:vær\.|værelses)/));
        o.type = find(b.titel, /(lejlighed|rækkehus|villa|hus|værelse$|lejebolig)/i) || 'bolig'; o.type = o.type[0].toUpperCase() + o.type.slice(1);
        o.laast = /Opret bruger for at se boligen/.test(r); o.tekst = r;
      }
      const df = path.join(cache, 'detaljer', o.id + '.txt');
      if (fs.existsSync(df)) {
        let t = fs.readFileSync(df, 'utf8').split(/Se andre lignende boliger|\*OBS/)[0];
        o.detalje = true; o.tekst += '\n' + t;
        o.aconto = tal(find(t, /A\/C-forbrug:\s*([\d.]+)/) || find(t, /Forbrug\s+([\d.]+),00 kr/));
        o.depositum = tal(find(t, /Depositum:?\s*([\d.]+)/)); o.ledig = find(t, /Ledig:\s*(\d+\. \S+ \d{4})/) || find(t, /Til leje fra (\d+\. \S+ \d{4})/);
        o.vej = o.vej || find(t, /\n([A-ZÆØÅ][^\n,]+), [^\n]+\s+Husleje/);
        o.km = parseFloat((find(t, /[Ss]tation ligger (?:omtrent|ca\.?|cirka)? ?([\d,]+) km/) || '').replace(',', '.')) || null;
        o.periode = find(t, /Til leje fra [^\n]+\s+(\d+ år)/);
      }
      if (/Ledig|indflytning/.test(o.tekst) === false) o.ledig = o.ledig || find(o.tekst, /\n(\d+\. \S+ \d{4})\n/);
      ud.set(b.url, o);
    }
  }
  return [...ud.values()];
}
module.exports = { laes };
