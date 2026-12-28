import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb, FieldValue, Timestamp, zaman, res } from './fakeDb.js';
import { createApp, teklifOzetleri, teklifTakipleri, fiyatKontrolu, fiyatAdaylari, sayfaMetni, katalogId, epostaKuyrugunaYaz, epostaKuyruguIsle, kaliciAdresHatasi, epostaKorumasi, alanAdiDurumu, tanitimKimlik } from '../app.js';

const FIRMS = [{ slug: 'kardesler', kisaAd: 'Kardeşler', il: 'Malatya', tipler: ['prefabrik'] }, { slug: 'pramo', kisaAd: 'Pramo', il: 'Kocaeli', tipler: ['prefabrik'] }];
const MODELS = [
  { id: 'kardesler/k82', firma: 'kardesler', ad: '82 m² 2+1', tip: 'prefabrik', m2: 82, oda: '2+1', fiyat: 600000, fiyatTuru: 'model', kdv: '', teslim: 'Anahtar teslim', kapsam: '', kaynak: 'https://k.example/82' },
  { id: 'pramo/p78', firma: 'pramo', ad: '78 m²', tip: 'prefabrik', m2: 78, oda: '2+1', fiyat: 528143, fiyatTuru: 'model', kdv: '', teslim: '', kapsam: '', kaynak: 'https://p.example/78' },
  { id: 'pramo/p95', firma: 'pramo', ad: '95 m²', tip: 'prefabrik', m2: 95, oda: '3+1', fiyat: 636998, fiyatTuru: 'model', kdv: '', teslim: '', kapsam: '', kaynak: 'https://p.example/err' },
];
const KULLANICI = { 'tok-admin': { uid: 'a1', email: 'info@mitraajans.com', email_verified: true }, 'tok-firma': { uid: 'f1', email: 'satis@kardesler.com', email_verified: true }, 'tok-user': { uid: 'u1', email: 'ali@ornek.com', email_verified: true }, 'tok-dogrulanmamis': { uid: 'u2', email: 'satis@kardesler.com', email_verified: false } };
function kur(o = {}) {
  const db = new FakeDb(); const mails = [];
  const app = createApp({
    db, FieldValue, Timestamp, FIRMS, MODELS, saat: 'saat' in o ? o.saat : 48, simdi: zaman.simdi, fetch: o.fetch, kuyruk: o.kuyruk, iletisimKural: o.iletisimKural ?? 0,
    auth: { verifyIdToken: async (t) => { if (!KULLANICI[t]) throw new Error('bad'); return KULLANICI[t]; }, olusan: [], getUserByEmail: async () => { const e = new Error('yok'); e.code = 'auth/user-not-found'; throw e; }, async createUser(x) { this.olusan.push(x); return x; }, generatePasswordResetLink: async (e) => `https://p.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=KOD123&apiKey=k&continueUrl=x` },
    mail: async (to, subject, html) => { mails.push({ to, subject, html }); },
    ayar: () => ({ site: 'https://www.prefabrikteklif.com.tr', admin: 'info@mitraajans.com', bildirim: o.bildirim || [], yoneticiler: ['info@mitraajans.com'], placesKey: '' }),
  });
  const call = async (method, path, { body, query, tok } = {}) => { const r = res(); await app.handle({ method, path, body, query: query || {}, headers: { 'x-forwarded-for': '1.2.3.' + Math.floor(Math.random() * 250), ...(tok ? { authorization: 'Bearer ' + tok } : {}) } }, r); return r; };
  return { db, mails, call, app };
}

// Evrak yükleme yardımcısı (PDF içerikli küçük dosya, isteğe bağlı çok parçalı)
async function evrakYukle(call, tur, boyut = 2000, ad = 'belge.pdf', bas = '%PDF-1.7\n') {
  const buf = Buffer.alloc(boyut, 65); Buffer.from(bas, 'latin1').copy(buf);
  const b = await call('POST', '/api/belge', { body: { islem: 'baslat', ad, tur, boyut } });
  if (b.statusCode !== 200) return b;
  const { id, anahtar, parcaBoyut } = b.body;
  for (let i = 0; i * parcaBoyut < boyut; i++) {
    const r = await call('POST', '/api/belge', { body: { islem: 'parca', id, anahtar, i, veri: buf.subarray(i * parcaBoyut, (i + 1) * parcaBoyut).toString('base64') } });
    if (r.statusCode !== 200) return r;
  }
  const s = await call('POST', '/api/belge', { body: { islem: 'bitir', id, anahtar } });
  return s.statusCode === 200 ? { statusCode: 200, body: { id, anahtar } } : s;
}
const TAM = { vergiDairesi: 'Malatya VD', adres: 'Organize Sanayi Bölgesi 3. Cadde No:12', merkezIl: 'Malatya', telefon: '05320000000' };
const TALEP = { tip: 'prefabrik', oda: '2+1', m2: 80, arazi: 'imarli', il: 'Malatya', butce: '500000-1000000', teslim: 'anahtar', ad: 'Ali Veli', eposta: 'ali@ornek.com', telefon: '0532 111 22 33', riza: true, kapsam: ['anahtar-teslim'] };

// Firma e-postası artık panele yönlendirir; hızlı fiyat bağlantısını (t, f) veritabanından kur
async function davetLink(db, slug) {
  const tl = db.dump('talepler/').filter(([k]) => k.split('/').length === 2).map(([k, v]) => ({ id: k.split('/')[1], ...v })).sort((a, b) => (b.olusturma?.ms || 0) - (a.olusturma?.ms || 0) || 0);
  for (const t of tl.reverse()) { const dv = db.v.get(`talepler/${t.id}/davetler/${slug}`); if (dv) return [null, `${t.id}.${t.token}`, `${slug}.${dv.kod}`]; }
  return null;
}

test('teklif süresi: varsayılan 72 saat, firma e-postası da 72 saat der', async () => {
  const { db, mails, call } = kur({ saat: undefined });
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['*'], panelEpostalari: ['satis@kardesler.com'], abonelik: { durum: 'aktif' } });
  const t0 = zaman.simdi();
  const r = await call('POST', '/api/teklif', { body: TALEP });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  const [, t] = db.dump('talepler/').find(([k]) => k.split('/').length === 2);
  assert.equal(t.sonTarih.toMillis() - t0, 72 * 3600000, 'son teklif zamanı talepten 72 saat sonra');
  const fm = mails.find((m) => m.to === 'satis@kardesler.com');
  assert.ok(fm && fm.html.includes('72 saat') && !fm.html.includes('48 saat'), 'firma e-postası 72 saat yazmalı');
});

test('teklif: talep isimsiz gider, fiyat veren firmaya müşteri bilgisi açılır', async () => {
  const { db, mails, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['*'], panelEpostalari: ['satis@kardesler.com'], abonelik: { durum: 'aktif' } });
  await db.collection('firmalar').doc('pramo').set({ aktif: true, eposta: 'info@pramo.com', tipler: ['prefabrik'], iller: ['Kocaeli'], abonelik: { durum: 'aktif' } });
  const r = await call('POST', '/api/teklif', { body: TALEP });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  assert.equal(r.body.firmaSayisi, 1, 'il filtresi: sadece tüm Türkiye\'ye hizmet veren firma');
  const firmaMail = mails.find((m) => m.to === 'satis@kardesler.com');
  assert.ok(firmaMail, 'firmaya e-posta gitmeli');
  assert.ok(!firmaMail.html.includes('0532') && !firmaMail.html.includes('Ali Veli') && !firmaMail.html.includes('ali@ornek.com'), 'firma e-postasında müşteri bilgisi olmamalı');
  assert.ok(mails.some((m) => m.to === 'ali@ornek.com'), 'müşteriye onay e-postası');
  assert.ok(firmaMail.html.includes('/firma-paneli/#talepler') && firmaMail.html.includes('48 saat'), 'firma e-postası panele ve 48 saate yönlendirir');
  const link = await davetLink(db, 'kardesler');
  assert.ok(link, 'bağlantı bulunmalı');
  const [t, f] = [link[1], link[2]];
  const g = await call('GET', '/api/talep', { query: { t, f } });
  assert.equal(g.statusCode, 200); assert.equal(g.body.musteri, undefined); assert.equal(g.body.il, 'Malatya'); assert.equal(g.body.ad, undefined);
  const k = await call('POST', '/api/teklif-ver', { body: { t, f, fiyat: '590000', dahil: ['nakliye', 'kotu'] } });
  assert.equal(k.statusCode, 200, JSON.stringify(k.body));
  // Müşteri bilgisi fiyat verince değil, müşteri "İlgileniyorum" deyince açılır
  assert.equal(k.body.musteri.gizli, true); assert.equal(k.body.musteri.telefon, ''); assert.match(k.body.musteri.ad, /İlgileniyorum/);
  assert.ok(!mails.some((m) => m.to === 'satis@kardesler.com' && m.html.includes('0532 111 22 33')), 'fiyat verince firmaya telefon gitmemeli');
  const yeniTk = mails.find((m) => m.to === 'ali@ornek.com' && m.subject.includes('Kardeşler'));
  assert.ok(yeniTk, 'müşteriye yeni teklif bildirimi');
  for (const c of ['ilgi', 'fiyat', 'detay']) assert.ok(yeniTk.html.includes(`&amp;cevap=${c}`) || yeniTk.html.includes(`&cevap=${c}`), `e-postada ${c} düğmesi`);
  assert.ok(yeniTk.html.includes('İlgileniyorum') && yeniTk.html.includes('Fiyat yüksek') && yeniTk.html.includes('Detay istiyorum'));
  const g2 = await call('GET', '/api/talep', { query: { t, f } });
  assert.equal(g2.body.verildi, true); assert.equal(g2.body.musteri, undefined);
  const kotu = await call('GET', '/api/talep', { query: { t: t.split('.')[0] + '.yanlis', f } });
  assert.equal(kotu.statusCode, 404);
  // Firma paneli aynı talebi görür (iletişim kilitli)
  const p = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(p.statusCode, 200, JSON.stringify(p.body));
  assert.equal(p.body.talepler.length, 1); assert.equal(p.body.talepler[0].teklif.fiyat, 590000); assert.equal(p.body.talepler[0].musteri, undefined);
  // Müşteri "İlgileniyorum" der: firmaya iletişim bilgisi e-postayla gider, panelde açılır; yöneticiye bildirim
  const talepId = t.split('.')[0];
  const sahipKod = db.v.get(`talepler/${talepId}`).sahipKod;
  const ilgi = await call('POST', '/api/teklif-karar', { body: { talep: talepId, firma: 'kardesler', karar: 'ilgi', k: `${talepId}.${sahipKod}`, not: 'Akşam arayın' } });
  assert.equal(ilgi.statusCode, 200, JSON.stringify(ilgi.body));
  assert.ok(mails.some((m) => m.to === 'satis@kardesler.com' && m.subject.startsWith('Müşteri teklifinizle ilgileniyor') && m.html.includes('0532 111 22 33') && m.html.includes('Akşam arayın')), 'ilgi sonrası firmaya iletişim');
  assert.ok(mails.some((m) => m.to === 'info@mitraajans.com' && m.subject.startsWith('Müşteri ilgileniyor')), 'yöneticiye bildirim');
  const p2 = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(p2.body.talepler[0].musteri.telefon, '0532 111 22 33'); assert.equal(p2.body.talepler[0].teklif.karar, 'ilgi');
  assert.equal((await call('GET', '/api/talep', { query: { t, f } })).body.musteri.ad, 'Ali Veli');
  // Kullanıcı hesabında teklif görünür (doğrulanmış e-posta ile eşleşme)
  const h = await call('GET', '/api/hesap', { tok: 'tok-user' });
  assert.equal(h.body.talepler.length, 1); assert.equal(h.body.talepler[0].teklifler[0].fiyat, 590000);
  assert.deepEqual(h.body.talepler[0].teklifler[0].dahil, ['Nakliye']);
  // Süre dolunca özet
  zaman.ileri(49 * 3600000);
  const n = await teklifOzetleri({ db, mail: async (to, s, html) => mails.push({ to, subject: s, html }), ayar: () => ({ site: 'https://x', admin: 'info@mitraajans.com' }), FieldValue, Timestamp, FIRMS });
  assert.equal(n, 1);
  assert.ok(mails.some((m) => m.to === 'ali@ornek.com' && m.subject.startsWith('1 teklif geldi')));
  const k2 = await call('POST', '/api/teklif-ver', { body: { t, f, fiyat: '580000' } });
  assert.equal(k2.statusCode, 409, 'süresi dolan talebe teklif verilemez');
});

test('teklif: zorunlu alanlar, rıza ve bot tuzağı', async () => {
  const { call, db } = kur();
  assert.equal((await call('POST', '/api/teklif', { body: { ...TALEP, telefon: '12' } })).statusCode, 400);
  assert.equal((await call('POST', '/api/teklif', { body: { ...TALEP, riza: false } })).statusCode, 400);
  const bot = await call('POST', '/api/teklif', { body: { ...TALEP, website: 'x' } });
  assert.equal(bot.statusCode, 200); assert.equal(db.dump('talepler/').length, 0);
});

