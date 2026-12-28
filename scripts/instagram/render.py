#!/usr/bin/env python3
"""Render klipleri — Google Veo (Gemini API). GitHub Actions'ta çalışır (render.yml).

28 Aralık 2026, kullanıcı: "Hepsini aynı tarzda yapma … gerçek render videoları yap, insanlarla ilgili
animasyonel yap, farklılaştır içerikleri" — Higgsfield kredisi yok; "Gemini'den falan yap gerekirse".

Ne yapar: bugünün ve sonraki günlerin scripts/instagram/icerik/*.json dosyalarında
  "reels": [{ …, "render": {"klipler": [{"prompt": "…", "sure": 8}, …]} }]
olan ve henüz "url"si bulunmayan her klip için Veo ile 9:16 video üretir, GitHub sürümüne
(release "render-klipleri") yükler ve klibe "url" yazar. Günlük içerik görevi bu adresleri
reels[].video.klipler'e koyar; video.sh ElevenLabs sesi, başlık ve altyazıyla birleştirir.
Klip üretilemezse klibe "hata" yazılır (görev o gün ücretsiz yönteme döner).

Gerekenler: GEMINI_API_KEY sırrı (Google AI Studio anahtarı; Veo için faturalandırma açık olmalı).
Model: VEO_MODEL değişkeni (yoksa aşağıdaki sırayla denenir).
Kullanım: python3 scripts/instagram/render.py   → yüklenecek dosyalar render-cikti/ altına yazılır.
"""
import datetime, glob, json, os, pathlib, sys, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
ICERIK = ROOT / 'scripts' / 'instagram' / 'icerik'
CIKTI = ROOT / 'render-cikti'
SURUM = 'https://github.com/Melsey20/prefabrikteklif/releases/download/render-klipleri/'
API = 'https://generativelanguage.googleapis.com/v1beta/'
KEY = os.environ.get('GEMINI_API_KEY', '').strip()
MODELLER = [m for m in [os.environ.get('VEO_MODEL', '').strip(),
                        'veo-3.1-fast-generate-preview', 'veo-3.1-generate-preview',
                        'veo-3.1-fast-generate-001', 'veo-3.1-generate-001',
                        'veo-4.0-fast-generate-preview', 'veo-4.0-generate-preview',
                        'veo-4.0-fast-generate-001', 'veo-4.0-generate-001',
                        'veo-3.0-fast-generate-001', 'veo-3.0-generate-001', 'veo-2.0-generate-001'] if m]
EK = (' Vertical 9:16 video, photorealistic, natural light, smooth steady camera. '
      'No text, no captions, no logos, no watermarks. Ambient sound only, no dialogue, no music.')


class Hata(Exception):
    pass


