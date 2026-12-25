// Rehber yazılarının listesi: src/content/rehber/*.md + eski .astro yazıları
export interface Yazi { slug: string; url: string; baslik: string; aciklama: string; kategori: string; tarih: string; gorsel: string; sure: number }
const md = import.meta.glob<{ frontmatter: Record<string, any>; rawContent: () => string }>('../content/rehber/*.md', { eager: true });
const kelime = (s: string) => s.split(/\s+/).filter(Boolean).length;
export const KATEGORILER = ['Fiyatlar', 'Ruhsat ve mevzuat', 'Tiny house', 'Arsa ve zemin', 'Karşılaştırma', 'Yaşam ve tasarım'];
import metaRaw from '../data/meta.json';
const eski: Yazi[] = [
  { slug: 'celik-ev-maliyeti', baslik: 'Çelik ev maliyeti: m² fiyatı, 100 m² çelik ev ve gizli kalemler', aciklama: 'Firmaların yayınladığı çelik ev fiyatlarından metrekareye göre maliyet tablosu ve ilan fiyatına dahil olmayan kalemler.', kategori: 'Fiyatlar', tarih: '2026-12-10', gorsel: 'celik', sure: 5 },
  { slug: 'prefabrik-ev-fiyatlari-2026', baslik: `Prefabrik ev fiyatları ${(metaRaw as any).ay}: m² maliyeti ve güncel fiyat aralıkları`, aciklama: 'Firmaların yayınladığı fiyatlardan derlenen ortanca fiyatlar, metrekareye göre fiyat tablosu ve fiyata neyin dahil olduğu.', kategori: 'Fiyatlar', tarih: (metaRaw as any).sonKontrol, gorsel: 'prefabrik', sure: 4 },
  { slug: 'prefabrik-ev-fiyatina-neler-dahil', baslik: 'Prefabrik ev fiyatına neler dahil?', aciklama: 'KDV, nakliye, montaj, zemin betonu ve iç bitiş: teklifleri karşılaştırmadan önce sorulacak kalemler.', kategori: 'Fiyatlar', tarih: '2026-10-28', gorsel: 'montaj', sure: 6 },
  { slug: 'tarlaya-prefabrik-ev-yapilir-mi', baslik: 'Tarlaya prefabrik ev yapılır mı?', aciklama: 'Tarım arazisi, köy yerleşik alanı ve imarlı arsada kurallar; 2026 düzenlemeleri.', kategori: 'Ruhsat ve mevzuat', tarih: '2026-10-28', gorsel: 'prefabrik', sure: 6 },
  { slug: 'tiny-house-ruhsat-o2-belgesi', baslik: 'Tiny house için ruhsat ve O2 belgesi', aciklama: 'Tekerlekli ve sabit tiny house arasındaki fark, O2 tip onay, plaka ve tescil.', kategori: 'Tiny house', tarih: '2026-10-28', gorsel: 'tiny-house', sure: 5 },
  { slug: 'prefabrik-mi-celik-ev-mi', baslik: 'Prefabrik mi, çelik ev mi?', aciklama: 'Yapı sistemi, m² fiyatı ve kullanım amacına göre hangisi size uygun.', kategori: 'Karşılaştırma', tarih: '2026-10-28', gorsel: 'celik', sure: 5 },
].map((y) => ({ ...y, url: `/rehber/${y.slug}/` }));
const yeni: Yazi[] = Object.entries(md).map(([p, m]) => {
  const slug = p.split('/').pop()!.replace(/\.md$/, '');
  const f = m.frontmatter;
  return { slug, url: `/rehber/${slug}/`, baslik: f.baslik, aciklama: f.aciklama, kategori: f.kategori, tarih: f.tarih, gorsel: f.gorsel || 'prefabrik', sure: Math.max(3, Math.round(kelime(m.rawContent()) / 200)) };
});
export const yazilar: Yazi[] = [...yeni, ...eski].sort((a, b) => b.tarih.localeCompare(a.tarih) || a.baslik.localeCompare(b.baslik, 'tr'));

// Sayfaya göre sabit ama sayfadan sayfaya değişen başlangıç noktası (derlemeler arasında aynı kalır)
const tohum = (x: string) => [...x].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7);
const donusumlu = <T,>(l: T[], bas: number, n: number): T[] => Array.from({ length: Math.min(n, l.length) }, (_, i) => l[(bas + i) % l.length]);
const TIP_YAZI: Record<string, RegExp> = {
  'tiny house': /^tiny-house/, celik: /celik/, 'agir-celik': /celik/, konteyner: /konteyner/, bungalov: /bungalov|bag-evi/, ahsap: /bungalov|bag-evi/,
};
const GENEL = yazilar.filter((y) => !/^tiny-house|celik|konteyner|bungalov|bag-evi/.test(y.slug));
/** Ev tipine uygun rehberler: önce tipe özel yazılar, sonra genel yazılardan dönüşümlü seçim. Böylece eski yazılar da site içinden bağlantı alır. */
export function tipRehberi(tip: string, sayfa: string, n = 4): Yazi[] {
  const ozel = TIP_YAZI[tip] ? yazilar.filter((y) => TIP_YAZI[tip].test(y.slug)) : [];
  const h = tohum(sayfa);
  const a = donusumlu(ozel, h, Math.min(ozel.length, Math.ceil(n / 2)));
  return [...a, ...donusumlu(GENEL, h, n - a.length)];
}
/** Yazının altındaki "İlgili yazılar": aynı kategoride listede sonra gelen yazılar (başa döner), yetmezse diğerleri. */
export function ilgiliYazilar(slug: string, kategori: string, n = 4): Yazi[] {
  const ayni = yazilar.filter((y) => y.kategori === kategori);
  const i = ayni.findIndex((y) => y.slug === slug);
  const a = donusumlu(ayni, i + 1, ayni.length).filter((y) => y.slug !== slug).slice(0, n);
  const kalan = yazilar.filter((y) => y.kategori !== kategori);
  return [...a, ...donusumlu(kalan, tohum(slug), n - a.length)];
}