test('firma talebi reddedebilir, sonra fiyat veremez', async () => {
  const { db, mails, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const m = mails.find((x) => x.to === 'satis@kardesler.com'); assert.ok(m); const l = await davetLink(db, 'kardesler');
  assert.equal((await call('POST', '/api/teklif-red', { body: { t: l[1], f: l[2] } })).statusCode, 200);
  assert.equal((await call('POST', '/api/teklif-ver', { body: { t: l[1], f: l[2], fiyat: 500000 } })).statusCode, 409);
});

test('müşteri e-postadaki bağlantıyla hesap açmadan teklifleri görür ve firmaya soru sorar', async () => {
  const { db, call, mails } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const [tid, td] = db.dump('talepler/').filter(([k]) => k.split('/').length === 2)[0]; const id = tid.split('/')[1];
  const k = `${id}.${td.sahipKod}`;
  assert.equal((await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: id, fiyat: '650.000', kdvDahil: true } })).statusCode, 200);
  const tm = mails.find((m) => m.subject.includes('teklif'));
  assert.ok(tm && tm.html.includes(`/hesabim/?bagla=${k}`) && tm.html.includes('soru'), 'teklif e-postasında girişsiz bağlantı var');
  const g = await call('POST', '/api/talebim', { body: { k } });
  assert.equal(g.statusCode, 200); assert.equal(g.body.talep.teklifler.length, 1); assert.equal(g.body.talep.teklifler[0].fiyat, 650000);
  assert.equal((await call('POST', '/api/talebim', { body: { k: `${id}.yanlis` } })).statusCode, 404, 'yanlış anahtar reddedilir');
  assert.equal((await call('POST', '/api/mesaj', { body: { k: `${id}.yanlis`, talep: id, firma: 'kardesler', metin: 'Nakliye dahil mi?' } })).statusCode, 401, 'yanlış anahtarla mesaj atılamaz');
  const once = mails.length;
  const ms = await call('POST', '/api/mesaj', { body: { k, talep: id, firma: 'kardesler', metin: 'Fiyata nakliye ve montaj dahil mi?' } });
  assert.equal(ms.statusCode, 200, JSON.stringify(ms.body));
  assert.ok(mails.slice(once).some((m) => m.to === 'satis@kardesler.com'), 'soru firmaya e-postayla gider');
  const g2 = await call('POST', '/api/talebim', { body: { k } });
  assert.equal(g2.body.talep.teklifler[0].mesajlar.at(-1).metin, 'Fiyata nakliye ve montaj dahil mi?');
  // Firma yanıtlar, müşteriye e-posta gider
  const once2 = mails.length;
  assert.equal((await call('POST', '/api/firma/mesaj', { tok: 'tok-firma', body: { talep: id, metin: 'Nakliye dahil, montaj dahil.' } })).statusCode, 200);
  assert.ok(mails.slice(once2).some((m) => m.to === TALEP.eposta && m.html.includes(`bagla=${k}`)), 'firma yanıtı müşteriye bağlantıyla gider');
});

test('müşteri teklifi kabul eder, ilgilenmiyorum der ve geri alır; firmalar bilgilendirilir', async () => {
  const { db, call, mails } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
  await db.collection('firmalar').doc('pramo').set({ aktif: true, eposta: 'info@pramo.com', tipler: ['prefabrik'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const [tid, td] = db.dump('talepler/').filter(([k]) => k.split('/').length === 2)[0]; const id = tid.split('/')[1];
  const k = `${id}.${td.sahipKod}`;
  assert.equal((await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: id, fiyat: '650.000', kdvDahil: true } })).statusCode, 200);
  await db.collection('talepler').doc(id).collection('teklifler').doc('pramo').set({ firma: 'pramo', fiyat: 700000, kdvDahil: true });
  assert.equal((await call('POST', '/api/teklif-karar', { body: { k: `${id}.yanlis`, talep: id, firma: 'kardesler', karar: 'kabul' } })).statusCode, 401, 'yanlış anahtarla karar verilemez');
  assert.equal((await call('POST', '/api/teklif-karar', { body: { k, talep: id, firma: 'yok', karar: 'kabul' } })).statusCode, 404);
  let once = mails.length;
  const r = await call('POST', '/api/teklif-karar', { body: { k, talep: id, firma: 'kardesler', karar: 'kabul', not: 'Hafta içi 18:00 sonrası arayabilirsiniz.' } });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  const yeni = mails.slice(once);
  const fm = yeni.find((m) => m.to === 'satis@kardesler.com'); assert.ok(fm && fm.html.includes(TALEP.telefon) && fm.html.includes('18:00'), 'kabul edilen firmaya müşteri iletişimi ve not gider');
  assert.ok(yeni.some((m) => m.to === TALEP.eposta && m.html.includes(`bagla=${k}`)), 'müşteriye onay e-postası gider');
  const pm = yeni.find((m) => m.to === 'info@pramo.com'); assert.ok(pm && !pm.html.includes('650') && !pm.html.includes('Kardeşler'), 'diğer firmaya kazanan ve fiyat söylenmeden bilgi gider');
  assert.equal((await call('POST', '/api/teklif-karar', { body: { k, talep: id, firma: 'pramo', karar: 'kabul' } })).statusCode, 409, 'aynı anda tek teklif seçilir');
  const g = await call('POST', '/api/talebim', { body: { k } });
  assert.equal(g.body.talep.secilenFirma, 'kardesler'); assert.equal(g.body.talep.teklifler.find((x) => x.firmaSlug === 'kardesler').karar, 'kabul');
  const fp = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(fp.body.talepler.find((x) => x.id === id).teklif.karar, 'kabul', 'firma panelinde kabul görünür');
  // Geri al: seçim kalkar, firmaya haber gider
  once = mails.length;
  assert.equal((await call('POST', '/api/teklif-karar', { body: { k, talep: id, firma: 'kardesler', karar: 'geri' } })).statusCode, 200);
  assert.ok(mails.slice(once).some((m) => m.to === 'satis@kardesler.com' && m.subject.includes('geri aldı')));
  assert.equal((await call('POST', '/api/talebim', { body: { k } })).body.talep.secilenFirma, '');
  // İlgilenmiyorum: neden firmaya iletilir
  once = mails.length;
  assert.equal((await call('POST', '/api/teklif-karar', { body: { k, talep: id, firma: 'kardesler', karar: 'red', neden: 'fiyat' } })).statusCode, 200);
  assert.ok(mails.slice(once).some((m) => m.to === 'satis@kardesler.com' && m.html.includes('Fiyat bütçesinin üzerinde')));
  const fp2 = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  const tk2 = fp2.body.talepler.find((x) => x.id === id).teklif; assert.equal(tk2.karar, 'red'); assert.equal(tk2.kararNeden, 'Fiyat bütçesinin üzerinde');
  // Başka hesap karar veremez
  assert.equal((await call('POST', '/api/teklif-karar', { tok: 'tok-firma', body: { talep: id, firma: 'kardesler', karar: 'kabul' } })).statusCode, 404);
});

test('özetten 7 gün sonra tek seferlik takip e-postası: seçimsiz, seçimli ve atlanan durumlar', async () => {
  const GUN = 86400000;
  const kurTalep = async (secim) => {
    const { db, call, mails } = kur();
    await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
    await call('POST', '/api/teklif', { body: TALEP });
    const [tid, td] = db.dump('talepler/').filter(([k]) => k.split('/').length === 2)[0]; const id = tid.split('/')[1];
    assert.equal((await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: id, fiyat: '650.000', kdvDahil: true } })).statusCode, 200);
    if (secim) assert.equal((await call('POST', '/api/teklif-karar', { body: { k: `${id}.${td.sahipKod}`, talep: id, firma: 'kardesler', karar: secim } })).statusCode, 200);
    zaman.ileri(49 * 3600000);
    const o = { db, mail: async (to, s2, html) => mails.push({ to, subject: s2, html }), ayar: () => ({ site: 'https://x', admin: 'info@mitraajans.com' }), FieldValue, Timestamp, FIRMS };
    assert.equal(await teklifOzetleri(o), 1);
    return { db, call, mails, o, id, kod: td.sahipKod };
  };
  // Seçim yok: 6. günde gitmez, 7. günde bir kez gider
  let x = await kurTalep('');
  zaman.ileri(6 * GUN); assert.equal(await teklifTakipleri(x.o), 0, '7 gün dolmadan gitmez');
  zaman.ileri(1.5 * GUN); let once = x.mails.length;
  assert.equal(await teklifTakipleri(x.o), 1);
  const m = x.mails.slice(once).find((y) => y.to === TALEP.eposta);
  assert.ok(m && m.subject.startsWith('Teklifleri inceleyebildiniz mi') && m.html.replace(/&amp;/g, "&").includes(`bagla=${x.id}.${x.kod}&tk=kardesler`) && m.html.includes('mod=surec'));
  assert.equal(await teklifTakipleri(x.o), 0, 'ikinci kez gitmez');
  // Seçim var: firmaya özel metin
  x = await kurTalep('kabul');
  zaman.ileri(7.5 * GUN); once = x.mails.length;
  assert.equal(await teklifTakipleri(x.o), 1);
  assert.ok(x.mails.slice(once).some((y) => y.to === TALEP.eposta && y.subject.includes('görüşmeniz nasıl gidiyor') && y.html.includes('yorum-yaz')));
  // Tüm teklifleri reddetti: gitmez
  x = await kurTalep('red');
  zaman.ileri(7.5 * GUN); assert.equal(await teklifTakipleri(x.o), 0);
  // Süreç yönetimi istedi: gitmez
  x = await kurTalep('');
  await x.db.collection('talepler').doc('surec1').set({ mod: 'surec', eposta: TALEP.eposta, durum: 'surec' });
  zaman.ileri(7.5 * GUN); assert.equal(await teklifTakipleri(x.o), 0);
  // 14 günü geçen eski talepler toplu gönderimde yakalanmaz
  x = await kurTalep('');
  zaman.ileri(15 * GUN); assert.equal(await teklifTakipleri(x.o), 0);
});

test('teklif gelmeyen talep: teklif gelene kadar süre 3 günde bir uzar, bilgi yalnızca ilk seferde gider, teklif gelince özet gider', async () => {
  const { db, call, mails } = kur();
  await call('POST', '/api/teklif', { body: TALEP });
  const id = db.dump('talepler/').filter(([k]) => k.split('/').length === 2)[0][0].split('/')[1];
  const o = { db, mail: async (to, s2, html) => mails.push({ to, subject: s2, html }), ayar: () => ({ site: 'https://x', admin: 'info@mitraajans.com' }), FieldValue, Timestamp, FIRMS };
  const veri = async () => (await db.collection('talepler').doc(id).get()).data();
  zaman.ileri(73 * 3600000);
  let once = mails.length;
  assert.equal(await teklifOzetleri(o), 0, 'özet gitmez, süre uzar');
  let d = await veri();
  assert.equal(d.durum, 'acik'); assert.equal(d.otoUzatma, 1);
  assert.ok(d.sonTarih.toMillis() > zaman.simdi() + 71 * 3600000 && d.sonTarih.toMillis() <= zaman.simdi() + 72 * 3600000);
  const bilgi = mails.slice(once).filter((m) => m.to === TALEP.eposta);
  assert.equal(bilgi.length, 1); assert.ok(bilgi[0].subject.includes('3 gün uzatıldı') && bilgi[0].html.includes('henüz fiyat gelmedi'));
  assert.equal(await teklifOzetleri(o), 0, 'süre dolmadan tekrar işlenmez');
  zaman.ileri(73 * 3600000);
  once = mails.length;
  assert.equal(await teklifOzetleri(o), 0, 'yine teklif yok: tekrar uzar');
  d = await veri();
  assert.equal(d.durum, 'acik'); assert.equal(d.otoUzatma, 2);
  assert.equal(mails.slice(once).filter((m) => m.to === TALEP.eposta).length, 0, 'ikinci uzatmada müşteriye e-posta gitmez');
  await db.collection('talepler').doc(id).collection('teklifler').doc('pramo').set({ firma: 'pramo', fiyat: 700000, kdvDahil: true, zaman: FieldValue.serverTimestamp() });
  zaman.ileri(73 * 3600000);
  assert.equal(await teklifOzetleri(o), 1, 'teklif gelince süre dolduğunda özet gider');
  d = await veri();
  assert.equal(d.durum, 'gonderildi');
  assert.ok(mails.slice(once).some((m) => m.to === TALEP.eposta && m.subject.startsWith('1 teklif geldi')));
});