def istek(url, govde=None, ham=False):
    req = urllib.request.Request(url, method='POST' if govde is not None else 'GET',
                                 data=json.dumps(govde).encode() if govde is not None else None,
                                 headers={'x-goog-api-key': KEY, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            b = r.read()
            return b if ham else json.loads(b)
    except urllib.error.HTTPError as e:
        raise Hata(f'HTTP {e.code}: {e.read().decode(errors="replace")[:400]}') from None


def uret(prompt, sure):
    """Veo ile bir klip üretir, mp4 baytlarını ve kullanılan modeli döndürür."""
    son_hata = None
    for model in MODELLER:
        # Önce tam parametreler, model desteklemezse sadeleştirilmiş parametreler
        for prm in ({'aspectRatio': '9:16', 'durationSeconds': int(sure), 'resolution': '720p'},
                    {'aspectRatio': '9:16', 'durationSeconds': int(sure)},
                    {'aspectRatio': '9:16'}):
            try:
                op = istek(f'{API}models/{model}:predictLongRunning',
                           {'instances': [{'prompt': prompt + EK}], 'parameters': prm})
            except Hata as e:
                son_hata = f'{model}: {e}'
                if 'HTTP 404' in str(e):
                    print('yok:', model)
                    break            # model yok → sıradaki model
                if 'HTTP 400' in str(e):
                    continue         # parametre desteklenmiyor → sadeleştir
                raise Hata(son_hata)  # 401/403/429 vb.: anahtar, faturalandırma ya da kota
            ad = op['name']
            for _ in range(60):      # en fazla ~10 dk
                time.sleep(10)
                op = istek(API + ad)
                if op.get('done'):
                    break
            if not op.get('done'):
                raise Hata(f'{model}: zaman aşımı')
            if op.get('error'):
                raise Hata(f'{model}: {json.dumps(op["error"], ensure_ascii=False)[:400]}')
            cevap = op.get('response', {}).get('generateVideoResponse', {})
            ornek = cevap.get('generatedSamples') or []
            if not ornek:
                raise Hata(f'{model}: video dönmedi (güvenlik filtresi?) {json.dumps(cevap, ensure_ascii=False)[:300]}')
            return istek(ornek[0]['video']['uri'], ham=True), model
    raise Hata(son_hata or 'model bulunamadı')


def kontrol():
    """Anahtar tanımlı mı, Veo modelleri bu anahtarla görünüyor mu? (ücretsiz çağrı, video üretmez)"""
    if not KEY:
        sys.exit('ANAHTAR_YOK: GEMINI_API_KEY sırrı tanımlı değil.')
    try:
        ham, tok = [], ''
        for _ in range(20):  # sayfalı liste: nextPageToken bitene kadar
            cev = istek(f'{API}models?pageSize=1000' + (f'&pageToken={tok}' if tok else ''))
            ham += cev.get('models', []); tok = cev.get('nextPageToken', '')
            if not tok: break
        for v in ('v1beta', 'v1alpha', 'v1'):
            try:
                ek = istek(f'https://generativelanguage.googleapis.com/{v}/models?pageSize=1000').get('models', [])
                print(f'{v}: {len(ek)} model; veo: {[m["name"] for m in ek if "veo" in m["name"]]}')
            except Hata as e:
                print(f'{v}: {e}')
        modeller = [m['name'].split('/')[-1] for m in ham]
        for m in ham:
            if any(k in m['name'] for k in ('veo', 'omni', 'video')):
                print('  ', m['name'], m.get('supportedGenerationMethods'), (m.get('description') or '')[:160])
    except Hata as e:
        sys.exit(f'ANAHTAR_HATALI: {e}')
    veo = [m for m in modeller if m.startswith('veo')]
    print(f'Anahtarın gördüğü {len(modeller)} model:', ', '.join(modeller))
    print('Veo modelleri:', ', '.join(veo) or 'yok')
    if not veo:
        sys.exit('VEO_YOK: anahtar çalışıyor ama Veo modeli görünmüyor (faturalandırma açık mı?).')
    print('ANAHTAR_OK')


def deneme(prompt):
    """Tek deneme klibi üretir (render-cikti/deneme-<zaman>.mp4); hata metnini olduğu gibi yazar."""
    CIKTI.mkdir(exist_ok=True)
    try:
        mp4, model = uret(prompt, 8)
    except Hata as e:
        sys.exit(f'DENEME_HATA: {e}')
    ad = 'deneme-' + time.strftime('%Y%m%d-%H%M') + '.mp4'
    (CIKTI / ad).write_bytes(mp4)
    print('DENEME_OK', ad, len(mp4), 'bayt', model, SURUM + ad)


def main():
    if '--kontrol' in sys.argv:
        return kontrol()
    if '--deneme' in sys.argv:
        return deneme(sys.argv[sys.argv.index('--deneme') + 1])
    CIKTI.mkdir(exist_ok=True)
    bugun = (datetime.datetime.utcnow() + datetime.timedelta(hours=3)).strftime('%Y-%m-%d')
    uretilen = hatali = 0
    for f in sorted(glob.glob(str(ICERIK / '*.json'))):
        p = pathlib.Path(f); d = json.loads(p.read_text())
        if str(d.get('tarih', '')) < bugun:
            continue
        R = d.get('reels') or []
        liste = [R] if isinstance(R, dict) else R
        degisti = False
        for k, r in enumerate(liste, 1):
            for i, c in enumerate((r.get('render') or {}).get('klipler') or [], 1):
                if c.get('url') or c.get('hata') or not c.get('prompt'):
                    continue
                if not KEY:
                    c['hata'] = 'GEMINI_API_KEY sırrı tanımlı değil'; degisti = True; hatali += 1
                    print(p.name, k, i, c['hata']); continue
                try:
                    mp4, model = uret(c['prompt'], c.get('sure', 8))
                    if len(mp4) < 20000:
                        raise Hata(f'çok küçük video ({len(mp4)} bayt)')
                    ad = f'{p.stem}-r{k}-{i}.mp4'
                    (CIKTI / ad).write_bytes(mp4)
                    c['url'] = SURUM + ad; c['model'] = model
                    uretilen += 1; print('render:', ad, len(mp4), 'bayt', model)
                except Hata as e:
                    c['hata'] = str(e)[:500]; hatali += 1
                    print('HATA', p.name, k, i, c['hata'])
                degisti = True
        if degisti:
            p.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    print(f'RENDER_OK {uretilen} hata {hatali}')


if __name__ == '__main__':
    main()
