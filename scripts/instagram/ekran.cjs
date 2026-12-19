// "Ekran kaydı" Reels: prefabrikteklif.com.tr'nin gerçek sayfasını telefon görünümünde gezip kare kare kaydeder.
// Kullanım: node scripts/instagram/ekran.cjs <icerik.json> <reels sırası 1..n> <kare klasörü>
// Reels öğesi:
//   "ekran": {"sayfa": "/prefabrik-ev-fiyatlari/100-m2/",
//             "adimlar": [{"t": 0, "kaydir": 0}, {"t": 3, "kaydir": "metin:79 model", "sure": 1.2},
//                         {"t": 6, "vurgula": "metin:556 bin TL"}, {"t": 9, "dokun": "metin:3+1"}]}
//   "sahneler": [{"t": 0, "baslik": "100 m² ev<br><em>kaça çıkar?</em>", "altyazi": "…"}, …]   (t = saniye)
//   "sure": 15.2
// kaydir: piksel ya da "metin:…"/CSS seçici (öğe ekranın üst üçte birine gelir). vurgula: öğenin çevresine yeşil
// çerçeve (sonraki vurgulamaya kadar). dokun: parmak izi halkası + tıklama (sayfa değişirse yenisi yüklenir).
// ekran.gizle: ["metin:aylık 499 TL", "css-seçici"] — bu metni içeren en içteki öğe kayıtta gizlenir.
// Ortam: EKRAN_URL (varsayılan https://www.prefabrikteklif.com.tr), FPS (varsayılan 30).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , jsonYol, sira = '1', klasor] = process.argv;
const d = JSON.parse(fs.readFileSync(jsonYol, 'utf8'));
let reels = d.reels; reels = Array.isArray(reels) ? reels[Number(sira) - 1] : reels;
if (!reels || !reels.ekran) { console.error('Bu Reels öğesinde "ekran" alanı yok'); process.exit(1); }
const FPS = Number(process.env.FPS || 30);
const TABAN = (process.env.EKRAN_URL || 'https://www.prefabrikteklif.com.tr').replace(/\/$/, '');
const SURE = Number(reels.sure || 15);
const sahneler = (reels.sahneler || []).slice().sort((a, b) => a.t - b.t);
const cumleler = String(reels.seslendirme || '').match(/[^.!?…]+[.!?…]*/g) || [];
sahneler.forEach((s, i) => { if (s.altyazi == null) s.altyazi = (cumleler[i] || '').trim(); });
const adimlar = (reels.ekran.adimlar || []).slice().sort((a, b) => a.t - b.t);
fs.mkdirSync(klasor, { recursive: true });

const FONT = path.resolve(__dirname, 'marka/fonts');
const katman = `
${[600, 700].map((w) => ['latin', 'latin-ext'].map((r) => `@font-face{font-family:IG;font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(`${FONT}/inter-${r}-${w}-normal.woff2`).toString('base64')}) format('woff2')${r === 'latin' ? ';unicode-range:U+0000-00FF,U+2000-206F,U+20AC,U+2190-2193' : ''}}`).join('')).join('')}
#igk-ust{position:fixed;left:0;right:0;top:0;z-index:2147483646;padding:22px 20px 34px;min-height:150px;box-sizing:border-box;
  display:flex;flex-direction:column;justify-content:center;
  background:linear-gradient(180deg,#0b0d0e 0%,#0b0d0e 82%,rgba(11,13,14,0) 100%);
  font-family:IG,Inter,system-ui,sans-serif;color:#fff;text-align:center;pointer-events:none}
#igk-ust .e{font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#7fd3a5;margin-bottom:8px}
#igk-ust .b{font-size:29px;line-height:1.08;font-weight:700;letter-spacing:-.02em}
#igk-ust .b em{font-style:normal;color:rgba(255,255,255,.55)}
#igk-alt{position:fixed;left:18px;right:18px;bottom:64px;z-index:2147483646;text-align:center;pointer-events:none;
  font-family:IG,Inter,system-ui,sans-serif}
#igk-alt span{display:inline;background:rgba(11,13,14,.86);color:#fff;font-size:19px;line-height:1.5;font-weight:600;
  padding:5px 10px;border-radius:8px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
#igk-alt:empty{display:none}
#igk-ver{position:absolute;z-index:2147483645;border:3px solid #22c55e;border-radius:12px;box-shadow:0 0 0 6px rgba(34,197,94,.25);
  pointer-events:none;transition:none}
#igk-parmak{position:fixed;z-index:2147483647;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;
  background:rgba(255,255,255,.55);border:3px solid rgba(11,13,14,.7);pointer-events:none;display:none}
.igk-gizle{display:none!important}`;