test('sessizce yeniden açılan talep: yeni teklif yoksa ikinci özet gitmez, yeni teklif varsa gider', async () => {
  const { db, call, mails } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const id = db.dump('talepler/').filter(([k]) => k.split('/').length === 2)[0][0].split('/')[1];
  assert.equal((await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: id, fiyat: '650.000', kdvDahil: true } })).statusCode, 200);
  zaman.ileri(49 * 3600000);
  const o = { db, mail: async (to, s2, html) => mails.push({ to, subject: s2, html }), ayar: () => ({ site: 'https://x', admin: 'info@mitraajans.com' }), FieldValue, Timestamp, FIRMS };
  assert.equal(await teklifOzetleri(o), 1);
  const musteri = () => mails.filter((m) => m.to === TALEP.eposta && m.subject.includes('teklif geldi')).length;
  assert.equal(musteri(), 1);
  // Yönetim süreyi uzatır: müşteriye e-posta gitmez, talep açılır
  let once = mails.length;
  const r = await call('POST', '/api/yonetim/talep-sure', { tok: 'tok-admin', body: { talep: id, sonTarih: zaman.simdi() + 5 * 86400000 } });
  assert.equal(r.statusCode, 200); assert.equal(r.body.yenidenAcildi, true); assert.equal(mails.length, once);
  // Yeni teklif gelmeden süre dolar: özet tekrar gitmez
  zaman.ileri(6 * 86400000);
  assert.equal(await teklifOzetleri(o), 0); assert.equal(musteri(), 1);
  assert.equal(db.collection('talepler').doc(id)._veri?.durum ?? (await db.collection('talepler').doc(id).get()).data().durum, 'gonderildi');
  // Yeniden açılır, bu kez yeni teklif gelir: güncel özet gider
  await call('POST', '/api/yonetim/talep-sure', { tok: 'tok-admin', body: { talep: id, sonTarih: zaman.simdi() + 5 * 86400000 } });
  await db.collection('talepler').doc(id).collection('teklifler').doc('pramo').set({ firma: 'pramo', fiyat: 700000, kdvDahil: true, zaman: FieldValue.serverTimestamp() });
  zaman.ileri(6 * 86400000);
  assert.equal(await teklifOzetleri(o), 1); assert.equal(musteri(), 2);
});

test('firma paneli: müşteri mesajı okunmadı görünür, açınca okunur, yönetici bakınca değişmez', async () => {
  const { db, call, mails } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const [tid, td] = db.dump('talepler/').filter(([k]) => k.split('/').length === 2)[0]; const id = tid.split('/')[1]; const k = `${id}.${td.sahipKod}`;
  assert.equal((await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: id, fiyat: '650.000', kdvDahil: true } })).statusCode, 200);
  const once = mails.length;
  assert.equal((await call('POST', '/api/mesaj', { body: { k, talep: id, firma: 'kardesler', metin: 'Nakliye dahil mi?' } })).statusCode, 200);
  const fm = mails.slice(once).find((m) => m.to === 'satis@kardesler.com'); assert.ok(fm && fm.html.includes(`firma-paneli/?mesaj=${id}#mesajlar`), 'e-posta doğrudan konuşmayı açar');
  const oz = async (q) => (await call('GET', '/api/firma/ozet', q)).body.talepler.find((x) => x.id === id);
  assert.equal((await oz({ tok: 'tok-firma' })).okunmadi, true);
  // Yönetici firma gibi bakarsa okundu sayılmaz
  assert.equal((await call('POST', '/api/firma/mesaj-okundu', { tok: 'tok-admin', query: { firma: 'kardesler' }, body: { talep: id } })).body.atlandi, true);
  assert.equal((await oz({ tok: 'tok-firma' })).okunmadi, true);
  assert.equal((await call('POST', '/api/firma/mesaj-okundu', { tok: 'tok-firma', body: { talep: id } })).statusCode, 200);
  assert.equal((await oz({ tok: 'tok-firma' })).okunmadi, false);
  // Yeni müşteri mesajı tekrar okunmadı yapar; firma yanıtlayınca okunmuş sayılır
  await call('POST', '/api/mesaj', { body: { k, talep: id, firma: 'kardesler', metin: 'Bir de ödeme planı?' } });
  assert.equal((await oz({ tok: 'tok-firma' })).okunmadi, true);
  assert.equal((await call('POST', '/api/firma/mesaj', { tok: 'tok-firma', body: { talep: id, metin: 'Evet, nakliye dahil; 3 taksit yapabiliriz.' } })).statusCode, 200);
  assert.equal((await oz({ tok: 'tok-firma' })).okunmadi, false);
});

test('firma sayaçları: ilgilenmiyorum iki kez basılsa da bir kez sayılır, liste davetinde yanıt verirse talep de sayılır', async () => {
  const { db, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const tid = db.dump('talepler/').filter(([k]) => k.split('/').length === 2)[0][0].split('/')[1];
  const dv = await db.collection('talepler').doc(tid).collection('davetler').doc('kardesler').get();
  assert.equal(dv.data().tur, 'uye');
  assert.equal((await call('POST', '/api/firma/red', { tok: 'tok-firma', body: { talep: tid } })).statusCode, 200);
  assert.equal((await call('POST', '/api/firma/red', { tok: 'tok-firma', body: { talep: tid } })).statusCode, 200);
  await new Promise((r) => setTimeout(r, 5));
  let f = (await db.collection('firmalar').doc('kardesler').get()).data();
  assert.equal(f.istTalep, 1); assert.equal(f.istRed, 1, 'ikinci tıklama sayılmaz');
  // Üye olmadan önce liste davetiyle gelmiş talebe panelden "ilgilenmiyorum": gelen talep de sayılır
  await call('POST', '/api/teklif', { body: { ...TALEP, eposta: 'veli@ornek.com', telefon: '0533 222 33 44' } });
  const t2 = db.dump('talepler/').filter(([k]) => k.split('/').length === 2).map(([k]) => k.split('/')[1]).find((x) => x !== tid);
  await db.collection('talepler').doc(t2).collection('davetler').doc('kardesler').set({ tur: 'liste', sayildi: false }, { merge: true });
  const once = (await db.collection('firmalar').doc('kardesler').get()).data().istTalep;
  assert.equal((await call('POST', '/api/firma/red', { tok: 'tok-firma', body: { talep: t2 } })).statusCode, 200);
  await new Promise((r) => setTimeout(r, 5));
  f = (await db.collection('firmalar').doc('kardesler').get()).data();
  assert.equal(f.istTalep, once + 1); assert.equal(f.istRed, 2);
  // Fikrini değiştiren firma panelden yine de fiyat verebilir; red sayısı geri alınır
  const fv = await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: t2, fiyat: '750.000' } });
  assert.equal(fv.statusCode, 200, JSON.stringify(fv.body));
  await new Promise((r) => setTimeout(r, 5));
  f = (await db.collection('firmalar').doc('kardesler').get()).data();
  assert.equal(f.istRed, 1); assert.equal(f.istTeklif, 1); assert.equal(f.istTalep, once + 1, 'teklif verince talep ikinci kez sayılmaz');
  // Yeniden hesaplama aynı sonucu verir
  await call('POST', '/api/yonetim/istatistik', { tok: 'tok-admin', body: {} });
  const g = (await db.collection('firmalar').doc('kardesler').get()).data();
  assert.equal(g.istRed, 1); assert.equal(g.istTeklif, 1); assert.ok(g.istTalep >= g.istRed && g.istTalep >= (g.istTeklif || 0), 'gelen talep, red ve tekliften az olamaz');
});

test('süreç yönetimi talebi sipariş açar, yönetim aşama günceller, kullanıcı görür', async () => {
  const { db, mails, call } = kur();
  const r = await call('POST', '/api/teklif', { body: { ...TALEP, mod: 'surec', model: 'kardesler/k82' }, tok: 'tok-user' });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body)); assert.ok(r.body.siparis);
  assert.ok(mails.some((x) => x.subject.startsWith('Süreç yönetimi talebi')));
  const y = await call('POST', '/api/yonetim/siparis', { tok: 'tok-admin', body: { id: r.body.siparis, asama: 3, firma: 'kardesler', not: 'Üretime başlandı', belgeUrl: 'https://drive.example/sozlesme.pdf', belgeAd: 'Sözleşme' } });
  assert.equal(y.statusCode, 200, JSON.stringify(y.body));
  assert.ok(mails.some((x) => x.to === 'ali@ornek.com' && x.subject.includes('Üretim')));
  const h = await call('GET', '/api/hesap', { tok: 'tok-user' });
  assert.equal(h.body.siparisler.length, 1); assert.equal(h.body.siparisler[0].asama, 3); assert.equal(h.body.siparisler[0].firma, 'Kardeşler');
  assert.equal(h.body.siparisler[0].belgeler[0].ad, 'Sözleşme'); assert.equal(h.body.talepler.length, 0);
  const mm = await call('POST', '/api/siparis-mesaj', { tok: 'tok-user', body: { siparis: r.body.siparis, metin: 'Montaj ne zaman?' } });
  assert.equal(mm.statusCode, 200);
  assert.equal((await call('POST', '/api/yonetim/siparis', { tok: 'tok-user', body: { id: r.body.siparis, asama: 6 } })).statusCode, 403);
});

test('roller: yönetici, firma, doğrulanmamış e-posta', async () => {
  const { db, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'] });
  assert.equal((await call('GET', '/api/ben')).statusCode, 401);
  assert.equal((await call('GET', '/api/ben', { tok: 'yanlis' })).statusCode, 401);
  assert.equal((await call('GET', '/api/ben', { tok: 'tok-admin' })).body.rol, 'admin');
  const f = await call('GET', '/api/ben', { tok: 'tok-firma' }); assert.equal(f.body.rol, 'firma'); assert.equal(f.body.firma, 'kardesler');
  assert.equal((await call('GET', '/api/ben', { tok: 'tok-dogrulanmamis' })).body.rol, 'kullanici');
  assert.equal((await call('GET', '/api/firma/ozet', { tok: 'tok-dogrulanmamis' })).statusCode, 403);
  assert.equal((await call('GET', '/api/yonetim/ozet', { tok: 'tok-firma' })).statusCode, 403);
  const y = await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' }); assert.equal(y.statusCode, 200, JSON.stringify(y.body));
});

test('firma ürün değişikliği onaydan sonra katalogda; başka firmanın modeline dokunamaz', async () => {
  const { db, mails, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], eposta: 'satis@kardesler.com' });
  assert.equal((await call('POST', '/api/firma/urun', { tok: 'tok-firma', body: { tur: 'guncelle', modelId: 'pramo/p78', veri: { fiyat: 1 } } })).statusCode, 404);
  const u = await call('POST', '/api/firma/urun', { tok: 'tok-firma', body: { tur: 'guncelle', modelId: 'kardesler/k82', veri: { fiyat: 650000, gorseller: ['https://k.example/a.jpg', 'javascript:alert(1)', 'http://k.example/b.jpg'] } } });
  assert.equal(u.statusCode, 200, JSON.stringify(u.body));
  assert.equal((await call('GET', '/api/katalog')).body.kayitlar.filter((x) => !x.uye).length, 0, 'onaysız yayına girmez');
  const o = await call('POST', '/api/yonetim/degisiklik', { tok: 'tok-admin', body: { id: u.body.id, karar: 'onay' } });
  assert.equal(o.statusCode, 200, JSON.stringify(o.body));
  const k = (await call('GET', '/api/katalog')).body.kayitlar.filter((x) => !x.uye);
  assert.equal(k.length, 1); assert.equal(k[0].fiyat, 650000); assert.deepEqual(k[0].gorseller, ['https://k.example/a.jpg']);
  assert.ok(mails.some((m) => m.to === 'satis@kardesler.com' && m.subject === 'Değişikliğiniz yayında'));
  assert.equal((await call('POST', '/api/yonetim/degisiklik', { tok: 'tok-admin', body: { id: u.body.id, karar: 'onay' } })).statusCode, 409);
  assert.equal((await call('POST', '/api/firma/urun', { tok: 'tok-firma', body: { tur: 'yeni', veri: { ad: 'Fotoğrafsız', tip: 'prefabrik' } } })).statusCode, 400, 'yeni üründe fotoğraf zorunlu');
  const yeni = await call('POST', '/api/firma/urun', { tok: 'tok-firma', body: { tur: 'yeni', veri: { ad: 'Yeni 120 m²', tip: 'prefabrik', m2: 120, kat: 2, nakliye: 'dahil', aciklama: 'Çift katlı, 4+1', fiyat: 900000, gorseller: ['https://k.example/y.jpg'] } } });
  await call('POST', '/api/yonetim/degisiklik', { tok: 'tok-admin', body: { id: yeni.body.id, karar: 'onay' } });
  const k2 = (await call('GET', '/api/katalog')).body.kayitlar;
  assert.ok(k2.some((x) => x.yeni && x.ad === 'Yeni 120 m²' && x.id.startsWith('kardesler/') && x.kat === 2 && x.nakliye === 'dahil' && x.aciklama === 'Çift katlı, 4+1'));
  const oz = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(oz.body.modeller.find((m) => m.id === 'kardesler/k82').fiyat, 650000);
  assert.ok(oz.body.modeller.some((m) => m.ad === 'Yeni 120 m²'));
});

