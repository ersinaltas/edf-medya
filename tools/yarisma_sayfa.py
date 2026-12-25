"""Yarışmalar sayfası parçasını üretir: sayfalar/yarismalar.html
Yarışma bilgileri Apps Script servisinden (program_ayar.json → yarisma_api) çekilip yarisma_veri.json'a yazılır
(sadece herkese açık bilgi + kayıt sayısı; isim vb. yok). Servise ulaşılamazsa eski kopya kullanılır.
Kullanım: python3 tools/yarisma_sayfa.py sayfalar/yarismalar.html"""
import json, os, subprocess, sys, html
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
AYAR = json.load(open(os.path.join(ROOT, 'program_ayar.json')))
API = AYAR.get('yarisma_api', '')
VY = os.path.join(ROOT, 'yarisma_veri.json')
try:
    t = subprocess.run(['curl', '-sSL', '--max-time', '90', API], capture_output=True, text=True).stdout
    d = json.loads(t); assert d.get('ok')
    for y in d['yarismalar']: y.pop('grupKayit', None)          # sayfaya gerekmiyor
    json.dump(d['yarismalar'], open(VY, 'w'), ensure_ascii=False, indent=1)
    print('yarışma: servisten', len(d['yarismalar']), 'yarışma çekildi')
except Exception:
    print('yarışma: servise ulaşılamadı, eski kopya kullanılıyor')
Y = json.load(open(VY)) if os.path.exists(VY) else []
L = json.load(open(os.path.join(ROOT, 'program_listeler.json')))
renk = {s[0].lower(): (s[2].split() or ['#1B2E4A'])[0] for s in L['stil'] if len(s) > 2 and s[2]}
renk.setdefault('lindy hop', renk.get('swing', '#C98B2B')); renk.setdefault('tango', '#8E2A4D')
css = open(os.path.join(ROOT, 'web', 'yarisma.css')).read()
js = open(os.path.join(ROOT, 'web', 'yarisma.js')).read()
veri = json.dumps({'api': API, 'renkler': renk, 'yarismalar': Y}, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
H = ['<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800;900&display=swap">',
     f'<div id="edf-yr" lang="tr"><style>{css}</style>',
     '<div class="hd"><h2>EDF 2027 <span>Yarışmalar</span></h2>'
     '<div class="meta">3–7 Şubat 2027 · Tasigo Hotel, Eskişehir</div></div>',
     '<div class="fl" role="group" aria-label="Kategoriye göre filtrele" hidden></div>',
     '<div class="ls"></div>',
     '<div class="ft">Sorular için <a href="mailto:info@edfturkey.com">info@edfturkey.com</a>. Kayıt bilgilerin yalnızca organizasyon ekibiyle paylaşılır.</div>',
     f'<script type="application/json" class="veri">{veri}</script>',
     f'<script>{js}</script></div>']
open(sys.argv[1], 'w').write(''.join(H))
print('yarışma sayfası:', len(Y), 'yarışma,', os.path.getsize(sys.argv[1]), 'bayt')