async function bul(p, hedef) {
  if (typeof hedef === 'number') return null;
  const loc = String(hedef).startsWith('metin:') ? p.getByText(String(hedef).slice(6), { exact: false }).first() : p.locator(hedef).first();
  try { await loc.waitFor({ state: 'attached', timeout: 4000 }); } catch { console.error('Bulunamadı:', hedef); return null; }
  return loc;
}
async function sayfaHazirla(p) {
  await p.waitForLoadState('networkidle').catch(() => {});
  await p.addStyleTag({ content: katman });
  await p.evaluate((gizle) => {
    // çerez bandı, kampanya şeridi ve sabit alt düğmeler kayıtta görünmesin
    document.querySelectorAll('[data-consent]').forEach((b) => { const k = b.closest('div[class], section, aside'); (k?.parentElement || k)?.classList.add('igk-gizle'); });
    [...document.querySelectorAll('body *')].filter((e) => /ilk 50 firmaya/i.test(e.textContent || '') && e.children.length < 6 && e.getBoundingClientRect().top < 80)
      .forEach((e) => (e.closest('div,aside,section') || e).classList.add('igk-gizle'));
    // ekran.gizle: kayıtta görünmemesi gereken metinler (ör. firma sayfasındaki üyelik ücreti — Yusuf Bey: ücret hiçbir yerde geçmez)
    for (const g of gizle) {
      if (g.startsWith('metin:')) {
        const m = g.slice(6);
        [...document.querySelectorAll('body *')].filter((e) => (e.textContent || '').includes(m) && ![...e.children].some((c) => (c.textContent || '').includes(m)))
          .forEach((e) => e.classList.add('igk-gizle'));
      } else document.querySelectorAll(g).forEach((e) => e.classList.add('igk-gizle'));
    }
    for (const id of ['igk-ust', 'igk-alt', 'igk-parmak']) { const e = document.createElement('div'); e.id = id; document.body.appendChild(e); }
    const v = document.createElement('div'); v.id = 'igk-ver'; v.style.display = 'none'; document.body.appendChild(v);
  }, (reels.ekran.gizle || []).map(String));
  await p.evaluate(() => document.fonts.ready);
}