test('firma geri bildirimi ve yönetim yanıtı', async () => {
  const { db, mails, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'] });
  assert.equal((await call('POST', '/api/firma/geri-bildirim', { tok: 'tok-firma', body: { tur: 'hata', konu: '', mesaj: 'x' } })).statusCode, 400);
  const g = await call('POST', '/api/firma/geri-bildirim', { tok: 'tok-firma', body: { tur: 'hata', konu: 'Fotoğraf yüklenmiyor', mesaj: 'Panelde <b>hata</b> alıyorum' } });
  assert.equal(g.statusCode, 200);
  const adm = mails.find((m) => m.subject.includes('Firma geri bildirimi'));
  assert.ok(adm && adm.html.includes('&lt;b&gt;hata'), 'HTML kaçışı yapılmalı');
  await call('POST', '/api/yonetim/geri-bildirim', { tok: 'tok-admin', body: { id: g.body.id, metin: 'Düzelttik, tekrar dener misiniz?' } });
  const oz = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(oz.body.geriBildirimler[0].durum, 'cevaplandi'); assert.equal(oz.body.geriBildirimler[0].cevaplar[0].kim, 'yonetim');
  assert.ok(mails.some((m) => m.to === 'satis@kardesler.com' && m.subject.startsWith('Geri bildiriminize yanıt')));
  await call('POST', '/api/firma/geri-bildirim-yanit', { tok: 'tok-firma', body: { id: g.body.id, metin: 'Oldu, teşekkürler' } });
  const oz2 = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(oz2.body.geriBildirimler[0].cevaplar.length, 2);
});

test('firma başvurusu onayı firma hesabını açar', async () => {
  const { call, mails } = kur();
  const temel = { unvan: 'Örnek Yapı A.Ş.', marka: 'Örnek Prefabrik', vergiNo: '1234567890', yetkili: 'Ayşe', telefon: '05320000000', eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: 'Malatya, Elazığ' };
  const refsiz = await call('POST', '/api/firma-basvuru', { body: { ...temel, sozlesmeOnay: true, abonelikOnay: true } });
  assert.equal(refsiz.statusCode, 400, 'referanssız kayıt alınmaz');
  const onaysiz = await call('POST', '/api/firma-basvuru', { body: { ...temel, referanslar: 'Malatya Yeşilyurt 2025, 90 m² ev, Mehmet Bey 0532...' } });
  assert.equal(onaysiz.statusCode, 400, 'sözleşme ve 499 TL üyelik onayı zorunlu');
  const evraksiz = await call('POST', '/api/firma-basvuru', { body: { ...temel, ...TAM, referanslar: 'Malatya Yeşilyurt 2025, 90 m² ev, Mehmet Bey 0532...', sozlesmeOnay: true, abonelikOnay: true } });
  assert.equal(evraksiz.statusCode, 400, 'evraksız başvuru alınmaz'); assert.match(evraksiz.body.hata, /Vergi levha/);
  const v = await evrakYukle(call, 'vergi-levhasi'); const f = await evrakYukle(call, 'sicil-gazetesi', 2_000_000, 'gazete.pdf');
  assert.equal(v.statusCode, 200, JSON.stringify(v.body)); assert.equal(f.statusCode, 200, JSON.stringify(f.body));
  const b = await call('POST', '/api/firma-basvuru', { body: { ...temel, ...TAM, evrak: [v.body, f.body], referanslar: 'Malatya Yeşilyurt 2025, 90 m² ev, Mehmet Bey 0532...', sozlesmeOnay: true, abonelikOnay: true, reklam: ['ana', 'yan', 'liste', 'uydurma'] } });
  assert.equal(b.statusCode, 200, JSON.stringify(b.body));
  // Aynı evrak ikinci başvuruda kullanılamaz
  assert.equal((await call('POST', '/api/firma-basvuru', { body: { ...temel, ...TAM, evrak: [v.body, f.body], referanslar: 'Malatya Yeşilyurt 2025, 90 m² ev, Mehmet Bey 0532...', sozlesmeOnay: true, abonelikOnay: true } })).statusCode, 400);
  assert.ok(mails.some((m) => m.subject === 'Başvurunuz alındı' && m.html.includes('499 TL')));
  const oz = await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' });
  const id = oz.body.basvurular[0].id;
  assert.equal(oz.body.basvurular[0].sozlesme.abonelikTl, 499);
  assert.deepEqual(oz.body.basvurular[0].reklam, ['ikisi', 'liste'], 'ana+yan indirimli pakete dönüşür, geçersiz paket atılır');
  assert.ok(mails.some((m) => m.subject.startsWith('Firma başvurusu') && m.html.includes('Ana + yan banner') && m.html.includes('60.000')), 'yönetici e-postasında reklam isteği');
  assert.equal((await call('POST', '/api/yonetim/basvuru', { tok: 'tok-admin', body: { id, karar: 'onay', odemeLinki: 'http://kotu' } })).statusCode, 400);
  const o = await call('POST', '/api/yonetim/basvuru', { tok: 'tok-admin', body: { id, karar: 'onay', kurucu: false, odemeLinki: 'https://odeme.example/abc' } });
  assert.equal(o.body.slug, 'ornek-prefabrik');
  const ben = await call('GET', '/api/ben', { tok: 'tok-firma' });
  assert.equal(ben.body.firma, 'ornek-prefabrik');
  assert.ok(mails.some((m) => m.subject === 'Firma hesabınız açıldı' && m.html.includes('https://odeme.example/abc')), 'onay e-postasında ödeme bağlantısı');
  const rt = (await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' })).body.reklamTalepleri.filter((r) => r.firma === 'ornek-prefabrik').map((r) => r.paket).sort();
  assert.deepEqual(rt, ['ikisi', 'liste'], 'onayda reklam talepleri oluşur');
  const fp = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(fp.body.abonelik.durum, 'odeme-bekliyor'); assert.equal(fp.body.abonelik.odemeLinki, 'https://odeme.example/abc'); assert.equal(fp.body.abonelik.tutar, 499);
  // Yönetim ödemeyi işler, bağlantıyı yeniden gönderir
  const a = await call('POST', '/api/yonetim/firma', { tok: 'tok-admin', body: { slug: 'ornek-prefabrik', sadeceAbonelik: true, abonelik: { durum: 'aktif', sonOdeme: '2026-11-02', sonrakiOdeme: '2026-12-02', odemeLinki: 'https://odeme.example/dec', linkGonder: true } } });
  assert.equal(a.statusCode, 200, JSON.stringify(a.body));
  const fp2 = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(fp2.body.abonelik.durum, 'aktif'); assert.equal(fp2.body.abonelik.sonrakiOdeme, '2026-12-02');
  assert.equal(fp2.body.firma.aktif, true, 'sadece üyelik güncellemesi diğer alanlara dokunmaz');
  assert.ok(mails.some((m) => m.to === 'satis@kardesler.com' && m.html.includes('https://odeme.example/dec')));
});

test('banner doğrulaması ve yayın', async () => {
  const { call } = kur();
  assert.equal((await call('POST', '/api/yonetim/banner', { tok: 'tok-admin', body: { baslik: 'X', gorsel: 'http://kotu', link: '/' } })).statusCode, 400);
  assert.equal((await call('POST', '/api/yonetim/banner', { tok: 'tok-admin', body: { baslik: 'Kış kampanyası', gorsel: 'https://cdn.example/b.jpg', link: 'javascript:alert(1)' } })).statusCode, 400);
  assert.equal((await call('POST', '/api/yonetim/banner', { tok: 'tok-admin', body: { baslik: 'Kış kampanyası', metin: '%10 indirim', gorsel: 'https://cdn.example/b.jpg', link: '/firma/kardesler/' } })).statusCode, 200);
  const b = await call('GET', '/api/bannerlar'); assert.equal(b.body.bannerlar.length, 1); assert.equal(b.getHeader('Cache-Control'), 'public, max-age=300, s-maxage=600');
  assert.equal(b.body.bannerlar[0].konum, 'ana');
});

test('reklam alanları: ana ve yan en fazla 6, öne çıkan listeleme model ister', async () => {
  const { call } = kur();
  const ekle = (konum, i, ek = {}) => call('POST', '/api/yonetim/banner', { tok: 'tok-admin', body: { konum, baslik: `${konum} ${i}`, gorsel: 'https://cdn.example/b.jpg', link: '/', ...ek } });
  for (let i = 0; i < 6; i++) assert.equal((await ekle('ana', i)).statusCode, 200);
  assert.equal((await ekle('ana', 7)).statusCode, 409, '7. ana banner reddedilir');
  assert.equal((await ekle('ana', 8, { aktif: false })).statusCode, 200, 'pasif kayıt sınırı aşmaz');
  for (let i = 0; i < 6; i++) assert.equal((await ekle('yan', i)).statusCode, 200);
  assert.equal((await ekle('yan', 7)).statusCode, 409);
  assert.equal((await ekle('ana', 9, { bitis: '2020-01-01' })).statusCode, 409, 'süresi geçmiş kayıt sayılmaz ama yeni kayıt da sınırı aşamaz');
  assert.equal((await call('POST', '/api/yonetim/banner', { tok: 'tok-admin', body: { konum: 'liste', modelId: 'yok/yok' } })).statusCode, 400);
  assert.equal((await call('POST', '/api/yonetim/banner', { tok: 'tok-admin', body: { konum: 'liste', modelId: 'kardesler/k82' } })).statusCode, 200);
  const b = (await call('GET', '/api/bannerlar')).body.bannerlar;
  assert.equal(b.filter((x) => x.konum === 'ana').length, 6); assert.equal(b.filter((x) => x.konum === 'yan').length, 6);
  assert.deepEqual(b.filter((x) => x.konum === 'liste').map((x) => x.modelId), ['kardesler/k82']);
});

test('firma reklam talebi, ödeme bağlantısı ve sözleşmeye aykırılıkta yayından kaldırma', async () => {
  const { db, mails, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], eposta: 'satis@kardesler.com', iller: ['*'] });
  assert.equal((await call('POST', '/api/firma/reklam', { tok: 'tok-firma', body: { paket: 'bedava' } })).statusCode, 400);
  assert.equal((await call('POST', '/api/firma/reklam', { tok: 'tok-firma', body: { paket: 'liste', modelId: 'pramo/p78' } })).statusCode, 400, 'başka firmanın modeli öne çıkarılamaz');
  const r = await call('POST', '/api/firma/reklam', { tok: 'tok-firma', body: { paket: 'ikisi', not: 'Kasım kampanyası' } });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  assert.ok(mails.some((m) => m.to === 'info@mitraajans.com' && m.html.includes('45.000 TL')));
  const oz = await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' });
  assert.equal(oz.body.reklamTalepleri[0].fiyat, 45000);
  await call('POST', '/api/yonetim/reklam-talep', { tok: 'tok-admin', body: { id: r.body.id, durum: 'odeme-bekliyor', odemeLinki: 'https://odeme.example/r1', linkGonder: true } });
  assert.ok(mails.some((m) => m.to === 'satis@kardesler.com' && m.html.includes('https://odeme.example/r1')));
  const fp = await call('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(fp.body.reklamlar[0].durum, 'odeme-bekliyor'); assert.equal(fp.body.reklamlar[0].odemeLinki, 'https://odeme.example/r1');
  // Müşteri mağduriyeti: firma yayından kaldırılır, talep almaz
  await call('POST', '/api/yonetim/firma', { tok: 'tok-admin', body: { slug: 'kardesler', sadeceAbonelik: true, yayindanKaldir: true, neden: 'Müşteri şikâyeti' } });
  const k = (await call('GET', '/api/katalog')).body.kayitlar;
  assert.ok(k.some((x) => x.id === 'firma:kardesler' && x.gizli));
  assert.ok(!k.some((x) => x.id === 'uye:kardesler'), 'kaldırılan firma üye sayılmaz');
  const t = await call('POST', '/api/teklif', { body: TALEP });
  assert.equal(t.body.firmaSayisi, 0, 'kaldırılan firmaya talep gitmez');
});

test('favoriler hesaba birleşerek kaydedilir', async () => {
  const { call } = kur();
  await call('POST', '/api/favoriler', { tok: 'tok-user', body: { favoriler: ['a/b', 'c/d'] } });
  const r = await call('POST', '/api/favoriler', { tok: 'tok-user', body: { favoriler: ['c/d', 'e/f'] } });
  assert.deepEqual(r.body.favoriler, ['a/b', 'c/d', 'e/f']);
  const s = await call('POST', '/api/favoriler', { tok: 'tok-user', body: { favoriler: ['e/f'], degistir: true } });
  assert.deepEqual(s.body.favoriler, ['e/f']);
});

test('aylık fiyat kontrolü: aynı, değişmiş, ulaşılamayan', async () => {
  const { db, mails } = kur();
  const sayfalar = { 'https://k.example/82': '<p>Fiyat: 600.000 TL</p>', 'https://p.example/78': '<div>78 m² ev <b>549.900 ₺</b> KDV dahil, 95 m² 636.998 TL</div>' };
  const fetch = async (u) => { if (!sayfalar[u]) throw new Error('ağ'); return { ok: true, text: async () => sayfalar[u] }; };
  const r = await fiyatKontrolu({ db, mail: async (to, s, h) => mails.push({ to, subject: s, html: h }), ayar: () => ({ site: 'https://x', admin: 'info@mitraajans.com' }), FieldValue, MODELS, fetch });
  assert.deepEqual(r, { toplam: 3, ayni: 1, degismis: 1, erisilemedi: 1 });
  const d = db.dump('urunDegisiklikleri/');
  assert.equal(d.length, 1); assert.equal(d[0][1].veri.fiyat, 549900, 'en yakın aday önerilmeli');
  assert.ok(mails.some((m) => m.subject.startsWith('Aylık fiyat kontrolü')));
});

test('fiyat kontrolü: sayfada hiç fiyat yoksa değişiklik önerilmez', async () => {
  const { db, mails } = kur();
  const sayfalar = { 'https://k.example/82': '<p>Modellerimiz için arayın</p>', 'https://p.example/78': '<div>Instagram gönderileri yükleniyor…</div>' };
  const fetch = async (u) => { if (!sayfalar[u]) throw new Error('ağ'); return { ok: true, text: async () => sayfalar[u] }; };
  const r = await fiyatKontrolu({ db, mail: async (to, s, h) => mails.push({ to, subject: s, html: h }), ayar: () => ({ site: 'https://x', admin: 'info@mitraajans.com' }), FieldValue, MODELS, fetch });
  assert.equal(r.degismis, 0); assert.equal(r.erisilemedi, 3);
  assert.equal(db.dump('urunDegisiklikleri/').length, 0);
});

test('yönetim fiyat taraması: kayıt ve e-posta yok, dilim ve KDV bilgisi döner', async () => {
  const sayfalar = { 'https://k.example/82': '<p>Fiyat: 600.000 TL. Fiyatlara KDV dahil değildir.</p>', 'https://p.example/78': '<div>78 m² ev <b>549.900 ₺</b> KDV dahil, 95 m² 636.998 TL</div>' };
  const fetch = async (u) => { if (!sayfalar[u]) throw new Error('ağ'); return { ok: true, text: async () => sayfalar[u] }; };
  const { db, mails, call } = kur({ fetch });
  assert.equal((await call('POST', '/api/yonetim/fiyat-tara', { tok: 'tok-user', body: {} })).statusCode, 403);
  const r = await call('POST', '/api/yonetim/fiyat-tara', { tok: 'tok-admin', body: { bas: 0, adet: 60 } });
  assert.equal(r.statusCode, 200); assert.equal(r.body.satirlar.length, 3);
  const k = r.body.satirlar.find((x) => x.url === 'https://k.example/82');
  assert.equal(k.durum, 'ayni'); assert.equal(k.kdvSayfa, 'haric');
  assert.equal(r.body.satirlar.find((x) => x.url === 'https://p.example/78').durum, 'degismis');
  const dilim = await call('POST', '/api/yonetim/fiyat-tara', { tok: 'tok-admin', body: { bas: 0, adet: 1 } });
  assert.ok(dilim.body.satirlar.every((x) => x.url === dilim.body.satirlar[0].url));
  assert.equal(db.dump('urunDegisiklikleri/').length, 0); assert.equal(db.dump('fiyatKontrol/').length, 0); assert.equal(mails.length, 0);
});

test('yardımcılar', () => {
  assert.deepEqual(fiyatAdaylari(sayfaMetni('<span>Fiyat</span> <b>1.250.000</b> TL; telefon 0532 123 45 67; 2026 yılı')), [1250000]);
  assert.equal(katalogId('a/b'), 'a__b');
});


test('üye olmayan firmalar davet alır, ödeme yapmayan fiyat veremez, panelden fiyat + not', async () => {
  const { db, mails, call } = kur();
  // FIRMS'e e-posta ekle (sitelerinden alınmış adres)
  const F2 = [{ slug: 'kardesler', kisaAd: 'Kardeşler', il: 'Malatya', tipler: ['prefabrik'] }, { slug: 'pramo', kisaAd: 'Pramo', il: 'Kocaeli', tipler: ['prefabrik'], eposta: 'info@pramo.example' }];
  const { FakeDb: FD } = await import('./fakeDb.js');
  const db2 = new FD(); const mails2 = [];
  const app2 = createApp({ db: db2, FieldValue, Timestamp, FIRMS: F2, MODELS, saat: 48, simdi: zaman.simdi,
    auth: { verifyIdToken: async (t) => { if (!KULLANICI[t]) throw new Error('bad'); return KULLANICI[t]; } },
    mail: async (to, subject, html, o) => { mails2.push({ to, subject, html, o }); },
    ayar: () => ({ site: 'https://www.prefabrikteklif.com.tr', admin: 'info@mitraajans.com', yoneticiler: ['info@mitraajans.com'], placesKey: '' }) });
  const call2 = async (method, path, { body, query, tok } = {}) => { const r = res(); await app2.handle({ method, path, body, query: query || {}, headers: { 'x-forwarded-for': '9.9.9.' + Math.floor(Math.random() * 250), ...(tok ? { authorization: 'Bearer ' + tok } : {}) } }, r); return r; };
  // Kardeşler kayıtlı ama ödeme yapmamış; Pramo yalnızca listelenmiş
  await db2.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['*'], abonelik: { durum: 'odeme-bekliyor', odemeLinki: 'https://odeme.example/1' } });
  const r = await call2('POST', '/api/teklif', { body: TALEP });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body)); assert.equal(r.body.firmaSayisi, 2);
  const davet = mails2.find((m) => m.to === 'info@pramo.example');
  assert.ok(davet && /\/teklif-ver\/\?t=[^"]+pramo\./.test(davet.html) && davet.html.includes('önce kayıt olmanız gerekmez') && davet.o?.iptal && davet.o?.yanit, 'listelenmiş firma talebe gider, önce fiyat yazar; yanıt yönetici kutusuna düşer; bildirim iptali');
  assert.ok(!davet.html.includes('Ali Veli') && !davet.html.includes('0532'), 'davette müşteri bilgisi yok');
  const odeme = mails2.find((m) => m.to === 'satis@kardesler.com');
  assert.ok(odeme && odeme.html.includes('https://odeme.example/1'), 'ödeme bekleyen firmaya ödeme bağlantısı');
  // Yönetici test talebi: listelenmiş ve ödeme bekleyen firmalara hiçbir şey gitmez; normal kullanıcının test bayrağı yok sayılır
  const once = mails2.length;
  const rt = await call2('POST', '/api/teklif', { tok: 'tok-admin', body: { ...TALEP, test: true } });
  assert.equal(rt.statusCode, 200); assert.equal(rt.body.firmaSayisi, 0, 'test talebi üye olmayana gitmez');
  assert.ok(!mails2.slice(once).some((m) => m.to === 'info@pramo.example' || m.to === 'satis@kardesler.com'), 'test talebinde davet/ödeme e-postası yok');
  assert.ok(mails2.slice(once).some((m) => m.subject.includes('[TEST]')), 'yönetici e-postası [TEST] ile işaretli');
  // Gerçek üye firma test talebini almaz; yönetici e-postasıyla kayıtlı test firması alır
  await db2.collection('firmalar').doc('kardesler').set({ abonelik: { durum: 'aktif' } }, { merge: true });
  await db2.collection('firmalar').doc('testfirma').set({ aktif: true, eposta: 'info@mitraajans.com', panelEpostalari: ['info@mitraajans.com'], tipler: ['prefabrik'], iller: ['*'], abonelik: { durum: 'aktif' } });
  const once2 = mails2.length;
  const rt2 = await call2('POST', '/api/teklif', { tok: 'tok-admin', body: { ...TALEP, test: true } });
  assert.equal(rt2.body.firmaSayisi, 1, JSON.stringify(rt2.body));
  const yeni = mails2.slice(once2);
  assert.ok(!yeni.some((m) => m.to === 'satis@kardesler.com'), 'gerçek üyeye test talebi gitmez');
  assert.ok(yeni.some((m) => m.to === 'info@mitraajans.com' && m.subject.startsWith('Yeni talep: [TEST]')), 'test firmasına [TEST] talep');
  await db2.collection('firmalar').doc('kardesler').set({ abonelik: { durum: 'odeme-bekliyor', odemeLinki: 'https://odeme.example/1' } }, { merge: true });
  await db2.collection('firmalar').doc('kardesler').set({ aktif: false }, { merge: true });
  const once3 = mails2.length;
  await call2('POST', '/api/teklif', { body: TALEP });
  await db2.collection('firmalar').doc('kardesler').set({ aktif: true }, { merge: true });
  assert.ok(!mails2.slice(once3).some((m) => m.to === 'info@mitraajans.com' && m.html.includes('/teklif-ver/')), 'gerçek talep test firmasına gitmez');
  await db2.collection('firmalar').doc('testfirma').set({ aktif: false }, { merge: true });
  // Ödeme yapmayan firma panelden fiyat veremez
  const oz = await call2('GET', '/api/firma/ozet', { tok: 'tok-firma' });
  assert.equal(oz.body.uye, false); assert.equal(oz.body.talepler.length, 1);
  const tid = oz.body.talepler[0].id;
  assert.equal((await call2('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: tid, fiyat: 600000 } })).statusCode, 402);
  // Yönetim üyeliği aktif yapınca firma e-posta alır ve fiyat + not verir
  assert.equal((await call2('POST', '/api/yonetim/firma', { tok: 'tok-admin', body: { slug: 'kardesler', sadeceAbonelik: true, abonelik: { durum: 'aktif' } } })).statusCode, 200);
  assert.ok(mails2.some((m) => m.to === 'satis@kardesler.com' && m.subject.startsWith('Üyeliğiniz aktif')));
  const t = await call2('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: tid, fiyat: 600000, not: 'Arsa eğimliyse zemin betonu +40.000 TL' } });
  assert.equal(t.statusCode, 200, JSON.stringify(t.body)); assert.equal(t.body.musteri.gizli, true, 'iletişim müşteri ilgilenince açılır'); assert.equal(t.body.musteri.telefon, '');
  // Doğrulanmış firma katalogda işaretlenir
  assert.ok((await call2('GET', '/api/katalog')).body.kayitlar.some((x) => x.id === 'uye:kardesler'));
  // Davet bağlantısıyla başvuru, sonra bildirim iptali; ikinci talepte davet gitmez
  const [, dtid, dkod] = davet.html.match(/teklif-ver\/\?t=([^".&]+)\.[^"&]+&(?:amp;)?f=pramo\.([^"&]+)/); const kod = `${dtid}.${dkod}`;
  const ev1 = await evrakYukle(call2, 'vergi-levhasi'); const ev2 = await evrakYukle(call2, 'faaliyet', 3000, 'faaliyet.jpg', '\xff\xd8\xff\xe0');
  const bas = await call2('POST', '/api/firma-basvuru', { body: { ...TAM, evrak: [ev1.body, ev2.body], unvan: 'Pramo A.Ş.', vergiNo: '1234567890', yetkili: 'Ayşe', eposta: 'info@pramo.example', tipler: ['prefabrik'], iller: 'Tüm Türkiye', referanslar: 'Bursa 2025 teslim: Mehmet Bey 0555', sozlesmeOnay: true, abonelikOnay: true, mevcut: 'pramo', davet: kod } });
  assert.equal(bas.statusCode, 200, JSON.stringify(bas.body));
  const iptal = decodeURIComponent(davet.html.match(/bildirim-iptal\/\?f=([^"&]+)/)[1]);
  assert.equal((await call2('POST', '/api/bildirim-iptal', { body: { f: 'pramo.yanlis' } })).statusCode, 404);
  assert.equal((await call2('POST', '/api/bildirim-iptal', { body: { f: iptal } })).statusCode, 200);
  mails2.length = 0;
  await call2('POST', '/api/teklif', { body: { ...TALEP, eposta: 'b@ornek.com' } });
  assert.ok(!mails2.some((m) => m.to === 'info@pramo.example'), 'iptal eden firmaya davet gitmez');
});

test('üye kullanıcı yorumu: satın aldı/almadı, onay, belge', async () => {
  const { db, call } = kur();
  assert.equal((await call('POST', '/api/yorum', { body: { firma: 'pramo', puan: 4, metin: 'x'.repeat(40) } })).statusCode, 401);
  assert.equal((await call('POST', '/api/yorum', { tok: 'tok-user', body: { firma: 'pramo', puan: 4, metin: 'kısa' } })).statusCode, 400);
  const y = await call('POST', '/api/yorum', { tok: 'tok-user', body: { firma: 'pramo', puan: 4, satinAldi: 'evet', fiyat: 5, teslim: 3, metin: 'Teslim biraz gecikti ama ev beklediğimiz gibi çıktı, memnunuz.' } });
  assert.equal(y.statusCode, 200, JSON.stringify(y.body));
  await call('POST', '/api/yorum', { tok: 'tok-user', body: { firma: 'kardesler', puan: 3, satinAldi: 'hayir', metin: 'Teklif aldım, iletişim hızlıydı ama fiyat bütçemi aştı.' } });
  assert.equal((await call('GET', '/api/yorumlar', { query: { firma: 'pramo' } })).body.yorumlar.length, 0, 'onaysız görünmez');
  const oz = await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' });
  const yp = oz.body.yorumlar.find((x) => x.firma === 'pramo');
  assert.equal((await call('POST', '/api/yonetim/yorum', { tok: 'tok-admin', body: { id: yp.id, karar: 'onay', belge: true } })).statusCode, 200);
  const yk = oz.body.yorumlar.find((x) => x.firma === 'kardesler');
  await call('POST', '/api/yonetim/yorum', { tok: 'tok-admin', body: { id: yk.id, karar: 'onay' } });
  const lp = (await call('GET', '/api/yorumlar', { query: { firma: 'pramo' } })).body.yorumlar;
  assert.equal(lp.length, 1); assert.equal(lp[0].satinAldi, true); assert.equal(lp[0].belgeli, true); assert.equal(lp[0].puan, 4);
  const lk = (await call('GET', '/api/yorumlar', { query: { firma: 'kardesler' } })).body.yorumlar;
  assert.equal(lk[0].satinAldi, false);
  // Firma kendi firmasına yorum yazamaz
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'] });
  assert.equal((await call('POST', '/api/yorum', { tok: 'tok-firma', body: { firma: 'kardesler', puan: 5, metin: 'x'.repeat(40) } })).statusCode, 403);
});

test('firma fotoğraf yükler, sitemizden sunulur', async () => {
  const { db, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'] });
  assert.equal((await call('POST', '/api/firma/gorsel', { tok: 'tok-firma', body: { veri: 'data:text/html;base64,PGI+' } })).statusCode, 400);
  const g = await call('POST', '/api/firma/gorsel', { tok: 'tok-firma', body: { veri: 'data:image/webp;base64,' + Buffer.from('RIFFxxxxWEBP').toString('base64') } });
  assert.equal(g.statusCode, 200, JSON.stringify(g.body)); assert.ok(g.body.url.startsWith('https://www.prefabrikteklif.com.tr/api/gorsel/'));
  const id = g.body.url.split('/').pop();
  const r = res(); r.send = function (b) { this.body = b; return this; };
  const { app } = kur();
  // aynı veritabanı üzerinden okunur
  const r2 = await call('GET', '/api/gorsel/' + id);
  assert.equal(r2.statusCode, 200); assert.equal(r2.h['content-type'], 'image/webp'); assert.match(r2.h['cache-control'], /immutable/);
});


test('evrak yükleme: tür, boyut, içerik denetimi ve yönetimden indirme', async () => {
  const { call, db } = kur();
  assert.equal((await call('POST', '/api/belge', { body: { islem: 'baslat', ad: 'virus.exe', tur: 'vergi-levhasi', boyut: 100 } })).statusCode, 415);
  assert.equal((await call('POST', '/api/belge', { body: { islem: 'baslat', ad: 'buyuk.pdf', tur: 'vergi-levhasi', boyut: 11 * 1024 * 1024 } })).statusCode, 413);
  assert.equal((await call('POST', '/api/belge', { body: { islem: 'baslat', ad: 'a.pdf', tur: 'yok', boyut: 100 } })).statusCode, 400);
  const sahte = await evrakYukle(call, 'vergi-levhasi', 500, 'sahte.pdf', '<html><script>');
  assert.equal(sahte.statusCode, 415, 'uzantısı pdf ama içeriği değilse reddedilir');
  const heic = await evrakYukle(call, 'faaliyet', 1500, 'foto.heic', '\0\0\0\x18ftypheic');
  assert.equal(heic.statusCode, 200, JSON.stringify(heic.body));
  const b = await call('POST', '/api/belge', { body: { islem: 'baslat', ad: 'x.pdf', tur: 'diger', boyut: 1000 } });
  assert.equal((await call('POST', '/api/belge', { body: { islem: 'parca', id: b.body.id, anahtar: 'yanlis', i: 0, veri: 'AAAA' } })).statusCode, 404, 'anahtarsız parça eklenemez');
  assert.equal((await call('POST', '/api/belge', { body: { islem: 'bitir', id: b.body.id, anahtar: b.body.anahtar } })).statusCode, 400, 'eksik dosya tamamlanamaz');
  const pdf = await evrakYukle(call, 'vergi-levhasi', 2_500_000);
  assert.equal(pdf.statusCode, 200);
  assert.equal((await call('GET', '/api/yonetim/belge', { query: { id: pdf.body.id }, tok: 'tok-user' })).statusCode, 403, 'yalnızca yönetici indirir');
  const ind = await call('GET', '/api/yonetim/belge', { query: { id: pdf.body.id }, tok: 'tok-admin' });
  assert.equal(ind.statusCode, 200); assert.equal(ind.body.boyut, 2_500_000); assert.equal(ind.body.mime, 'application/pdf');
});

test('hiçbir uç bozuk girdide 500 vermez (boş/garip kimlik, eksik gövde)', async () => {
  const { call, app } = kur();
  const kotu = ['', '/', 'a/b', '..', ' ', 'x'.repeat(500), '__x__'];
  const sorunlu = [];
  for (const anahtar of Object.keys(app.routes)) {
    const [method, path] = anahtar.split(' ');
    for (const v of kotu) {
      const govde = { id: v, talep: v, firma: v, slug: v, t: v, kod: v, islem: v, anahtar: v, ad: v, eposta: v };
      for (const tok of [undefined, 'tok-user', 'tok-firma', 'tok-admin']) {
        const r = await call(method, path, { body: method === 'GET' ? undefined : govde, query: method === 'GET' ? govde : {}, tok });
        if (r.statusCode >= 500) sorunlu.push(`${anahtar} [${JSON.stringify(v).slice(0, 12)}] ${tok || '-'} → ${r.statusCode}`);
      }
    }
  }
  assert.deepEqual(sorunlu, []);
});

test('açılış kampanyası: 1 ay ücretsiz aktif, kontenjan, bitişten önce hatırlatma ve süre dolunca askı', async () => {
  const { db, mails, call, app } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, ad: 'Kardeşler', eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'] });
  const k0 = (await call('GET', '/api/katalog')).body;
  assert.equal(k0.kampanya, true); assert.ok(!JSON.stringify(k0).includes('kalan'), 'kalan kontenjan dışarıya verilmez');
  const a = await call('POST', '/api/yonetim/firma', { tok: 'tok-admin', body: { slug: 'kardesler', sadeceAbonelik: true, abonelik: { durum: 'aktif', kurucu: true, sonOdeme: '', sonrakiOdeme: '' } } });
  assert.equal(a.statusCode, 200, JSON.stringify(a.body));
  const oz = (await call('GET', '/api/firma/ozet', { tok: 'tok-firma' })).body;
  assert.equal(oz.uye, true); assert.equal(oz.abonelik.kurucu, true); assert.match(oz.abonelik.ucretsizBitis, /^\d{4}-\d{2}-\d{2}$/); assert.equal(oz.abonelik.sonrakiOdeme, oz.abonelik.ucretsizBitis);
  assert.ok(mails.some((m) => m.to === 'satis@kardesler.com' && m.subject === 'Üyeliğiniz aktif: 1 ay ücretsiz' && m.html.includes('bütçesi')), 'kampanya hoş geldin e-postası');
  assert.ok(!mails.some((m) => m.subject === 'Üyeliğiniz aktif: artık fiyat verebilirsiniz'), 'ödeme alındı e-postası gitmez');
  const k1 = (await call('GET', '/api/katalog')).body;
  assert.ok(k1.kayitlar.some((x) => x.id === 'uye:kardesler' && x.uye && !('kurucu' in x)));
  // Bitişe 3 günden az kala hatırlatma (bir kez), bağlantı yoksa yöneticiye uyarı
  const bitis = Date.parse(`${oz.abonelik.ucretsizBitis}T00:00:00+03:00`);
  zaman.ileri(bitis - zaman.simdi() - 2 * 24 * 3600000);
  await app.uyelikSureKontrol(); await app.uyelikSureKontrol();
  assert.equal(mails.filter((m) => m.subject === 'Ücretsiz ayınız bitiyor').length, 1);
  assert.ok(mails.some((m) => m.subject.startsWith('Ödeme bağlantısı gönderin')));
  // Ödeme gününden 3 gün sonra askıya alınır
  zaman.ileri(6 * 24 * 3600000);
  await app.uyelikSureKontrol();
  const oz2 = (await call('GET', '/api/firma/ozet', { tok: 'tok-firma' })).body;
  assert.equal(oz2.abonelik.durum, 'gecikti'); assert.equal(oz2.uye, false); assert.equal(oz2.abonelik.kurucu, true, 'rozet hakkı korunur');
  assert.ok(mails.some((m) => m.to === 'satis@kardesler.com' && m.subject === 'Üyeliğiniz durduruldu' && m.html.includes('1 aylık ücretsiz üyeliğiniz sona erdi')));
  // Kontenjan dolunca kurucu verilemez
  for (let i = 0; i < 49; i++) await db.collection('firmalar').doc(`f${i}`).set({ aktif: true, abonelik: { kurucu: true, durum: 'aktif' } });
  await db.collection('firmalar').doc('pramo').set({ aktif: true, eposta: 'p@p.com', tipler: ['prefabrik'] });
  assert.equal((await call('POST', '/api/yonetim/firma', { tok: 'tok-admin', body: { slug: 'pramo', sadeceAbonelik: true, abonelik: { durum: 'aktif', kurucu: true } } })).statusCode, 409);
  assert.equal((await call('GET', '/api/katalog')).body.kampanya, false);
});

test('açılış kampanyası: başvuru onayında kontenjan varsa ödeme beklemeden açılır', async () => {
  const { db, mails, call } = kur();
  await db.collection('firmaBasvurulari').doc('b1').set({ durum: 'bekliyor', unvan: 'Örnek A.Ş.', marka: 'Örnek Ev', yetkili: 'Ayşe', eposta: 'satis@kardesler.com', telefon: '05320000000', tipler: ['prefabrik'], iller: 'Malatya' });
  const ileri = Timestamp.fromMillis(zaman.simdi() + 5 * 864e5);
  await db.collection('talepler').doc('t-uyan').set({ olusturma: Timestamp.fromMillis(zaman.simdi()), durum: 'acik', tip: 'prefabrik', il: 'Malatya', firmalar: ['baska'], sonTarih: ileri, ad: 'X', telefon: '1', eposta: 'm@m.com' });
  await db.collection('talepler').doc('t-il').set({ durum: 'acik', tip: 'prefabrik', il: 'Konya', firmalar: [], sonTarih: ileri });
  await db.collection('talepler').doc('t-tip').set({ durum: 'acik', tip: 'konteyner', il: 'Malatya', firmalar: [], sonTarih: ileri });
  await db.collection('talepler').doc('t-test').set({ durum: 'acik', test: true, tip: 'prefabrik', il: 'Malatya', firmalar: [], sonTarih: ileri });
  const o = await call('POST', '/api/yonetim/basvuru', { tok: 'tok-admin', body: { id: 'b1', karar: 'onay' } });
  assert.equal(o.statusCode, 200, JSON.stringify(o.body));
  assert.equal(o.body.acikTalep, 1, 'yalnızca türü ve ili uyan açık gerçek talebe eklenir');
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await db.collection('firmalar').doc(o.body.slug).get()).data().istTalep, 1, 'onayda eklenen talep "gelen talep" sayacına yazılır');
  assert.equal((await db.collection('talepler').doc('t-uyan').collection('davetler').doc(o.body.slug).get()).data().sayildi, true, 'teklif verince ikinci kez sayılmaz');
  const oz = (await call('GET', '/api/firma/ozet', { tok: 'tok-firma' })).body;
  assert.equal(oz.uye, true); assert.equal(oz.abonelik.kurucu, true);
  assert.deepEqual(oz.talepler.map((t) => t.id), ['t-uyan'], 'onaydan hemen sonra bekleyen talebi panelde görür');
  assert.deepEqual(oz.piyasa, { acik: 3, uyan: 1 }, 'panelde toplam fiyat bekleyen ve firmaya uyan talep sayısı (test talebi sayılmaz)');
  const hos = mails.find((m) => /Üyeliğiniz aktif/.test(m.subject || m.konu || ''));
  const sk = hos && (hos.html.match(/\/sifre-belirle\/\?k=([^&"]+)/) || [])[1];
  assert.ok(sk, 'onay e-postasında şifre belirleme bağlantısı var');
  assert.ok(hos.html.includes('24 saat geçerlidir'));
  const kd = await call('POST', '/api/sifre-kod', { body: { k: decodeURIComponent(sk) } });
  assert.equal(kd.statusCode, 200); assert.equal(kd.body.oobCode, 'KOD123', 'bağlantı açılınca taze Firebase kodu verilir');
  assert.equal(kd.body.eposta, hos.to);
  assert.equal((await call('POST', '/api/sifre-kod', { body: { k: 'uydurma' } })).statusCode, 410);
  await db.collection('sifreDavetleri').doc(decodeURIComponent(sk)).set({ son: zaman.simdi() - 1 }, { merge: true });
  assert.equal((await call('POST', '/api/sifre-kod', { body: { k: decodeURIComponent(sk) } })).statusCode, 410, '24 saat geçince dolar');
  assert.equal((await call('POST', '/api/firma/sifre-baglanti', { body: { eposta: 'yok@yok.example' } })).statusCode, 200);
  const once = mails.length;
  assert.equal((await call('POST', '/api/firma/sifre-baglanti', { body: { eposta: hos.to } })).statusCode, 200);
  assert.equal(mails.length, once + 1, 'panel e-postasına yeni bağlantı gider');
  await call('POST', '/api/firma/sifre-baglanti', { body: { eposta: hos.to } });
  assert.equal(mails.length, once + 1, '2 dakika içinde ikinci kez gitmez');
  const tk = await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: 't-uyan', fiyat: '1.250.000', teslimGun: 30 } });
  assert.equal(tk.statusCode, 200, JSON.stringify(tk.body));
  const yo = (await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' })).body;
  const yt = yo.talepler.find((t) => t.id === 't-uyan');
  assert.equal(yt.teklifler[0].fiyat, 1250000, 'noktalı fiyat doğru kaydedilir ve yönetimde görünür');
  assert.ok(mails.some((m) => m.subject === 'Üyeliğiniz aktif: 1 ay ücretsiz'));
  assert.ok(!mails.some((m) => m.subject === 'Firma hesabınız açıldı'), 'ödeme bağlantılı hoş geldin e-postası gitmez');
});

test('art arda gelen iki talep: ikincisi 72 saat kuralına takılıp boş kalmaz, en az DAVET_ALT_SINIR firmaya gider', async () => {
  const { FakeDb: FD } = await import('./fakeDb.js');
  const F = Array.from({ length: 20 }, (_, i) => ({ slug: 'f' + i, kisaAd: 'F' + i, il: 'Konya', tipler: ['prefabrik'], eposta: `f${i}@x.example` }));
  const db = new FD(); const giden = [];
  const app = createApp({ db, FieldValue, Timestamp, FIRMS: F, MODELS, saat: 48, simdi: zaman.simdi,
    auth: { verifyIdToken: async (t) => { if (!KULLANICI[t]) throw new Error('bad'); return KULLANICI[t]; } },
    mail: async (to) => { giden.push(to); },
    ayar: () => ({ site: 'https://www.prefabrikteklif.com.tr', admin: 'info@mitraajans.com', yoneticiler: ['info@mitraajans.com'], placesKey: '' }) });
  const call = async (body) => { const r = res(); await app.handle({ method: 'POST', path: '/api/teklif', body, query: {}, headers: { 'x-forwarded-for': '7.7.7.' + Math.floor(Math.random() * 250) } }, r); return r; };
  const a = await call(TALEP); assert.equal(a.statusCode, 200, JSON.stringify(a.body)); assert.equal(a.body.firmaSayisi, 20);
  const b = await call({ ...TALEP, eposta: 'veli@ornek.com', ad: 'Veli Ali' }); assert.equal(b.statusCode, 200, JSON.stringify(b.body));
  assert.equal(b.body.firmaSayisi, 15, 'ikinci talep de en az 15 firmaya gider');
});

test('talep: e-postalar kuyruğa yazılır, ziyaretçi SMTP beklemez; kuyruk bir kez gönderir', async () => {
  let kuyrukDb;
  const { db, mails, call } = kur({ kuyruk: (l) => epostaKuyrugunaYaz({ db: kuyrukDb, FieldValue }, l) });
  kuyrukDb = db;
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['*'], panelEpostalari: ['satis@kardesler.com'], abonelik: { durum: 'aktif' } });
  const r = await call('POST', '/api/teklif', { body: TALEP });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  assert.equal(mails.length, 0, 'istek sırasında hiç e-posta gönderilmemeli');
  const kuyruk = db.dump('epostaKuyrugu/');
  const alicilar = kuyruk.map(([, v]) => v.to);
  assert.ok(alicilar.includes('satis@kardesler.com') && alicilar.includes('ali@ornek.com') && alicilar.includes('info@mitraajans.com'), alicilar.join(','));
  assert.ok(db.dump('talepler/').some(([k, v]) => k.split('/').length === 2 && v.durum === 'acik'), 'talep kaydedilmiş olmalı');
  assert.ok(db.v.get(`talepler/${db.dump('talepler/').find(([k]) => k.split('/').length === 2)[0].split('/')[1]}/davetler/kardesler`)?.sayildi, 'üye davet sayıldı');
  // Gönderici: hepsini bir kez gönderir, kuyruğu boşaltır
  const gidenler = [];
  const g1 = await epostaKuyruguIsle({ db, mail: async (to, subject, html, o) => { gidenler.push({ to, subject, html, o }); }, simdi: zaman.simdi });
  assert.equal(g1.gonderilen, kuyruk.length);
  assert.equal(db.dump('epostaKuyrugu/').length, 0);
  const firma = gidenler.find((m) => m.to === 'satis@kardesler.com');
  assert.ok(firma && !firma.html.includes('Ali Veli') && firma.html.includes('/firma-paneli/#talepler'), 'firma e-postası aynı içerikle gider');
  const g2 = await epostaKuyruguIsle({ db, mail: async () => { throw new Error('gitmemeli'); }, simdi: zaman.simdi });
  assert.equal(g2.gonderilen, 0);
});

test('e-posta kuyruğu: başka çalışmanın sahiplendiği ileti tekrar gönderilmez, 10 dk sonra yeniden denenir', async () => {
  const db = new FakeDb();
  await db.collection('epostaKuyrugu').doc('x').set({ to: 'a@b.com', subject: 's', html: '<p>h</p>', o: {}, kilit: zaman.simdi() - 60000 });
  const giden = [];
  const mail = async (to) => { giden.push(to); };
  assert.equal((await epostaKuyruguIsle({ db, mail, simdi: zaman.simdi })).gonderilen, 0);
  assert.equal((await epostaKuyruguIsle({ db, mail, simdi: () => zaman.simdi() + 11 * 60000 })).gonderilen, 1);
  assert.deepEqual(giden, ['a@b.com']);
});

test('talep: kuyruğa yazılamazsa e-postalar doğrudan gönderilir', async () => {
  const { db, mails, call } = kur({ kuyruk: async () => { throw new Error('yazılamadı'); } });
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['*'], abonelik: { durum: 'aktif' } });
  const r = await call('POST', '/api/teklif', { body: TALEP });
  assert.equal(r.statusCode, 200);
  assert.ok(mails.some((m) => m.to === 'ali@ornek.com') && mails.some((m) => m.to === 'satis@kardesler.com'));
});

test('yeni talep bildirimi ek bildirim adresine de ayrı e-posta olarak gider', async () => {
  const { db, mails, call } = kur({ bildirim: ['ek-bildirim@ornek.com', 'info@mitraajans.com'] });
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['*'], abonelik: { durum: 'aktif' } });
  const r = await call('POST', '/api/teklif', { body: TALEP });
  assert.equal(r.statusCode, 200);
  const yonetim = mails.filter((m) => m.subject.startsWith('Yeni talep:') && m.to !== 'satis@kardesler.com');
  assert.deepEqual(yonetim.map((m) => m.to).sort(), ['ek-bildirim@ornek.com', 'info@mitraajans.com'], 'yinelenen adrese tek e-posta');
  assert.ok(yonetim[0].html.includes('Ali Veli'), 'yönetici bildirimi müşteri bilgisini içerir');
});

test('kalıcı adres hatası: yalnız "kullanıcı/alan adı yok" sayılır; geçici ve engelleme retleri sayılmaz', () => {
  assert.equal(kaliciAdresHatasi({ responseCode: 550, response: '550 5.1.1 <a@b.com>: Recipient address rejected: User unknown' }), true);
  assert.equal(kaliciAdresHatasi({ responseCode: 550, response: '550 No such user here' }), true);
  assert.equal(kaliciAdresHatasi({ responseCode: 553, response: '553 5.1.2 Domain not found' }), true);
  assert.equal(kaliciAdresHatasi({ responseCode: 421, response: '421 4.3.0 Temporary System Problem' }), false);
  assert.equal(kaliciAdresHatasi({ responseCode: 550, response: '550 5.7.1 Message blocked as spam' }), false);
  assert.equal(kaliciAdresHatasi({ responseCode: 554, response: '554 Your IP is on a blacklist' }), false);
  assert.equal(kaliciAdresHatasi({ responseCode: 535, response: '535 Authentication failed' }), false);
  assert.equal(kaliciAdresHatasi({ code: 'ETIMEDOUT', message: 'timeout' }), false);
});

const sahteDns = (tablo) => ({
  async resolveMx(alan) { const v = tablo[alan]; if (v === 'yok') { const e = new Error('x'); e.code = 'ENOTFOUND'; throw e; } if (v === 'hata') { const e = new Error('x'); e.code = 'ESERVFAIL'; throw e; } if (v === 'amx') { const e = new Error('x'); e.code = 'ENODATA'; throw e; } return [{ exchange: 'mx.' + alan, priority: 1 }]; },
  async resolve4(alan) { const v = tablo[alan]; if (v === 'amx') return ['1.2.3.4']; const e = new Error('x'); e.code = v === 'hata' ? 'ESERVFAIL' : 'ENOTFOUND'; throw e; },
});

test('alan adı durumu: MX yoksa A kaydına bakar; DNS geçici hatası "bilinmiyor" (işaretlenmez)', async () => {
  const dns = sahteDns({ 'iyi.com': 'mx', 'olmayan.com': 'yok', 'sunucu.com': 'amx', 'gecici.com': 'hata' });
  assert.equal(await alanAdiDurumu('a@iyi.com', dns), 'var');
  assert.equal(await alanAdiDurumu('a@sunucu.com', dns), 'var');
  assert.equal(await alanAdiDurumu('a@olmayan.com', dns), 'yok');
  assert.equal(await alanAdiDurumu('a@gecici.com', dns), 'bilinmiyor');
});

test('e-posta koruması: geçersiz adrese gönderilmez, kalıcı hata ve ölü alan adı işaretlenir, yönetici asla engellenmez', async () => {
  const db = new FakeDb();
  const FIRMS = [{ slug: 'olu', eposta: 'info@olmayan.com' }, { slug: 'kotu', eposta: 'satis@iyi.com' }];
  const dns = sahteDns({ 'iyi.com': 'mx', 'olmayan.com': 'yok', 'gecici.com': 'hata', 'gmail.com': 'mx' });
  const k = epostaKorumasi({ db, FIRMS, dns, yoneticiMi: (e) => e === 'ek-bildirim@ornek.com', simdi: zaman.simdi });
  assert.equal(await k.engelli('musteri@iyi.com'), false);
  assert.equal(await k.engelli('a@gecici.com'), false, 'DNS geçici hatasında gönderime devam');
  // Ölü alan adı: işaretlenir, firma davet kaydı da kapanır
  assert.ok(await k.engelli('info@olmayan.com'));
  assert.equal(db.v.get(`tanitimKayit/${tanitimKimlik('info@olmayan.com')}`).gecersiz, true);
  assert.equal(db.v.get('davetKayit/olu').gecersiz, true);
  // Kalıcı ret: işaretlenir ve bir daha gönderilmez
  assert.equal(await k.hataSonrasi('Satis@iyi.com', { responseCode: 550, response: '550 5.1.1 User unknown' }), true);
  assert.equal(db.v.get('davetKayit/kotu').gecersizEposta, 'satis@iyi.com');
  assert.ok(await k.engelli('satis@iyi.com'));
  // Geçici hata işaretlemez
  assert.equal(await k.hataSonrasi('musteri@iyi.com', { responseCode: 421, response: '421 4.3.0 Try again' }), false);
  assert.equal(await k.engelli('musteri@iyi.com'), false);
  // Yönetici adresi kalıcı hata alsa bile işaretlenmez, engellenmez
  assert.equal(await k.hataSonrasi('ek-bildirim@ornek.com', { responseCode: 550, response: '550 5.1.1 User unknown' }), false);
  assert.equal(await k.engelli('ek-bildirim@ornek.com'), false);
  // Yeni bir koruma örneği (başka sunucu örneği) de kayıttan okuyup engeller
  const k2 = epostaKorumasi({ db, FIRMS, dns, simdi: zaman.simdi });
  assert.ok(await k2.engelli('satis@iyi.com'));
});

test('yönetimden elle geçersiz işaretleme aynı kaydı yazar', async () => {
  const { db, call } = kur();
  const r = await call('POST', '/api/yonetim/tanitim', { tok: 'tok-admin', body: { gecersiz: 'Bilgi@Ornek.com\nbozuk' } });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  assert.equal(db.v.get(`tanitimKayit/${tanitimKimlik('bilgi@ornek.com')}`)?.gecersiz, true);
});

test('fiyat alt sınırı: eksik yazılmış tutar (1955) reddedilir', async () => {
  const { db, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['*'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const [, t, f] = await davetLink(db, 'kardesler');
  const k = await call('POST', '/api/teklif-ver', { body: { t, f, fiyat: '1955' } });
  assert.equal(k.statusCode, 400); assert.match(k.body.hata, /tam tutar/);
  assert.equal((await call('POST', '/api/teklif-ver', { body: { t, f, fiyat: '1.955.000' } })).statusCode, 200);
});

test('kural öncesi verilmiş tekliflerde müşteri bilgisi firmada görünür kalır', async () => {
  const { db, call } = kur({ iletisimKural: Number.MAX_SAFE_INTEGER });
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', tipler: ['prefabrik'], iller: ['*'], panelEpostalari: ['satis@kardesler.com'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  const [, t, f] = await davetLink(db, 'kardesler');
  const k = await call('POST', '/api/teklif-ver', { body: { t, f, fiyat: '590000' } });
  assert.equal(k.body.musteri.telefon, '0532 111 22 33');
  assert.equal((await call('GET', '/api/firma/ozet', { tok: 'tok-firma' })).body.talepler[0].musteri.ad, 'Ali Veli');
});

test('başvuruyla katılan firmanın adı kod yerine kayıttaki adla görünür', async () => {
  const { firmaGorunenAd, firmaAdlariniYenile } = await import('../app.js');
  const db = new FakeDb();
  await db.collection('firmalar').doc('sevkar').set({ ad: 'SEVKAR', aktif: true });
  await firmaAdlariniYenile(db, Date.now() + 3600000);
  assert.equal(firmaGorunenAd([], 'sevkar'), 'Sevkar');
  assert.equal(firmaGorunenAd([], 'yeni-firma-adi'), 'Yeni Firma Adi');
  assert.equal(firmaGorunenAd([{ slug: 'x', kisaAd: 'X Prefabrik' }], 'x'), 'X Prefabrik');
});

test('fiyat tarama: çok modelli sayfada modelin adına en yakın fiyatı önerir', async () => {
  const { modeleEnYakinFiyat, fiyatTara } = await import('../app.js');
  const metin = 'K01 Konteyner 21 m² 99.000 TL K02 Konteyner 99.000 TL K05 Konteyner 110.900 TL K06 Konteyner Fiyat 113.900 TL';
  assert.equal(modeleEnYakinFiyat(metin, { ad: 'K05 Konteyner' }), 110900);
  assert.equal(modeleEnYakinFiyat(metin, { ad: 'K06 Konteyner' }), 113900);
  assert.equal(modeleEnYakinFiyat('A 52 m² 540.000 TL B 62 m² 560.000 TL', { ad: 'Tek Katlı 62 m²', m2: 62 }), 560000);
  assert.equal(modeleEnYakinFiyat('A 540.000 TL B 560.000 TL', { ad: 'Villa X' }), null);
  const html = '<p>K04 Konteyner 104.800 TL</p><p>K05 Konteyner 112.000 TL</p>';
  const { sonuc } = await fiyatTara({ MODELS: [{ id: 'a/k05', firma: 'a', ad: 'K05 Konteyner', fiyat: 110900, fiyatTuru: 'model', kaynak: 'https://x.test/' }], fetch: async () => ({ ok: true, text: async () => html }) });
  assert.equal(sonuc.degismis[0].oneri, 112000);
  assert.equal(sonuc.degismis[0].guven, 'yuksek');
});

test('firma geri bildirimi ve ürün değişikliği ek bildirim adresine de gider', async () => {
  const { db, mails, call } = kur({ bildirim: ['ek-bildirim@ornek.com'] });
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'] });
  assert.equal((await call('POST', '/api/firma/geri-bildirim', { tok: 'tok-firma', body: { tur: 'istek', konu: 'Yeni model', mesaj: 'Katalog ekleyebilir miyiz?' } })).statusCode, 200);
  assert.deepEqual(mails.filter((m) => m.subject.includes('Firma geri bildirimi')).map((m) => m.to).sort(), ['ek-bildirim@ornek.com', 'info@mitraajans.com']);
  const u = await call('POST', '/api/firma/urun', { tok: 'tok-firma', body: { tur: 'yeni', veri: { ad: 'Yeni 90 m²', tip: 'prefabrik', m2: 90, fiyat: 900000, gorseller: ['https://www.prefabrikteklif.com.tr/api/gorsel/x'] } } });
  assert.equal(u.statusCode, 200);
  assert.deepEqual(mails.filter((m) => m.subject.includes('Onay bekleyen ürün değişikliği')).map((m) => m.to).sort(), ['ek-bildirim@ornek.com', 'info@mitraajans.com']);
  // Fiyat küçük yazılırsa (1.955.000 yerine 1.955) açık hata
  const k = await call('POST', '/api/firma/urun', { tok: 'tok-firma', body: { tur: 'yeni', veri: { ad: 'X', tip: 'prefabrik', fiyat: 1955, gorseller: ['https://www.prefabrikteklif.com.tr/api/gorsel/x'] } } });
  assert.equal(k.statusCode, 400);
  assert.match(JSON.stringify(k.body), /tam tutar/);
});

test('hız: büyük JSON gzip ile sıkıştırılır, herkese açık katalog CDN önbelleğine uygundur, kişisel yanıtlar önbelleğe alınmaz', async () => {
  const zlib = await import('node:zlib');
  const { app, call } = kur();
  // Express benzeri yanıt nesnesi (send + set)
  const r = () => ({ statusCode: 0, h: {}, govde: null, status(c) { this.statusCode = c; return this; }, set(k, v) { this.h[k.toLowerCase()] = v; return this; }, getHeader(k) { return this.h[k.toLowerCase()]; }, json(b) { this.govde = Buffer.from(JSON.stringify(b)); return this; }, send(b) { this.govde = b; return this; } });
  await call('POST', '/api/teklif', { body: { ...TALEP } });
  const y = r(); await app.handle({ method: 'GET', path: '/api/yonetim/ozet', query: {}, headers: { authorization: 'Bearer tok-admin', 'accept-encoding': 'gzip, br' } }, y);
  assert.equal(y.statusCode, 200);
  assert.equal(y.h['content-encoding'], 'gzip');
  assert.equal(y.h['cache-control'], 'no-store');
  const acik = JSON.parse(zlib.gunzipSync(y.govde).toString());
  assert.ok(Array.isArray(acik.talepler) && acik.talepler.length >= 1);
  assert.ok(y.govde.length < Buffer.byteLength(JSON.stringify(acik)) / 2, 'sıkıştırma en az yarıya indirmeli');
  const k = r(); await app.handle({ method: 'GET', path: '/api/katalog', query: {}, headers: {} }, k);
  assert.equal(k.statusCode, 200);
  assert.match(k.h['cache-control'], /public, .*s-maxage=\d+/);
  assert.equal(k.h['content-encoding'], undefined, 'gzip istemeyen istemciye sıkıştırılmamış gider');
  assert.match(String(y.h['server-timing']), /app;dur=\d+/);
});

test('hız: yönetim özeti teklif ve davetleri doğru talebe bağlar; firma paneli toplu okumayla aynı sonucu verir', async () => {
  const { db, call } = kur();
  await db.collection('firmalar').doc('kardesler').set({ aktif: true, eposta: 'satis@kardesler.com', panelEpostalari: ['satis@kardesler.com'], tipler: ['prefabrik'], iller: ['Malatya'], abonelik: { durum: 'aktif' } });
  await call('POST', '/api/teklif', { body: TALEP });
  await call('POST', '/api/teklif', { body: { ...TALEP, il: 'Elazığ', eposta: 'iki@ornek.com' } });
  const tl = db.dump('talepler/').filter(([k]) => k.split('/').length === 2).map(([k]) => k.split('/')[1]);
  const malatya = tl.find((id) => db.v.get(`talepler/${id}`).il === 'Malatya');
  assert.equal((await call('POST', '/api/firma/teklif', { tok: 'tok-firma', body: { talep: malatya, fiyat: '650.000', kdvDahil: true } })).statusCode, 200);
  const oz = (await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' })).body;
  const m = oz.talepler.find((t) => t.id === malatya); const e = oz.talepler.find((t) => t.id !== malatya);
  assert.equal(m.teklifSayisi, 1); assert.equal(m.teklifler[0].firma, 'kardesler'); assert.equal(m.teklifler[0].fiyat, 650000);
  assert.ok(m.davetler.some((d) => d.firma === 'kardesler' && d.durum === 'kabul'), 'davet durumu');
  assert.equal(e.teklifSayisi, 0); assert.ok(!e.davetler.some((d) => d.firma === 'kardesler'), 'başka talebin davetleri karışmaz');
  const f = (await call('GET', '/api/firma/ozet', { tok: 'tok-firma' })).body;
  const ft = f.talepler.find((t) => t.id === malatya);
  assert.equal(ft.teklif.fiyat, 650000); assert.equal(ft.davet, 'kabul');
});

test('ön teklif: üye olmayan firma önce fiyat yazar; müşteriye gitmez, başvurusu onaylanınca kendiliğinden iletilir', async () => {
  const { db, mails, call } = kur();
  const ileri = Timestamp.fromMillis(zaman.simdi() + 2 * 864e5);
  const tref = db.collection('talepler').doc('t-on');
  await tref.set({ olusturma: Timestamp.fromMillis(zaman.simdi()), token: 'TKN', durum: 'acik', tip: 'prefabrik', il: 'Malatya', oda: '2+1', m2: 80, firmalar: ['kardesler'], sonTarih: ileri, ad: 'Veli', telefon: '05001112233', eposta: 'musteri@m.com', sahipKod: 'SK' });
  await tref.collection('davetler').doc('kardesler').set({ kod: 'KOD', eposta: 'info@kardes.com', tur: 'liste', durum: 'bekliyor' });
  const g = await call('GET', '/api/talep', { query: { t: 't-on.TKN', f: 'kardesler.KOD' } });
  assert.equal(g.statusCode, 200); assert.equal(g.body.onTeklifAcik, true); assert.equal(g.body.musteri, undefined);
  assert.ok((await tref.collection('davetler').doc('kardesler').get()).data().acildi, 'bağlantının açıldığı kaydedilir');
  const govde = { t: 't-on.TKN', f: 'kardesler.KOD', fiyat: '1.250.000', yetkili: 'Ali', telefon: '0532 111 22 33', kvkk: true, dahil: ['nakliye'] };
  assert.equal((await call('POST', '/api/on-teklif', { body: { ...govde, fiyat: '1955' } })).statusCode, 400);
  assert.equal((await call('POST', '/api/on-teklif', { body: { ...govde, kvkk: false } })).statusCode, 400);
  assert.equal((await call('POST', '/api/on-teklif', { body: { ...govde, f: 'kardesler.YANLIS' } })).statusCode, 404);
  const p = await call('POST', '/api/on-teklif', { body: govde });
  assert.equal(p.statusCode, 200, JSON.stringify(p.body)); assert.match(p.body.kayitLink, /firma-kayit\/\?firma=kardesler&davet=t-on\.KOD/);
  assert.equal((await tref.collection('teklifler').get()).size, 0, 'onaydan önce teklif oluşmaz');
  assert.ok(!mails.some((m) => m.to === 'musteri@m.com'), 'müşteriye hiçbir şey gitmez');
  assert.ok(mails.some((m) => m.to === 'info@kardes.com' && /son adım/.test(m.subject)));
  assert.ok(!mails.some((m) => m.to === 'info@kardes.com' && /05001112233|musteri@m\.com|Veli/.test(m.html)), 'firmaya müşteri bilgisi sızmaz');
  assert.equal((await call('GET', '/api/talep', { query: { t: 't-on.TKN', f: 'kardesler.KOD' } })).body.onTeklif.fiyat, 1250000);
  const oz = (await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' })).body;
  assert.equal(oz.onTeklifler.length, 1); assert.equal(oz.onTeklifler[0].telefon, '0532 111 22 33');
  await db.collection('firmaBasvurulari').doc('b-on').set({ durum: 'bekliyor', mevcut: 'kardesler', unvan: 'Kardeşler Ltd.', yetkili: 'Ali', eposta: 'info@kardes.com', telefon: '05321112233', tipler: ['prefabrik'], iller: 'Tüm Türkiye' });
  const o = await call('POST', '/api/yonetim/basvuru', { tok: 'tok-admin', body: { id: 'b-on', karar: 'onay' } });
  assert.equal(o.statusCode, 200, JSON.stringify(o.body)); assert.equal(o.body.iletilenFiyat, 1);
  const tk = (await tref.collection('teklifler').doc('kardesler').get()).data();
  assert.equal(tk.fiyat, 1250000); assert.deepEqual(tk.dahil, ['nakliye']);
  assert.ok(mails.some((m) => m.to === 'musteri@m.com' && /teklif/i.test(m.subject)), 'onaydan sonra müşteriye teklif bildirimi gider');
  assert.equal((await call('GET', '/api/yonetim/ozet', { tok: 'tok-admin' })).body.onTeklifler.length, 0);
  assert.equal((await call('POST', '/api/on-teklif', { body: govde })).statusCode, 409, 'üye firma ön teklif veremez');
});

test('ön teklif: talep süresi dolduysa onayda iletilmez', async () => {
  const { db, call } = kur();
  await db.collection('talepler').doc('t-son').set({ durum: 'gonderildi', tip: 'prefabrik', il: 'Malatya', firmalar: [], sonTarih: Timestamp.fromMillis(zaman.simdi() - 1000), eposta: 'm@m.com', ad: 'X' });
  await db.collection('onTeklifler').doc('t-son_kardesler').set({ talep: 't-son', firma: 'kardesler', fiyat: 900000, durum: 'bekliyor' });
  await db.collection('firmaBasvurulari').doc('b-s').set({ durum: 'bekliyor', mevcut: 'kardesler', unvan: 'K', yetkili: 'A', eposta: 'info@kardes.com', telefon: '05321112233', tipler: ['prefabrik'], iller: 'Tüm Türkiye' });
  const o = await call('POST', '/api/yonetim/basvuru', { tok: 'tok-admin', body: { id: 'b-s', karar: 'onay' } });
  assert.equal(o.body.iletilenFiyat, 0);
  assert.equal((await db.collection('onTeklifler').doc('t-son_kardesler').get()).data().durum, 'suresi-doldu');
});
