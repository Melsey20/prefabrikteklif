# Instagram konu bankası — aranma hacmi yüksek konular

Kaynak: Semrush, Türkiye veritabanı (tr), 4 Kasım 2026. Hacim = aylık Google araması, KD = anahtar kelime zorluğu.
Kullanım: Her içeriğin kapak / ilk sahne başlığı ve açıklamasının ilk satırı bu ifadelerden birini içerir.
Marka adları (Karmod, A101, BİM vb.), tatil/kiralık bungalov, oyuncak ev ve havuz aramaları bize uymaz, kullanmayın.
"2. el" aramaları yüksek ama ikinci el ev satmıyoruz: "2. el mi, sıfır mı?" sorusuyla, sıfır evin fiyat aralığını gösteren içerik olarak kullanılabilir.

## İÇERİK ÇEŞİTLİLİĞİ: RENDER + İNSANLI MİNİ HİKÂYE (28 Aralık 2026, kullanıcı: "Hepsini aynı tarzda yapma, animasyonel şeylerde yap. Gerçek render videoları yap, insanlarla ilgili animasyonel yap, farklılaştır içerikleri") — BU BÖLÜM AŞAĞIDAKİ "GÜNDE 1 PAYLAŞIM" BÖLÜMÜNÜN GÜN DÜZENİNDEN ÖNCE GELİR

Kullanıcı haftalık türleri seçti: **render ev videosu, insanlı mini hikâye, karusel kopya kâğıdı**. Ekran kaydı Reels'i artık yalnızca yedek (render/hikâye üretilemezse). Günde 1 paylaşım, 19:00, tek `icerik/YYYY-MM-DD-aksam.json` kuralları aynen sürer; ses yalnız ElevenLabs; OKUNURLUK, HOOK, rakam ve firma kuralları aynen geçerli.