(async () => {
  const br = await chromium.launch();
  const p = await br.newPage({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, locale: 'tr-TR', isMobile: true, hasTouch: true });
  await p.goto(TABAN + reels.ekran.sayfa, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sayfaHazirla(p);
  const metinler = [await p.evaluate(() => document.body.innerText)];

  // Adımların hedef konumlarını önceden çöz (kaydırma hedefi: öğe ekranın üst üçte birine)
  let y = 0; const plan = [];
  for (const a of adimlar) plan.push({ ...a, yapildi: false });
  const N = Math.round(SURE * FPS);
  let kayma = null; // {y0, y1, t0, sure}
  let parmak = null; // {x, y, t0}
  for (let f = 0; f < N; f++) {
    const t = f / FPS;
    for (const a of plan) {
      if (a.yapildi || a.t > t) continue;
      a.yapildi = true;
      if (a.kaydir !== undefined) {
        let hedef = typeof a.kaydir === 'number' ? a.kaydir : null;
        if (hedef === null) { const l = await bul(p, a.kaydir); if (l) hedef = await l.evaluate((e) => e.getBoundingClientRect().top + scrollY - innerHeight * 0.34); }
        if (hedef !== null) kayma = { y0: await p.evaluate(() => scrollY), y1: Math.max(0, hedef), t0: t, sure: a.sure || 1.1 };
      }
      if (a.vurgula !== undefined) {
        const l = a.vurgula ? await bul(p, a.vurgula) : null;
        await p.evaluate((r) => { const v = document.getElementById('igk-ver'); if (!r) { v.style.display = 'none'; return; }
          Object.assign(v.style, { display: 'block', left: r.x - 6 + 'px', top: r.y + scrollY - 6 + 'px', width: r.w + 12 + 'px', height: r.h + 12 + 'px' }); },
        l ? await l.evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }) : null);
      }
      if (a.dokun) {
        const l = await bul(p, a.dokun);
        if (l) {
          const b = await l.boundingBox();
          if (b) parmak = { x: b.x + b.width / 2, y: b.y + b.height / 2, t0: t };
          a.tikla = l;
        }
      }
    }
    if (kayma) {
      const u = Math.min(1, (t - kayma.t0) / kayma.sure); const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      y = kayma.y0 + (kayma.y1 - kayma.y0) * e;
      await p.evaluate((yy) => window.scrollTo(0, yy), y);
      if (u >= 1) kayma = null;
    }
    // parmak halkası 0,45 sn görünür; 0,25. sn'de tıklanır
    for (const a of plan) if (a.tikla && t - a.t >= 0.25) { const l = a.tikla; a.tikla = null; await l.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(400); if (!(await p.$('#igk-ust'))) await sayfaHazirla(p); metinler.push(await p.evaluate(() => document.body.innerText)); }
    const s = [...sahneler].reverse().find((x) => x.t <= t + 1e-6) || sahneler[0] || { baslik: '', altyazi: '' };
    await p.evaluate(([b, alt, e, pm]) => {
      const u = document.getElementById('igk-ust'); const yeni = `<div class="e">${e}</div><div class="b">${b}</div>`; if (u.innerHTML !== yeni) u.innerHTML = yeni;
      const a = document.getElementById('igk-alt'); const ya = alt ? `<span>${alt}</span>` : ''; if (a.innerHTML !== ya) a.innerHTML = ya;
      const m = document.getElementById('igk-parmak');
      if (pm) Object.assign(m.style, { display: 'block', left: pm.x + 'px', top: pm.y + 'px', transform: `scale(${pm.s})`, opacity: pm.o }); else m.style.display = 'none';
    }, [s.baslik || '', s.altyazi || '', reels.ekran.etiket || 'prefabrikteklif.com.tr · canlı fiyatlar',
      parmak && t - parmak.t0 < 0.45 ? { x: parmak.x, y: parmak.y, s: 0.7 + (t - parmak.t0), o: 1 - (t - parmak.t0) * 1.6 } : null]);
    await p.screenshot({ path: path.join(klasor, `f${String(f + 1).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
  }
  await br.close();
  // VERİ DOĞRULUĞU (Yusuf Bey, 15 Aralık 2026: "veriler doğru olsun"): başlık ve altyazıdaki her rakam,
  // kaydedilen sayfa(lar)da o an görünen bir rakam olmalı; değilse video üretilmez.
  const rakam = (x) => (String(x).replace(/<[^>]+>/g, ' ').match(/\d+(?:[.,]\d+)*/g) || []);
  const sayfada = new Set(metinler.flatMap(rakam));
  const serbest = new Set((reels.ekran.serbestRakamlar || []).map(String));
  const yanlis = [];
  for (const [i, s] of sahneler.entries()) for (const r of [...rakam(s.baslik || ''), ...rakam(s.altyazi || '')])
    if (!sayfada.has(r) && !serbest.has(r)) yanlis.push(`sahne ${i + 1}: ${r}`);
  if (yanlis.length) { console.error('VERİ: sayfada görünmeyen rakam — ' + yanlis.join(', ') + ' (sayfa ' + reels.ekran.sayfa + ')'); process.exit(2); }
  console.log('EKRAN_OK', N, 'kare; rakamlar sayfayla eşleşti');
})().catch((e) => { console.error(e); process.exit(1); });
