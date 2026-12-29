// Vurderer hver bolig mod kriterier.json og bygger boliger.html.
const fs = require('fs'), path = require('path'), { laes } = require('./laes');
const K = JSON.parse(fs.readFileSync(path.join(__dirname, 'kriterier.json')));
const boliger0 = laes(process.env.BOLIG_CACHE || path.join(__dirname, "cache"));
const grupper = new Map();
for (const b of boliger0) {
  if (!b.m2 || !b.rum) continue;
  const n = [b.post || b.by, b.m2, b.rum, b.leje || b.id].join('|');
  const g = grupper.get(n);
  if (!g) { grupper.set(n, { ...b, links: [[b.site, b.url]], antal: { [b.site]: 1 } }); continue; }
  g.antal[b.site] = (g.antal[b.site] || 0) + 1;
  if (!g.links.some(l => l[0] === b.site)) g.links.push([b.site, b.url]);
  if (b.detalje && !g.detalje) g.links = [[b.site, b.url], ...g.links.filter(l => l[0] !== b.site)];
  g.tekst += '\n' + b.tekst;
  for (const f of ['vej', 'aconto', 'depositum', 'ledig', 'km', 'periode', 'detalje']) g[f] = g[f] || b[f];
}
// Låste annoncer uden pris udgår, når samme bolig findes åbent på den anden side.
for (const [n, g] of grupper) if (g.laast && [...grupper.values()].some(x => x !== g && !x.laast && x.vej === g.vej && x.m2 === g.m2 && x.rum === g.rum)) grupper.delete(n);
const boliger = [...grupper.values()].map(b => {
  const ialt = b.leje && b.aconto ? b.leje + b.aconto : null, km = b.km || K.stationKmPrVej[b.vej] || null;
  const ude = /ingen (altan|terrasse|have)/i.test(b.tekst) ? 0 : (b.tekst.match(/\b(altan|terrasse|egen have|privat have)/i) || [])[1]?.toLowerCase();
  const k = {
    omr: K.postnumre.includes(b.post) ? 1 : 0,
    pris: ialt ? +(ialt <= K.maksIalt) : b.leje > K.maksIalt ? 0 : null,
    str: +(b.m2 >= K.minM2 && b.rum >= K.minRum),
    ude: ude ? 1 : ude === 0 ? 0 : null,
    sta: km ? +(km <= K.maksKmStation) : null };
  return { id: b.id, by: b.by, vej: b.vej, type: b.type, leje: b.leje, aconto: b.aconto, ialt, m2: b.m2, rum: b.rum, ledig: b.ledig, dep: b.depositum, periode: b.periode,
    ude: ude || null, km, senior: /55\+|ældrebolig|seniorbolig|\+40/i.test(b.tekst + b.titel) ? 1 : 0, laast: b.laast ? 1 : 0, antal: Math.max(...Object.values(b.antal)), links: b.links, k,
    nej: Object.values(k).filter(x => x === 0).length, ja: Object.values(k).filter(x => x === 1).length };
}).sort((a, b) => a.nej - b.nej || b.ja - a.ja || (a.leje || 1e6) - (b.leje || 1e6));
const { postnumre, stationKmPrVej, ...vis } = K;
const data = JSON.stringify({ K: vis, hentet: Math.min(...boliger0.map(b => +new Date(b.hentet))), boliger }).replace(/</g, '\\u003c');
fs.writeFileSync(path.join(__dirname, 'boliger.html'), fs.readFileSync(path.join(__dirname, 'skabelon.html'), 'utf8').replace('/*DATA*/null', () => data));
console.log(boliger.length, 'boliger;', boliger.filter(b => !b.nej).length, 'mulige;', boliger.filter(b => !b.nej && b.ja === 5).length, 'fuldtræffere');
for (const b of boliger.filter(b => b.nej <= 1).slice(0, 25)) console.log(b.nej, b.ja, b.by, b.vej, b.leje, b.aconto, b.m2, b.rum, JSON.stringify(b.k), b.senior ? '55+' : '', b.laast ? 'LÅST' : '', b.id);