**Gün düzeni:**
- **Pazartesi:** RENDER ev videosu (ev arayan).
- **Salı:** karusel "kopya kâğıdı" (ev arayan).
- **Çarşamba:** İNSANLI MİNİ HİKÂYE (ev arayan).
- **Perşembe:** Drive "Reels ham videolar" klasöründe kullanılmamış klip varsa onunla Reels (kullanıcının çektiği ya da Google Flow'da ürettiği klipler bu klasöre konur); yoksa RENDER.
- **Cuma:** karusel "kopya kâğıdı" (ev arayan; Salı'dakinden farklı konu).
- **Cumartesi:** firma içeriği — İNSANLI MİNİ HİKÂYE'nin firma versiyonu (üretici karakter; talep paneline düşer, vergi levhası yeter, ilk ay ücretsiz; ÜCRET YAZMA; "👉 Ücretsiz başvuru: prefabrikteklif.com.tr/firmalar-icin").
- **Pazar:** önceki Pazar render olduysa İNSANLI MİNİ HİKÂYE, hikâye olduysa RENDER (dönüşümlü).
Aynı tür üst üste iki gün gelmez; aynı görsel/klip iki kez kullanılmaz.

**Görüntü kaynağı (sırayla dene, ilk olanı kullan):**
1. **Drive klasörü** (`1TW1lMMhF63CH-dAqrWMs6Jd60Zjmnk1h`): kullanılmamış klip → `kullanilan.json`'a ekle.
2. **Veo / Gemini API** (`render.yml` + `render.py`, `GEMINI_API_KEY` sırrı gerekir): JSON'a `"render": {"klipler": [{"prompt": "…İngilizce sahne tarifi…", "sure": 8}, …]}` (3 klip) yaz; taslak push'u "Render (Veo)" iş akışını tetikler, her klibe `url` (ya da `hata`) yazar. `url` gelirse `video.klipler`'e `{"kaynak": url, "bas": 0, "bit": <sahne süresi>}` olarak koy. `hata: GEMINI_API_KEY sırrı tanımlı değil` ise 3./4. maddeye geç ve bildirimde "Veo için GEMINI_API_KEY ekleyin" demeye gerek yok (yalnız kullanıcı anahtarı ekledikten sonra hata çıkarsa bildir).
3. **Higgsfield video** (yalnız `balance` kredisi bir Reels'e yeterse; ~35 kredi/5 sn klip): `generate_video` model `auto`, 9:16, 720p, 5 sn, `generate_audio` false.
4. **Ücretsiz yol (kredi yokken varsayılan):** Higgsfield Soul görselleri — `generate_image` model `soul_v2`, `use_free_gens: true` (kullanıcı ücretsiz yolu istedi), `aspect_ratio` "9:16", `quality` "1.5k", `use_case` "people_lifestyle" ya da "places"; `jobs_wait` ile sonucu al. Her sahneye ayrı görsel (4–5 görsel), `video.klipler`'e `{"kaynak": "<görsel adresi>", "bas": 0, "bit": <sahne süresi>, "hareket": "yakinlas|uzaklas|sola|saga|yukari|asagi"}` — video.sh görseli kamera hareketli klibe çevirir. Ardışık sahnelerde farklı hareket kullan.
Ev tarifinde gerçek prefabrik görünümü iste: "single-storey lightweight steel-frame prefabricated house, insulated sandwich panel cladding, pitched or flat roof, PVC windows" (tiny house: "tiny house on a trailer, timber cladding"; konteyner: "converted shipping container home"). Lüks beton villa çıkarsa yeniden üret. Yazı/logo/tabela isteme.

**Reels yapısı (render ve hikâye ortak; video.sh yolu, şema `video/ornek-test.json`):** `"video": {"klipler": […], "ses": "seslendirme"}`, `"altyazi": "otomatik"`, sahneler `"tur": "video"` + sonda `"tur": "son"` (son sahne ≥ 3 sn, başlık yorum sorusu). 14–18 sn, 4 sahne (3 video + son), başlık ≤ 8 kelime, sahne ≥ 3 sn. Sahne t'leri ve klip `bit`leri whisper cümle başlangıçlarına göre (klip süresi = sonraki sahne t − bu sahne t). Whisper altyazıda yazım hatası yaparsa `"altyazi_duzelt": {"yanlış": "doğru"}` ekle (kontrol karelerinde altyazıyı oku). "Temsili görüntü" etiketi otomatik gelir. Kontrol kareleri: `tmp/kareN/sNN.jpg` ya da çıktıdan ffmpeg ile 1., 6., 11., 15. sn.
- Rakamlar: ekran kaydı denetimi burada yok → başlık/seslendirme rakamları yalnız `src/data/meta.json` (kaba hesap = m² × m2Medyan, "yaklaşık") ya da rehber/*.md'den; yazmadan önce dosyadan oku.
- Açıklamaya her zaman şu satırı ekle: "🎬 Görüntüler yapay zekâ ile üretilmiş temsili görüntülerdir." (gerçek çekimde ekleme).

**RENDER ev videosu:** konuya uyan ev tipinin 3 planı — (1) dış cephe, drone/yürüyüş yaklaşımı (hook), (2) iç mekân: salon/mutfak gezintisi (bilgi/rakam), (3) yaşam anı: veranda, akşam ışığı, kar ya da bahçe (püf/uyarı) + son kart. Konu: fiyat/kaba hesap, "ne dahil", ev tipi karşılaştırması, kış/yalıtım, m² sorusu.

**İNSANLI MİNİ HİKÂYE (dizi):** Sabit, kurgusal karakterler — **Elif ve Murat** (30'larında bir çift; ilk evlerini arsalarına prefabrik olarak kurmak istiyorlar). Her bölüm tek bir soru: arsa uygun mu, bütçe kaç m²'ye yeter, fiyata ne dahil, ruhsat/kredi, teklif nasıl karşılaştırılır, kurulum günü. Görsel tarifinde karakterleri her seferinde aynı yaz: "Elif: Turkish woman early 30s, shoulder-length dark brown wavy hair, mustard wool coat; Murat: Turkish man early 30s, short dark beard, navy jacket, grey cap". Sahneler: (1) karakterlerin sorunu/sorusu = hook ("Elif ile Murat'ın bütçesi 1 milyon TL: kaç m² ev çıkar?"), (2) sorun/püf (arsada, mutfak masasında hesap, telefonda teklif), (3) cevap (rakam/kural), (4) son: yorum sorusu. Seslendirme anlatıcı ağzından (tek ElevenLabs sesi); karakterlere tırnak içinde replik, platform övgüsü, "PrefabrikTeklif'le ev aldık" gibi müşteri yorumu YAZDIRMA (karakterler gerçek müşteri değildir). Bölüm başlığı açıklamada: "Elif ile Murat ev arıyor · Bölüm N" (N = önceki bölümlerin sayısı + 1; icerik/ dosyalarında "seri": "elif-murat" alanıyla say).
**Firma versiyonu (Cumartesi):** kurgusal üretici **Kemal Usta** (50'lerinde, atölyesinde çelik/prefabrik ev üreten, iş tulumlu). Hook "Prefabrik ev satıyor musunuz?" türü; talep telefonuna/paneline düşer; ücret yok.

## GÜNDE 1 PAYLAŞIM ve YENİ VİDEO STİLİ (15 Aralık 2026, Yusuf Bey: "Paylaşımlarımızı günde 1 adetle sınırlayalım. İçeriklerimizi değiştirelim, video stillerini özellikle; organik erişimimiz 0") — BU BÖLÜM AŞAĞIDAKİ TÜM ESKİ DÜZEN/REELS KURALLARINDAN ÖNCE GELİR

**Neden:** 1–14 Aralık'ta günde 3–4 akış paylaşımı yapıldı; gönderi başına erişim 200–500'de kaldı ve son günlerde 45–280'e düştü. Hesap ~2.800 takipçiye çıktı ama her yeni gönderi aynı kitleye bölünüyor. Animasyonlu metin şablonu + stok (Pexels) klip + yapay seslendirme kalıbı her gün aynı göründüğü için Instagram'ın "özgün içerik" sinyali zayıf; Reels takipçi dışına dağılmıyor.

**Düzen:** Her gün **yalnızca 1 akış paylaşımı**, saat **19:00** (tek dosya: `icerik/YYYY-MM-DD-aksam.json`, `saat` "19:00"; **sabah dosyası YAZILMAZ**). Hikâye olarak yalnızca o günün paylaşımı (Reels'te `story-reels-1` otomatik; tasarımda story-A.jpg). Ayrı hikâye tasarımı yok.
- **Pazartesi, Çarşamba, Cuma, Pazar:** EKRAN KAYDI Reels'i (aşağıda) — ev arayan.
- **Salı:** karusel "kopya kâğıdı" (kaba hesap tablosu / kontrol listesi / fiyata dahil olanlar) — ev arayan. En çok kaydedilen format bu (1 milyon TL'ye kaç m², 8 madde sözleşme).
- **Perşembe:** Drive "Reels ham videolar" klasöründe kullanılmamış GERÇEK çekim varsa onunla Reels (video.sh, "Gerçek videolu Reels"); yoksa ekran kaydı Reels'i.
- **Cumartesi:** haftanın TEK firma içeriği: ekran kaydı Reels'i `/firmalar-icin/` sayfasından (talepler panele nasıl gelir, vergi levhası yeter, ilk ay ücretsiz; ÜCRET YAZMA) — başvuru bağlantısı profilde.
- Akşam dosyasında `tasarimlar` ve `reels`ten yalnız biri dolu olur: Reels günü `"tasarimlar": []`, `medya.tasarim` ve `medya.story` yok, `medya.reels` tek eleman; tasarım günü `"reels": []`, `medya.reels` boş.
- Pexels stok klipleri ve eski animasyonlu şablon Reels'i (foto/sayi/grid/liste/son sahneleri) **artık kullanılmaz** (`stok.json` yalnız Perşembe gerçek video kurgusunda ara kesit olarak, haftada en fazla 1).

**EKRAN KAYDI Reels'i (yeni ana video stili; `ekran.cjs`):** Sitemizin gerçek sayfası telefon ekranında gezilir: kaydırma, rakamların yeşil çerçeveyle vurgulanması, filtreye/düğmeye parmakla dokunma. Üstte koyu bantta sahnenin hook başlığı, altta altyazı, ElevenLabs seslendirmesi. Özgün ve gerçek (stok değil), platformun ne işe yaradığını gösterir, rakamlar ekranda görüldüğü için güven verir.
- Konu = en çok aranan fiyat/bütçe/karşılaştırma soruları (yukarıdaki listeler). Sayfa sitedeki gerçek bir sayfa: ör. `/prefabrik-ev-fiyatlari/100-m2/`, `/prefabrik-ev-fiyatlari/3-1/`, `/tiny-house-fiyatlari/`, `/konteyner-ev-fiyatlari/`, `/celik-ev-fiyatlari/`, `/bungalov-fiyatlari/`, `/ahsap-ev-fiyatlari/`, `/en-ucuz-prefabrik-ev-fiyatlari/`, `/prefabrik-ev-metrekare-fiyatlari/`, `/prefabrik-ev-maliyet-hesaplama/`, `/arazim-uygun-mu/`, `/prefabrik-ev-fiyat-endeksi/`, rehber yazıları (`/rehber/<slug>/`). Önce `node scripts/instagram/sayfa-metni.cjs <sayfa>` ile sayfanın metnini oku; **seslendirme ve altyazıdaki her rakam sayfada o an görünen rakam olur** (uydurma, meta.json'dan farklı rakam yazma). **Otomatik denetim:** ekran.cjs kayıttan sonra başlık ve altyazılardaki her rakamı kaydedilen sayfanın metniyle karşılaştırır; sayfada görünmeyen bir rakam varsa `VERİ:` hatasıyla durur ve video üretilmez (sayfada yazmayan ama doğru olan bir rakam, ör. "72 saat", gerekiyorsa `ekran.serbestRakamlar` listesine yazılır). Yusuf Bey, 15 Aralık: "veriler doğru olsun".
- Hook kalıpları aynen geçerli (şaşırtan kural, tahmin et → cevap sonda, bütçe sorusu, karşılaştırma şoku). Örnekler: "100 m² prefabrik ev kaça çıkar? 28 firmanın 79 modeline baktık", "En ucuz tiny house kaç TL? Sitede sıraladık", "Aynı 3+1 ev: 645 bin mi, 2,2 milyon mu?".
- Süre 13–18 sn, 3–5 sahne (her sahne ≥ 3 sn), sahne başlığı ≤ 8 kelime (`<br><em>…</em>` ile iki ton). Her sahnede `altyazi` = seslendirme cümlesinin RAKAMLA yazılmış kısa hâli ("En ucuzu 556 bin TL, ortancası 980 bin TL."); seslendirmede sayılar yazıyla. Son sahne altyazısı yorum sorusu + "bağlantı profilde".
- `ekran.adimlar`: t (sn), `kaydir` (piksel ya da `"metin:…"`), `vurgula` (`"metin:556 bin TL"`; boş metin vurguyu kaldırır), `dokun` (`"metin:3+1"` — filtre/sıralama düğmesi; sayfa değişirse kayıt yeni sayfada sürer). Vurgu, seslendirmede o rakam söylenirken açılır. İlk 3 sn'de sayfa hareketsiz kalmasın (hafif kaydırma ya da vurgu).
- Örnek ve şema: `scripts/instagram/video/ornek-ekran.json`. uret.sh `ekran` alanlı Reels'i ekran.cjs ile çeker; kontrol kareleri `tmp/kareN/fNNNN.jpg` (saniyede 30 kare; 1., 4., 7., 10., 13. sn karelerine bak).

**Açıklama:** ilk satır hook + ana arama ifadesi; 2–3 kısa satır; tek yorum sorusu; "🔗 Bağlantı profilde: prefabrikteklif.com.tr" (firma: "👉 Ücretsiz başvuru: prefabrikteklif.com.tr/firmalar-icin"); 3–5 hashtag. "48 saat" yazma: teklif süresi **72 saat**.

## Ana ifadeler (en yüksek hacim)

| İfade | Hacim | KD | İçerik fikri (hook) | Veri / sayfa |
|---|---|---|---|---|
| bungalov ev / bungalov evler | 165.000 / 60.500 | 40 / 32 | "Bungalov ev kaça mal olur?" | istatistik.bungalov · /bungalov-fiyatlari/ · rehber/bungalov-ev-nedir |
| prefabrik ev | 90.500 | 54 | "Prefabrik ev alacaksanız önce bunu görün" | firmaSayisi, modelSayisi |
| prefabrik ev fiyatları | 60.500 | 60 | "Prefabrik ev fiyatları 2026: nereden başlıyor?" | istatistik.prefabrik |
| tiny house | 49.500 | 38 | "Tiny house nedir, kaça mal olur?" | istatistik["tiny house"] · rehber/tiny-house-nedir |
| konteyner ev | 40.500 | 16 | "Konteyner ev fiyatları: ne dahil, ne değil?" | istatistik.konteyner |
| hobi bahçesi | 22.200 | 35 | "Hobi bahçesine ev konur mu?" | rehber/bag-evi-yapma-sartlari-2026 · /arazim-uygun-mu/ |
| çelik ev | 22.200 | 14 | "Çelik ev mi, prefabrik mi?" | istatistik.celik |
| ahşap ev | 22.200 | 29 | "Ahşap ev hayali: fiyatı ne?" | istatistik.ahsap |
| çelik konstrüksiyon ev | 18.100 | 19 | "Çelik konstrüksiyon ev nedir?" | /celik-konstruksiyon-ev-fiyatlari/ · rehber/celik-ev-avantajlari-dezavantajlari |
| konteyner ev fiyatları | 14.800 | 17 | "Konteyner ev 2026 fiyatları" | istatistik.konteyner |
| prefabrik ev modelleri | 12.100 | 49 | "En çok bakılan prefabrik ev planları" | /prefabrik-ev-fiyatlari/ |
| çelik ev fiyatları | 12.100 | 24 | "Çelik ev m² fiyatı ne kadar?" | istatistik.celik.m2Medyan |
| bungalov ev fiyatları | 12.100 | 36 | "Bağ evi / bungalov bütçesi" | istatistik.bungalov |
| tiny house fiyat | 9.900 | 15 | "Tiny house fiyatı neye göre değişir?" | istatistik["tiny house"] |
| bağ evi | 8.100 | 31 | "Bağ evi yapma şartları 2026" | rehber/bag-evi-yapma-sartlari-2026 |
| prefabrik ev 3+1 fiyatları | 8.100 + 4.400 | 41–50 | "3+1 prefabrik ev için bütçe" (m² × m2Medyan kaba hesap) | istatistik.prefabrik.m2Medyan |

## Soru / sorun aramaları (bilgi veren, çözüm sunan içerik için en uygunlar)

| İfade | Hacim | KD | İçerik fikri | Kaynak |
|---|---|---|---|---|
| tiny house nedir / ne demek | 4.400 / 1.300 | 13 / 16 | "Tiny house nedir? 15 saniyede" | rehber/tiny-house-nedir |
| prefabrik ev yapım yardımı başvurusu | 3.600 | 8 | "Prefabrik ev yapım yardımı: kim başvurabilir?" | rehber/prefabrik-ev-yapim-yardimi-basvurusu (yalnız oradaki bilgi) |
| anahtar teslim prefabrik ev fiyatları | 3.600 | 53 | "Anahtar teslim ne demek, neler dahil?" | /anahtar-teslim-prefabrik-ev-fiyatlari/ |
| 100 m² ahşap ev fiyatları | 2.400 + 1.300 | 13–20 | "100 m² ahşap ev kaça mal olur?" (kaba hesap) | istatistik.ahsap.m2Medyan |
| 2 katlı / iki katlı prefabrik ev | 2.400 + 2.400 | 27 | "İki katlı prefabrik ev: nelere dikkat?" | /dubleks-prefabrik-ev-fiyatlari/ |
| prefabrik ev desteği | 2.400 | 10 | "Prefabrik ev desteği var mı?" | rehber/prefabrik-ev-yapim-yardimi-basvurusu |
| tiny house 2+1 fiyatları | 2.400 | 33 | "2+1 tiny house olur mu?" | istatistik["tiny house"] |
| 3+1 konteyner ev fiyatları | 2.400 + 1.600 | 20–21 | "3+1 konteyner ev için bütçe" | istatistik.konteyner.m2Medyan |
| tarlaya ev yapılır mı (+ şartları) | 1.900 + 1.000 + 1.000 + 720 | 8–19 | "Tarlaya ev yapılır mı?" | rehber/bag-evi-yapma-sartlari-2026 · /arazim-uygun-mu/ |
| hafif çelik ev | 1.900 | 18 | "Hafif çelik ev nedir?" | rehber/celik-ev-avantajlari-dezavantajlari |
| prefabrik ev içi / konteyner ev içi | 1.900 / 1.600 | 48 / 16 | "Prefabrik ev içi nasıl görünür?" (ic-mekan görseli) | rehber/prefabrik-ev-ici-tasarim · rehber/konteyner-ev-ici-tasarim |
| en ucuz prefabrik ev fiyatları | 1.600 | 53 | "En ucuz prefabrik ev nereden başlıyor?" | istatistik.prefabrik.min · /en-ucuz-prefabrik-ev-fiyatlari/ |
| 50 m² ahşap ev fiyatları / maliyeti | 1.300 + 390 | 4–13 | "50 m² ahşap ev bütçesi" (kaba hesap) | istatistik.ahsap.m2Medyan |
| kktc prefabrik ev | 1.600 | 15 | (yalnız sitede KKTC hizmeti varsa) | — |
| hobi bahçesi evi | 390 | 23 | "Hobi bahçesine konteyner konur mu?" | rehber/bag-evi-yapma-sartlari-2026 |
| tarlaya prefabrik ev yapılır mı | 320 | 5 | "Tarlaya prefabrik ev" | rehber/prefabrik-ev-ruhsati-nasil-alinir |
| tekerlekli tiny house | 480 | 13 | "Tekerlekli tiny house ruhsat ister mi?" | /tekerlekli-tiny-house-fiyatlari/ (yalnız sitedeki bilgi) |

## Kurallar

- Firma ve model sayısı (şu an 150 firma · 585 model) elle yazılmaz: kart metinlerinde `{firmaSayisi}` / `{modelSayisi}` kullanın; meta.json ile uyuşmayan (eski) "N firma" / "N model" çipi varsa ig.py üretimi durdurur. Açıklama (caption) metinlerinde sayıyı meta.json'dan okuyup yazın.

- Fiyat/istatistik yalnızca src/data/meta.json'dan. "Kaba hesap" = m² × istatistik.{tip}.m2Medyan; her zaman "kaba hesap / yaklaşık" diye belirtin ve "{sonKontrolYazi} itibarıyla listemizde" kaynağını gösterin.
- Mevzuat, izin ve destek bilgisi yalnızca sitedeki rehber yazılarından ve /arazim-uygun-mu/ sayfasından alınır; oradaki ihtiyat ifadeleri ("haberlere göre", "il tarım ve orman müdürlüğünden teyit edin") korunur. Yeni hukuki iddia uydurmayın.

## Açılış kampanyası — firma içerikleri (9 Kasım 2026, Yusuf Bey onayladı)

Geçerlilik: `src/pages/firma-kayit.astro` içinde `id="kampanya-kutu"` kutusu durdukça ve Yusuf Bey kampanyanın bittiğini söyleyene kadar.

- **Ne zaman (22 Kasım 2026 güncellemesi, kullanıcı: "haftada 2-3 tane, çok yoğun olmayacak şekilde, içeriklerin %20'si yeterli"):** Firma içerikleri haftalık içeriğin yaklaşık %20'si olur (haftada ~23 içeriğin 5'i). **Pazartesi ve Perşembe akşamı:** 19:00 tasarımı firmalara yönelik "bekleyen müşteri" içeriğidir (ör. "Fiyat bekleyen 20+ müşteri var.", "Prefabrik satan firmalar: panelimizde talepler bekliyor") ve o akşama **ek bir firma Reels'i** eklenir. **Cumartesi akşamı:** 19:00 tasarımı diğer kampanya hook'larıyla (aşağıdaki "Çeşitlilik") firma karuseli ya da teklisidir; firma Reels'i yok. Pazar, Salı, Çarşamba ve Cuma tüm içerikler ev arayanlar içindir. Ev arayan Reels'i her gün yayınlanır ve akşamın İLK Reels'idir (19:20, reels[0]); firma Reels'i ikinci sıradadır (reels[1] → 19:40, hikâyesi 19:55). Firma Reels'i: 18-24 sn, 4-5 sahne, OKUNURLUK kuralları aynen geçerli; hook "Prefabrik ev satıyor musunuz?" türü bir soru; ücret/tutar yok; son sahnede p kullanılmaz; açıklamada "👉 Ücretsiz başvuru: prefabrikteklif.com.tr/firmalar-icin". Örnekler: tasarım + Reels `icerik/2026-11-23-firma.json`, kampanya teklisi `icerik/2026-11-13-aksam.json`.
- **Bekleyen müşteri sayısı:** Sayı yalnızca kullanıcının/Yusuf Bey'in verdiği, tarihli değerdir; panel verisi buradan okunamadığı için sayı UYDURULMAZ ve kendiliğinden artırılmaz. Güncel değer: **"20'den fazla" (20+), 22 Kasım 2026, kullanıcı.** Bu değer 7 günden eskiyse sayı yazmayın ("Panelimizde fiyat bekleyen müşteriler var" deyin) ve bildirimde "bekleyen müşteri sayısını güncelleyin" diye hatırlatın.
- **Söylenebilenler (sitedeki ifadelerle):** İlk 50 firmaya 1 ay ücretsiz üyelik. Kart bilgisi istenmez. Başvuru onaylanınca hemen teklif verilir. Komisyon yok. Devam etmezse hiçbir şey ödemez. Firma sitede "Üye firma" rozetiyle görünür. Talep; il, ev tipi, m², oda sayısı, bütçe, arsa durumu ve başlama zamanıyla firma paneline gelir. Yalnızca hizmet verilen illerden ve üretilen yapı tiplerinden talep gelir. Kayıt telefondan birkaç dakika sürer; yalnızca vergi levhası istenir (referans zorunlu değil), başvuru en geç 1 iş günü içinde onaylanır. Firma fiyat vermeden önce müşteriye panelden soru sorabilir. Ağır çelik yapı (fabrika, depo, hangar) üreticileri de katılabilir.
- **Arama verisi:** Yalnızca şu ifade kullanılır: "Google'da her ay 150 binden fazla 'prefabrik ev' ve 'prefabrik ev fiyatları' araması (Semrush, Kasım 2026)".
- **Yasaklar:** Aylık üyelik tutarı ve reklam fiyatları YİNE yazılmaz. Kalan kontenjan sayısı yazılmaz. "Kurucu üye" denmez.
- **Çeşitlilik:** Her gün aynı kampanya hook'unu tekrarlamayın. Örnek hook'lar:
  - "İlk 50 firmaya 1 ay ücretsiz üyelik."
  - "Kart bilgisi yok, taahhüt yok."
  - "Müşteri aramayın, talepler size gelsin."
  - "Prefabrik ev mi üretiyorsunuz?"
  - "Tiny house üreticileri, ilk ay bizden."
  - "Vergi levhanız yeter, 5 dakikada kaydolun."
  - "Fabrika, depo, hangar yapıyorsanız talepler burada."
- **Başvuru adresi:** Firma içeriklerinin altında alt_sol olarak `prefabrikteklif.com.tr/firmalar-icin` yazılır. Açıklamada "👉 Ücretsiz başvuru: prefabrikteklif.com.tr/firmalar-icin" satırı bulunur (sayfa kampanyayı anlatır ve kayda yönlendirir).

## İçerik yönü — keşfete düşen konular (11 Kasım 2026, Yusuf Bey)

"Ne demek / nedir / nasıl yapılır" gibi sözlük ve süreç anlatımları dikkat çekmiyor, keşfete düşmüyor; bunları Reels hook'u yapmayın.
İnsanların asıl merak ettiği ve öncelik verilecek konular:
- **Fiyat:** "… kaça mal olur?", "… m² kaç TL?", "En ucuz … nereden başlıyor?", kaba hesaplar (meta.json'dan).
- **Püf noktaları / gizli maliyetler:** "Ucuz prefabrik ev neden ucuz?", fiyata dahil olmayanlar (temel, nakliye, KDV, iç bitiş), sözleşmeye yazdırılacaklar.
- **İyi ev ile kötü ev farkı:** panel/profil kalınlığı, yalıtım, doğrama, garanti, firma kontrolü (rehber/prefabrik-ev-alirken-dikkat-edilmesi-gerekenler, rehber/prefabrik-ev-dezavantajlari).
- **Karşılaştırmalar:** "Betonarme mi, çelik ev mi?", "Çelik mi, prefabrik mi?", "Konteyner mi, tiny house mı?" — artı/eksi + fiyat (betonarme fiyatı meta.json'da yok, uydurmayın).
Hook iddialı ya da merak uyandıran bir soru olsun ("… neden ucuz?", "… hangisi mantıklı?", "Bunu sormadan almayın"); her Reels'te en az bir somut rakam ya da somut uyarı bulunsun.

## Seslendirme (12 Kasım 2026, kullanıcı)

- Ses: ElevenLabs "Roxie" (`IuRRIAcbQK5AQk1XevPj`, seslendir.py `VARSAYILAN_SES`; 12 Kasım'da kullanıcı seçti, önceki Gamze Özdemir). Yalnızca kullanıcının ElevenLabs hesabından üretilir.
- Telaffuz: Seslendirmede "kaça mal olur" ifadesindeki "mal"ı, maliyet anlamında değil eşya anlamındaki "mal" gibi okuyor. **Seslendirme metninde "mal olur" kullanmayın**; yerine "kaça çıkar?", "kaç liraya çıkar?" ya da "maliyeti ne kadar?" yazın. Ekrandaki hook başlığı seslendirmeyle aynı olsun (ör. "40 m² bungalov<br><em>kaça çıkar?</em>"). SEO için "kaça mal olur" ifadesi açıklamada (caption) kalabilir.

## Günlük düzen (13 Kasım 2026, kullanıcı)

- Günde **2 tasarım + 1 Reels**. Sabah 10:00: 1 tasarım + hikâye (Reels yok, `"reels": []`). Akşam 19:00: 1 tasarım, 19:20 Reels, ardından hikâyeler. **Pazartesi ve Perşembe** akşamına ek olarak 19:40'ta firma Reels'i gelir (akşam dosyasında `reels` = [ev arayan Reels, firma Reels]; ikisi de ElevenLabs seslendirmeli).
- Akşamın ilk Reels'i her gün ev arayanlara yönelik, en çok aranan ifadelerden birini soran hook'lu bilgi içeriğidir. Firma içerikleri 22 Kasım 2026 düzenine göre (haftalık ~%20): Pazartesi ve Perşembe akşam firma tasarımı + ek firma Reels'i, Cumartesi akşam firma tasarımı (bkz. "Açılış kampanyası — Ne zaman").
- **23 Kasım 2026 (Pazartesi) istisnası — kullanıcı isteği, 22 Kasım:** O günün akşam firma tasarımı ve ek bir firma Reels'i `icerik/2026-11-23-firma.json` dosyasında hazır ve yayın sırasında ("Panelimizde fiyat bekleyen 20+ müşteri var"; 19:00 tasarım, 19:20 firma Reels'i, 19:45/19:50 hikâyeler). Bu yüzden 23 Kasım'da: sabah dosyası normal; `2026-11-23-aksam.json` dosyasında **tasarım yapmayın** (`"tasarimlar": []`, `medya.tasarim` yok/boş, `story` yok), yalnızca günün ev arayan Reels'ini üretin ve akşam dosyasının `saat`ini **"19:40"** yapın (Reels 20:00'de, hikâyesi 20:30'da çıkar). Firma dosyası prefabrik-c ve hero görsellerini kullanıyor; o gün bunları tekrar kullanmayın. `2026-11-23-firma.json` dosyasına dokunmayın.

## Keşfet ve erişim (25 Kasım 2026, kullanıcı: "içerikler hiç erişim almıyor … keşfete düşelim, merak uyandıralım")

**Veri (Mitra Veri Merkezi, 3–24 Kasım, 101 gönderi):** Gönderi başına erişim medyanı ~170; Reels ile karusel neredeyse aynı (~195 / ~190) → Reels takipçi dışına dağıtılmıyor. Kaydetme ortalaması 0,5–1, paylaşım 0,2, yorum 0. Takipçi 192 → 1.092'ye çıktı ama gönderi erişimi artmadı.
En iyiler hep **kısa (≈14 sn), şaşırtıcı bir kural/gerçek veren** Reels'ler: "Tekerlekli tiny house ruhsat ister mi?" (1.347 erişim, 7,9× medyan, 6 paylaşım), "Prefabrik ev kaç yıl dayanır?" (517), "Firma firma gezmeden karşılaştırın" (506), "2+1 prefabrik ev kaça mal olur?" (340), "Prefabrik ev desteği kaç TL?" (299). 18–24 sn'lik, liste sahneli bilgi Reels'leri medyanda kalıyor.

**Her gün önce `scripts/instagram/istatistik/performans.md`'yi güncelle ve oku** (Veri Merkezi'ni Drive'dan .xlsx indir → `python3 scripts/instagram/performans.py <xlsx>`; META_TOKEN'a istatistik izni verilince `istatistik/rapor.md` de dolar ve Reels izlenme süresi gelir). En iyi 8'deki konuların ve kalıpların YENİ açılarını öne al; "En zayıf" listesindeki kalıpları tekrarlama.

**Reels kuralları (ev arayan, reels[0]):**
- Süre **13–17 sn** (OKUNURLUK kuralları aynen: sahne ≥3 sn, liste ≥3,5 sn), 4 sahne, seslendirme **28–38 kelime**. Kısa Reels sonuna kadar izlenir ve tekrar oynar; Instagram'ın en güçlü sinyali bu. Liste sahnesi en fazla bir tane.
- **Hook kalıpları** (birini seç, ilk sahnede ve seslendirmenin ilk cümlesinde aynen):
  1. *Şaşırtan kural:* "Tekerlekli tiny house ruhsat ister mi?", "Tarlaya konteyner koymak yasak mı?", "Prefabrik eve kredi çıkar mı?" — cevap "Evet ama…/Hayır, çünkü…" diye 2. sahnede gelir (yalnızca rehber/*.md'deki bilgi).
  2. *Tahmin et → cevap sonda:* "100 m² çelik ev kaça çıkar? Tahmin edin." → rakam SON sahneden bir önceki "sayi" sahnesinde açılır (kaba hesap, meta.json). Seslendirme: "Tahmininizi yoruma yazın."
  3. *Yanlış bilinen:* "'Prefabrik ev ruhsatsız kurulur' — yanlış." / "'3 günde kurulur' — yarısı doğru."
  4. *Bütçe sorusu:* "500 bin TL'ye hangi ev alınır?" → meta.json min/medyan değerleriyle ev tipleri.
  5. *Karşılaştırma şoku:* "Tiny house'un m²'si prefabrikten neden 4 kat pahalı?" (m2Medyan oranları meta.json'dan hesaplanır).
  "… nedir / ne demek" sözlük hook'u ve "… nelere dikkat etmeli" gibi genel başlık KULLANMA.
- İlk sahne tercihen **"sayi"** (büyük rakam, ör. 38.750 TL/m²) ya da güçlü bir dış cephe fotoğrafı; aynı fotoğrafı arka arkaya günlerde kapak yapma.
- Seslendirmenin son cümlesi tek, kolay cevaplanan bir **yorum sorusu** + "bağlantı profilde": ör. "Siz kaç metrekare düşünüyorsunuz? Yoruma yazın, bağlantı profilde."
- **Her gün en az bir hareketli video sahnesi ("video" türü):** kendi videomuz yoksa `video/stok.json`'daki konuya uyan Pexels klibini kullan (ayrıntı: aşağıdaki "Stok video kütüphanesi" bölümü — bu bölüm de bağlayıcıdır). Tercihen ilk sahne video olsun (hook başlığı videonun üstünde).
- **Gerçek video önceliklidir:** Drive'daki "PrefabrikTeklif — Reels ham videolar" klasöründe (id `1TW1lMMhF63CH-dAqrWMs6Jd60Zjmnk1h`) `scripts/instagram/video/kullanilan.json`'da olmayan bir video varsa akşam reels[0]'ı onunla yap (video.sh; ayrıntı aşağıda).

**Tasarım ve açıklama kuralları:**
- Karusel kapağı bir merak boşluğu açar ("Bu 3 kalemi fiyata yazmayan firmaya dikkat"), son kart **yorum sorusu** ile biter. Kaydedilecek "kopya kâğıdı" formatı (tablo, kontrol listesi, kaba hesap) tercih edilir.
- Açıklama (caption) **kısa**: ilk satır hook + ana arama ifadesi (≤125 karakter), en fazla 2 kısa paragraf, tek soru ("👇 Yoruma yazın: …"), sonra kaydet çağrısı, bağlantı satırı ve 3–5 hashtag. Uzun SEO paragrafları yok.

## Gerçek videolu Reels (video.sh, 25 Kasım 2026)

- Ham videolar Drive klasörüne konur: "PrefabrikTeklif — Reels ham videolar" (`1TW1lMMhF63CH-dAqrWMs6Jd60Zjmnk1h`). Klasör "Bağlantıya sahip herkes görüntüleyebilir" olmalı (video.sh gdown ile indirir). Kullanılan dosya kimlikleri `scripts/instagram/video/kullanilan.json`'a eklenir (aynı video iki kez kullanılmaz; ayrı kesitleri farklı günlerde kullanılabilir — kimlik + kesit yaz).
- Dosya adından içerik anlaşılır: ör. "montaj-celik-ev.mp4" (görüntü, seslendirme ElevenLabs), "yusuf-konusma-ruhsat.mp4" (kamera karşısında anlatım → `"ses": "orijinal"`). Konuşmalı videoda önce whisper ile konuşmayı oku, hook'u konuşmadan seç, en iyi 13–25 sn'lik kesiti `bas`/`bit` ile al.
- Reels öğesi: `"video": {"klipler": [{"kaynak": "drive:<id>", "bas": 0, "bit": 8}, …], "ses": "seslendirme" | "orijinal"}`, `"altyazi": "otomatik"`, sahneler `"tur": "video"` (üstte başlık; altta konuşmadan otomatik altyazı) + isteğe bağlı "sayi"/"liste" ara sahneleri + sonda "son". `"ses": "seslendirme"`de seslendirme/ses_url adımları aynen geçerlidir. uret.sh video'lu Reels'i otomatik video.sh ile üretir; kontrol kareleri `tmp/kareN/sNN.jpg`.
- Görüntülerdeki ev gerçek bir firmanın ürünüyse açıklamada firma adı yazılmaz (izin yoksa); kullanıcının "ortak gönderi" dediği firma olursa adı açıklamaya yazılabilir.

## Stok video kütüphanesi (25 Kasım 2026, kullanıcı: "ücretsiz yerlerden stok indirsene")

- `scripts/instagram/video/stok.json`: Pexels'ten seçilmiş dikey klipler (çoğu 4K, sessiz) (Pexels Lisansı: ücretsiz, ticari kullanım serbest, atıf zorunlu değil; klipler olduğu gibi satılamaz ve içindeki kişiler/markalar bir ürünü onaylıyormuş gibi gösterilemez). Her kayıtta `ad`, `url` (videos.pexels.com dosyası — video.sh `"kaynak"` olarak doğrudan kullanır ve 1080×1920'ye kendisi kırpar), `konu` etiketleri, `sure`, `pexels` bağlantısı var.
- **Ev arayan Reels'inde her gün en az bir "video" sahnesi** olsun: kendi videomuz yoksa konuya uyan stok klip(ler) kullan (ör. tiny house konusu → `tiny-house` etiketli klip; maliyet/kurulum → `santiye`, `iscilik`; ısıtma/kış → `kis`; bütçe/planlama → `plan`; nakliye → `nakliye`). İlk sahne hareketli video olursa Reels daha çok izlenir. Stok klip görüntülerinde ig.py otomatik "Temsili görüntü" etiketi koyar (kaldırma); kendi çekimimizde `"temsili": false`.
- Klip ham haliyle 4K olabilir; Reels'te `bas`/`bit` ile 3–8 sn'lik kesitler kullan (`sure` alanını aşma). Sessiz kliplerde `"ses": "seslendirme"`.
- Aynı stok klip 30 gün içinde en fazla 2 kez kullanılır: kullanınca `video/kullanilan.json`'a `{"stok": ad, "tarih": …}` ekle.
- Stok klipteki ev/kişi gerçek bir firmanın ürünü ya da müşterisi gibi sunulmaz; açıklamada "temsilî görüntü" ifadesi kullanılabilir.
- Kütüphane azalınca (kullanılmamış klip < 8) Pexels'te (`https://www.pexels.com/search/videos/<konu>/?orientation=portrait`) yeni klip bulup aynı yöntemle ekle: `curl -L https://www.pexels.com/download/video/<id>/` → yönlendirdiği videos.pexels.com adresini (`curl -sL -r 0-0 -o /dev/null -w "%{url_effective}" …`) stok.json'a ekle; önce bir kare alıp bak (marka/tabela/yazı olmayan, konuya uyan klip).
