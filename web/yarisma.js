/* EDF yarışmalar sayfası + kayıt formu.
   Yarışma bilgileri "EDF 2027 Yarışma Kayıtları" tablosundaki Yarışmalar sekmesinden, Apps Script servisi üzerinden gelir.
   Kayıt formu veriyi doğrudan servise gönderir; kişisel veri sitede tutulmaz ve hiçbir yerde gösterilmez. */
(function () {
  var hepsi = document.querySelectorAll('#edf-yr');
  var R = hepsi[hepsi.length - 1];
  if (!R || R.getAttribute('data-ok')) return;
  R.setAttribute('data-ok', '1');

  var V = {}; try { V = JSON.parse(R.querySelector('.veri').textContent); } catch (e) {}
  var API = V.api, RENK = V.renkler || {}, ls = R.querySelector('.ls'), fl = R.querySelector('.fl'), secili = '';

  /* Formda sorulabilecek alanlar (servisteki ALAN listesiyle aynı anahtarlar) */
  var ALAN = {
    brans: { e: 'Branş', t: 'secim', z: 1 },
    rol: { e: 'Rol', t: 'tek', z: 1 },
    ad: { e: 'Ad Soyad', t: 'text', ac: 'name', z: 1 },
    dogum: { e: 'Doğum Tarihi', t: 'date', z: 1 },
    okul: { e: 'Dans Okulu / Eğitmen', t: 'text', z: 0, y: 'Örn. Depo Dans / Emre Güler' },
    sehir: { e: 'Şehir', t: 'text', ac: 'address-level2', z: 0 },
    tel: { e: 'Telefon', t: 'tel', ac: 'tel', z: 1, y: '05xx xxx xx xx' },
    eposta: { e: 'E-posta', t: 'email', ac: 'email', z: 1 },
    instagram: { e: 'Instagram', t: 'text', z: 0, y: '@kullaniciadi' },
    partner: { e: 'Partner Ad Soyad', t: 'text', z: 1 },
    takim: { e: 'Takım Adı', t: 'text', z: 1 },
    veli_ad: { e: 'Veli Ad Soyad', t: 'text', z: 1 },
    veli_tel: { e: 'Veli Telefon', t: 'tel', ac: 'tel', z: 1, y: '05xx xxx xx xx' },
    veli_eposta: { e: 'Veli E-posta', t: 'email', ac: 'email', z: 1 },
    vy_tel: { e: 'Telefon (Veli / Yarışmacı)', t: 'tel', ac: 'tel', z: 1, y: '05xx xxx xx xx' },
    vy_eposta: { e: 'E-posta (Veli / Yarışmacı)', t: 'email', ac: 'email', z: 1, y: 'ornek@mail.com' },
    foto_onay: { e: 'Yarışma sırasında çekilen fotoğraf ve videoların EDF’nin tanıtım kanallarında kullanılmasına izin veriyorum.', t: 'onay', z: 0 }
  };
  var DURUM = { acik: 'Kayıtlar açık', yakinda: 'Kayıtlar yakında', kapali: 'Kayıtlar kapalı', sure: 'Kayıt süresi doldu', dolu: 'Kontenjan doldu' };
  var AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function parlak(h) { h = String(h || '').replace('#', ''); if (h.length !== 6) return 0; var r = parseInt(h.substr(0, 2), 16) / 255, g = parseInt(h.substr(2, 2), 16) / 255, b = parseInt(h.substr(4, 2), 16) / 255; return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  function tarihYaz(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? (+m[3]) + ' ' + AY[+m[2] - 1] + ' ' + m[1] : s; }
  function kids(y) { return y.alanlar.indexOf('veli_ad') >= 0 || /kids/i.test(y.kategori); }

  function kvkkMetni(y) {
    return 'KİŞİSEL VERİLERİN KORUNMASI · AYDINLATMA METNİ (özet)\n\n' +
      'Veri sorumlusu: EDF · Eskişehir Dans Festivali (info@edfturkey.com).\n' +
      'İşlenen veriler: Formda verdiğin ' + y.alanlar.filter(function (a) { return ALAN[a] && ALAN[a].t !== 'onay'; }).map(function (a) { return ALAN[a].e.toLocaleLowerCase('tr'); }).join(', ') + ' bilgileri.\n' +
      'Amaç: ' + y.ad + ' kaydının alınması, yaş grubunun belirlenmesi, yarışma organizasyonu ve seninle iletişim kurulması.\n' +
      'Saklama: Bilgiler yalnızca organizasyon ekibinin erişebildiği kapalı bir tabloda tutulur, üçüncü kişilerle paylaşılmaz ve festival sonrasında makul süre içinde silinir.\n' +
      'Haklar: KVKK 11. madde kapsamındaki haklarını (bilgi alma, düzeltme, silme vb.) info@edfturkey.com adresine yazarak kullanabilirsin.';
  }

  function alanHtml(y, a) {
    var t = ALAN[a]; if (!t) return '';
    var id = 'yr-' + y.kod + '-' + a;
    if (t.t === 'tek') return '<div class="al gen"><span class="lb">' + esc(t.e) + '</span><div class="sc">' +
      (y.roller || []).map(function (b) { var dolu = (y.rolDolu || []).indexOf(b) >= 0; return '<label' + (dolu ? ' class="dl"' : '') + '><input type="radio" name="' + a + '" value="' + esc(b) + '"' + (dolu ? ' disabled' : '') + '><span lang="en">' + esc(b) + (dolu ? ' · doldu' : '') + '</span></label>'; }).join('') + '</div><span class="hm"></span></div>';
    if (t.t === 'secim') return '<div class="al gen"><span class="lb">' + esc(t.e) + ' <em>(birden fazla seçebilirsin)</em></span><div class="sc">' +
      (y.branslar || []).map(function (b) { return '<label><input type="checkbox" name="' + a + '" value="' + esc(b) + '"><span lang="en">' + esc(b) + '</span></label>'; }).join('') + '</div><span class="hm"></span></div>';
    if (t.t === 'onay') return '<label class="on"><input type="checkbox" name="' + a + '"><span>' + esc(t.e) + '</span></label>';
    var ek = a === 'dogum' ? ' max="' + new Date().toISOString().slice(0, 10) + '" min="1930-01-01"' : '';
    return '<div class="al"><label class="lb" for="' + id + '">' + esc(t.e) + (t.z ? '' : ' <em>(isteğe bağlı)</em>') + '</label>' +
      '<input id="' + id + '" name="' + a + '" type="' + t.t + '"' + (t.ac ? ' autocomplete="' + t.ac + '"' : '') + (t.y ? ' placeholder="' + esc(t.y) + '"' : '') + (t.z ? ' required' : '') + ek + ' maxlength="120">' +
      (a === 'dogum' && y.gruplar.length ? '<span class="gr" aria-live="polite"></span>' : '') + '<span class="hm"></span></div>';
  }

  function kart(y) {
    var rk = String(y.stil || '').split(/\s*[\/,&]\s*/).map(function (s) { return RENK[s.toLocaleLowerCase('tr')]; }).filter(Boolean);
    var renk = rk[0] || '#1B2E4A', zemin = rk.length > 1 ? 'linear-gradient(120deg,' + rk.join(',') + ')' : renk;
    var acik = y.durum === 'acik';
    var bilgi = [];
    bilgi.push(['Tarih · Saat', y.gun || y.saat ? [y.gun, y.saat].filter(Boolean).join(' · ') : 'Yakında açıklanacak']);
    if (y.salon) bilgi.push(['Salon', y.salon]);
    if (y.sonKayit) bilgi.push(['Son kayıt', tarihYaz(y.sonKayit)]);
    if (y.rolKontenjan) bilgi.push(['Kontenjan', (y.roller || []).map(function (b) { return y.rolKontenjan + ' ' + b; }).join(' · ')]);
    if (y.ucret) bilgi.push(['Kayıt ücreti', y.ucret]);
    var kisa = y.alanlar.filter(function (a) { return ALAN[a] && ALAN[a].t !== 'onay'; });
    var onaylar = y.alanlar.filter(function (a) { return ALAN[a] && ALAN[a].t === 'onay'; });
    return '<article class="k" data-kod="' + esc(y.kod) + '">' +
      '<div class="kb" style="--k:' + zemin + ';--kt:' + (parlak(renk) > 0.6 ? '#1B2E4A' : '#fff') + '"><div class="et">' +
      (y.stil ? '<span lang="en">' + esc(y.stil) + '</span>' : '') + (y.kategori ? '<span lang="en">' + esc(y.kategori) + '</span>' : '') +
      '<span class="d-' + y.durum + '">' + DURUM[y.durum] + '</span></div><h3 lang="en">' + esc(y.ad) + '</h3></div>' +
      '<div class="ki">' + (y.aciklama ? '<p class="ac">' + esc(y.aciklama) + '</p>' : '') +
      '<div class="bl">' + bilgi.map(function (b) { return '<div><small>' + b[0] + '</small><b>' + esc(b[1]) + '</b></div>'; }).join('') + '</div>' +
      (y.gruplar.length ? '<div class="yg">' + y.gruplar.map(function (g) { return '<span>' + esc(g.ad) + '</span>'; }).join('') + '</div>' : '') +
      (acik ? '' : '<button type="button" class="kk" disabled>' + DURUM[y.durum] + '</button>') +
      (y.gruplar.length && y.yasYili ? '<div class="not">Yaş grubu doğum yılına göre otomatik belirlenir (' + y.yasYili + ' − doğum yılı).</div>' : '') +
      (acik ? '<form novalidate><div class="fg">' + kisa.map(function (a) { return alanHtml(y, a); }).join('') +
        '<input class="hp" type="text" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        onaylar.map(function (a) { return alanHtml(y, a); }).join('') +
        '<label class="on kvkk"><input type="checkbox" name="kvkk"><span>' + (kids(y) ? 'Velisi olarak çocuğumun bu yarışmaya katılmasına izin veriyorum ve ' : '') +
        '<button type="button" class="lnk">KVKK Aydınlatma Metni</button>’ni okudum, kişisel verilerin bu amaçla işlenmesini onaylıyorum.</span></label>' +
        '<div class="kv">' + esc(kvkkMetni(y)) + '</div>' +
        '<div class="gn"><button type="submit" class="kk"><span class="yk"></span>Kaydı Tamamla</button><span class="gm" role="alert"></span></div></div></form>' +
        '<div class="bs" role="status"><div class="ik">🎉</div><h4>Kaydın alındı</h4><div class="no"></div><p class="bt"></p><p>Bu numarayı not al. Yarışma saati ve detaylar bu sayfada duyurulacak.</p><button type="button" class="yeni">Yeni kayıt yap</button></div>' : '') +
      '</div></article>';
  }

  /* ---- yaş grubu ---- */
  function grupBul(y, tarih) {
    var m = String(tarih || '').match(/^(\d{4})-\d{2}-\d{2}$/); if (!m) return null;
    var yas = (y.yasYili || new Date().getFullYear()) - (+m[1]);
    var g = y.gruplar.filter(function (x) { return yas >= x.min && yas <= x.max; })[0];
    return { yas: yas, g: g };
  }

  function bagla(k, y) {
    var f = k.querySelector('form'), dg = f && f.querySelector('[name=dogum]'), gr = f && f.querySelector('.gr');
    if (!f) return;
    var lnk = f.querySelector('.lnk'); if (lnk) lnk.addEventListener('click', function (e) { e.preventDefault(); f.querySelector('.kv').classList.toggle('v'); });
    if (dg && gr) dg.addEventListener('input', function () {
      var s = grupBul(y, dg.value);
      gr.className = 'gr';
      if (!s) { gr.textContent = ''; return; }
      if (s.g) { gr.textContent = 'Yaş grubu: ' + s.g.ad + ' ✓'; gr.className = 'gr v'; }
      else { gr.textContent = y.yasYili + ' yılında ' + s.yas + ' yaş · bu yarışmanın yaş aralığı dışında'; gr.className = 'gr v x'; }
    });
    f.addEventListener('input', function (e) { f.querySelector('.gm').textContent = ''; var al = e.target.closest('.al,.on'); if (al) { al.classList.remove('hata'); var h = al.querySelector('.hm'); if (h) h.textContent = ''; } });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (f.classList.contains('gonderiyor')) return;
      var veri = {}, ilk = null, gm = f.querySelector('.gm'); gm.textContent = '';
      function hata(el, m) { var al = el.closest('.al,.on'); al.classList.add('hata'); var h = al.querySelector('.hm'); if (h) h.textContent = m; if (!ilk) ilk = el; }
      y.alanlar.forEach(function (a) {
        var t = ALAN[a], el = f.querySelector('[name="' + a + '"]'); if (!t || !el) return;
        if (t.t === 'tek') { var sx = f.querySelector('[name="' + a + '"]:checked'); veri[a] = sx ? sx.value : ''; if (!veri[a] && t.z) hata(el, 'Rolünü seç.'); return; }
        if (t.t === 'secim') { veri[a] = [].map.call(f.querySelectorAll('[name="' + a + '"]:checked'), function (x) { return x.value; }); if (!veri[a].length && t.z) hata(el, 'En az bir branş seç.'); return; }
        if (t.t === 'onay') { veri[a] = el.checked; return; }
        var v = el.value.trim(); veri[a] = v;
        if (!v) { if (t.z) hata(el, 'Bu alan zorunlu.'); return; }
        if (t.t === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) hata(el, 'E-posta adresini kontrol et.');
        if (t.t === 'tel') { var r = v.replace(/\D/g, ''); if (r.length < 10 || r.length > 13) hata(el, 'Telefon numarasını kontrol et.'); }
        if (t.t === 'date' && y.gruplar.length) { var s = grupBul(y, v); if (!s) hata(el, 'Tarihi kontrol et.'); else if (!s.g) hata(el, 'Bu yarışmanın yaş aralığına uymuyor.'); }
      });
      var kv = f.querySelector('[name=kvkk]'); veri.kvkk = kv.checked;
      if (!kv.checked) hata(kv, '');
      if (ilk) { gm.textContent = 'Lütfen işaretli alanları kontrol et.'; ilk.focus(); return; }

      f.classList.add('gonderiyor'); var btn = f.querySelector('[type=submit]'); btn.disabled = true;
      fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ kod: y.kod, veri: veri, hp: f.querySelector('[name=hp]').value }) })
        .then(function (r) { return r.json(); })
        .then(function (c) {
          if (!c.ok) { gm.textContent = c.hata || 'Kayıt alınamadı, tekrar dene.'; return; }
          k.querySelector('.bs .no').textContent = c.no;
          k.querySelector('.bs .bt').textContent = (veri.ad || '') + (c.grup ? ' · ' + c.grup : '') + ' · ' + y.ad;
          k.classList.add('tamam'); f.reset(); if (gr) gr.className = 'gr';
          k.querySelector('.bs').scrollIntoView({ behavior: 'smooth', block: 'center' });
        })
        .catch(function () { gm.textContent = 'Bağlantı hatası. İnternetini kontrol edip tekrar dene; sorun sürerse info@edfturkey.com’a yaz.'; })
        .then(function () { f.classList.remove('gonderiyor'); btn.disabled = false; });
    });
    k.querySelector('.bs .yeni').addEventListener('click', function () { k.classList.remove('tamam'); var i = f.querySelector('input:not(.hp)'); if (i) i.focus(); });
  }

  /* ---- çizim ---- */
  var imza = '';
  function ciz(liste) {
    var yeni = JSON.stringify(liste);
    if (yeni === imza) return;
    /* biri formu dolduruyorsa sayfayı altından çekip alma */
    if (imza && [].some.call(R.querySelectorAll('.k form input'), function (i) { return i.value && i.type !== 'checkbox'; })) return;
    imza = yeni;
    var kat = []; liste.forEach(function (y) { if (y.kategori && kat.indexOf(y.kategori) < 0) kat.push(y.kategori); });
    fl.hidden = kat.length < 2 || liste.length < 4;
    fl.innerHTML = '<button type="button" data-k="" class="' + (secili ? '' : 'on') + '">Tümü</button>' + kat.map(function (c) { return '<button type="button" lang="en" data-k="' + esc(c) + '" class="' + (secili === c ? 'on' : '') + '">' + esc(c) + '</button>'; }).join('');
    var gor = liste.filter(function (y) { return !secili || y.kategori === secili; });
    ls.innerHTML = gor.length ? gor.map(kart).join('') : '<div class="bos">Yarışmalar yakında açıklanacak.</div>';
    gor.forEach(function (y) { bagla(ls.querySelector('[data-kod="' + y.kod + '"]'), y); });
    if (location.hash) { var h = ls.querySelector('[data-kod="' + location.hash.slice(1).toUpperCase() + '"]'); if (h) h.scrollIntoView({ block: 'start' }); }
  }
  fl.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; secili = b.getAttribute('data-k'); imza = ''; ciz(V.yarismalar || []); });

  ciz(V.yarismalar || []);
  if (API && window.fetch) fetch(API).then(function (r) { return r.json(); }).then(function (d) { if (d && d.ok) { V.yarismalar = d.yarismalar; ciz(d.yarismalar); } }).catch(function () {});
})();
