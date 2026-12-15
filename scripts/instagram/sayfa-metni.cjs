// Bir site sayfasının telefon görünümündeki metnini yazar (ekran kaydı Reels'inde rakamlar buradan alınır).
// Kullanım: node scripts/instagram/sayfa-metni.cjs /prefabrik-ev-fiyatlari/100-m2/   (EKRAN_URL ile taban değişir)
const { chromium } = require('playwright');
(async () => {
  const taban = (process.env.EKRAN_URL || 'https://www.prefabrikteklif.com.tr').replace(/\/$/, '');
  const br = await chromium.launch();
  const p = await br.newPage({ viewport: { width: 432, height: 768 }, isMobile: true });
  await p.goto(taban + process.argv[2], { waitUntil: 'networkidle', timeout: 60000 });
  console.log(await p.evaluate(() => document.body.innerText));
  await br.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
