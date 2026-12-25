/**
 * EDF 2027 · Yarışma Kayıt Servisi (Google Apps Script)
 * "EDF 2027 Yarışma Kayıtları" tablosuna bağlıdır (Uzantılar → Apps Script).
 *
 *  GET  …/exec            → sitedeki sayfa için yarışma bilgileri + kayıt sayıları (isim YOK)
 *  POST …/exec            → sitedeki formdan gelen kaydı kontrol eder, ilgili sekmeye yazar, kayıt no döner
 *
 * Kişisel veriler sadece bu tabloda kalır; GET cevabında asla isim/doğum tarihi/telefon yoktur.
 */

var AYAR = {
  YARISMA_SEKMESI: 'Yarışmalar',
  ONAY_MAILI: false,          // true: kayıt olana (veli e-postasına) onay maili gider
  BILDIRIM_MAILI: '',         // örn. 'info@edfturkey.com' → her yeni kayıtta bildirim; boşsa gönderilmez
  SAAT_DILIMI: 'Europe/Istanbul'
};

/* Formda sorulabilecek alanlar. Yarışmalar sekmesindeki "Alanlar" sütununa bu anahtarlar yazılır. */
var ALAN = {
  brans:       { baslik: 'Branş',                  zorunlu: true,  tur: 'secim' },  /* seçenekler: Yarışmalar → Branşlar */
  rol:         { baslik: 'Rol',                    zorunlu: true,  tur: 'tek' },    /* tek seçim: Yarışmalar → Roller (boşsa Leader; Follower) */
  ad:          { baslik: 'Ad Soyad',               zorunlu: true,  tur: 'metin' },
  dogum:       { baslik: 'Doğum Tarihi',           zorunlu: true,  tur: 'tarih' },
  okul:        { baslik: 'Dans Okulu / Eğitmen',   zorunlu: false, tur: 'metin' },
  sehir:       { baslik: 'Şehir',                  zorunlu: false,  tur: 'metin' },
  tel:         { baslik: 'Telefon',                zorunlu: true,  tur: 'tel' },
  eposta:      { baslik: 'E-posta',                zorunlu: true,  tur: 'eposta' },
  instagram:   { baslik: 'Instagram',              zorunlu: false, tur: 'metin' },
  partner:     { baslik: 'Partner Ad Soyad',       zorunlu: true,  tur: 'metin' },
  takim:       { baslik: 'Takım Adı',              zorunlu: true,  tur: 'metin' },
  veli_ad:     { baslik: 'Veli Ad Soyad',          zorunlu: true,  tur: 'metin' },
  veli_tel:    { baslik: 'Veli Telefon',           zorunlu: true,  tur: 'tel' },
  veli_eposta: { baslik: 'Veli E-posta',           zorunlu: true,  tur: 'eposta' },
  vy_tel:      { baslik: 'Telefon (Veli / Yarışmacı)', zorunlu: true, tur: 'tel' },
  vy_eposta:   { baslik: 'E-posta (Veli / Yarışmacı)', zorunlu: true, tur: 'eposta' },
  foto_onay:   { baslik: 'Foto/Video Onayı',       zorunlu: false, tur: 'onay' }
};

/* ---------------- yardımcılar ---------------- */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function hata_(m) { return json_({ ok: false, hata: m }); }
function kirp_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function sade_(s) { return kirp_(s).toLocaleLowerCase('tr'); }
/* Tabloya formül sızmasın: = + - @ ile başlayan metnin başına ' koy */
function guvenli_(v) { v = String(v == null ? '' : v); return /^[=+\-@]/.test(v) ? "'" + v : v; }

function yarismalar_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(AYAR.YARISMA_SEKMESI);
  var v = sh.getDataRange().getValues(), bas = v.shift().map(kirp_);
  var k = function (ad) { return bas.indexOf(ad); };
  return v.filter(function (r) { return kirp_(r[k('Kod')]); }).map(function (r) {
    var al = function (ad) { var i = k(ad); return i < 0 ? '' : r[i]; };
    var gruplar = String(al('Yaş Grupları') || '').split(';').map(function (g) {
      var m = g.match(/^\s*(.+?)\s*=\s*(\d+)\s*-\s*(\d+)\s*$/);
      return m ? { ad: m[1], min: +m[2], max: +m[3] } : null;
    }).filter(Boolean);
    var son = al('Son Kayıt');
    return {
      kod: kirp_(al('Kod')).toUpperCase(), ad: kirp_(al('Yarışma')), stil: kirp_(al('Stil')), kategori: kirp_(al('Kategori')),
      aciklama: String(al('Açıklama') || '').trim(), gun: kirp_(al('Gün')), saat: kirp_(al('Saat')), salon: kirp_(al('Salon')),
      yasYili: +al('Yaş Yılı') || 0, gruplar: gruplar,
      alanlar: String(al('Alanlar') || '').split(',').map(kirp_).filter(function (a) { return ALAN[a]; }),
      sonKayit: son instanceof Date ? Utilities.formatDate(son, AYAR.SAAT_DILIMI, 'yyyy-MM-dd') : kirp_(son),
      branslar: String(al('Branşlar') || '').split(';').map(kirp_).filter(String),
      roller: (String(al('Roller') || '').split(';').map(kirp_).filter(String).length ? String(al('Roller')).split(';').map(kirp_).filter(String) : ['Leader', 'Follower']),
      rolKontenjan: +al('Rol Kontenjanı') || 0,
      kontenjan: +al('Kontenjan') || 0, ucret: kirp_(al('Ücret')), durum: kirp_(al('Durum')) || 'Açık',
      sekme: kirp_(al('Kayıt Sekmesi')) || kirp_(al('Kod')), sira: +al('Sıra') || 99
    };
  }).sort(function (a, b) { return a.sira - b.sira; });
}

function sekme_(y) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(y.sekme);
  if (!sh) {
    sh = ss.insertSheet(y.sekme);
    var bas = ['Kayıt No', 'Kayıt Zamanı'];
    y.alanlar.forEach(function (a) { bas.push(ALAN[a].baslik); if (a === 'dogum' && y.gruplar.length) bas.push('Yaş Grubu'); });
    bas.push(kidsMi_(y) ? 'Veli ve KVKK Onayı' : 'KVKK Onayı', 'Durum', 'Not');
    sh.getRange(1, 1, 1, bas.length).setValues([bas]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function kidsMi_(y) { return y.alanlar.indexOf('veli_ad') >= 0; }

function kayitSayisi_(y) {
  var sh = SpreadsheetApp.getActive().getSheetByName(y.sekme);
  if (!sh || sh.getLastRow() < 2) return { toplam: 0, gruplar: {}, roller: {} };
  var v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues(), bas = v.shift().map(kirp_);
  var d = bas.indexOf('Durum'), g = bas.indexOf('Yaş Grubu'), ro = bas.indexOf('Rol'), s = { toplam: 0, gruplar: {}, roller: {} };
  v.forEach(function (r) {
    if (!kirp_(r[0]) || (d >= 0 && sade_(r[d]) === 'iptal')) return;
    s.toplam++;
    if (g >= 0 && r[g]) s.gruplar[r[g]] = (s.gruplar[r[g]] || 0) + 1;
    if (ro >= 0 && r[ro]) s.roller[r[ro]] = (s.roller[r[ro]] || 0) + 1;
  });
  return s;
}

/* Kayıt açık mı? 'acik' | 'kapali' | 'yakinda' | 'sure' | 'dolu' */
function durum_(y, say) {
  var d = sade_(y.durum);
  if (d === 'kapalı' || d === 'kapali') return 'kapali';
  if (d === 'yakında' || d === 'yakinda') return 'yakinda';
  if (y.sonKayit && /^\d{4}-\d{2}-\d{2}$/.test(y.sonKayit)) {
    var bugun = Utilities.formatDate(new Date(), AYAR.SAAT_DILIMI, 'yyyy-MM-dd');
    if (bugun > y.sonKayit) return 'sure';
  }
  if (y.kontenjan && say.toplam >= y.kontenjan) return 'dolu';
  if (y.rolKontenjan && y.alanlar.indexOf('rol') >= 0 && y.roller.every(function (x) { return (say.roller[x] || 0) >= y.rolKontenjan; })) return 'dolu';
  return 'acik';
}

/* ---------------- GET: sitedeki sayfa için herkese açık bilgi ---------------- */
function doGet() {
  var liste = yarismalar_().map(function (y) {
    var say = kayitSayisi_(y);
    return {
      kod: y.kod, ad: y.ad, stil: y.stil, kategori: y.kategori, aciklama: y.aciklama, gun: y.gun, saat: y.saat, salon: y.salon,
      yasYili: y.yasYili, gruplar: y.gruplar, alanlar: y.alanlar, branslar: y.branslar, sonKayit: y.sonKayit, kontenjan: y.kontenjan, ucret: y.ucret,
      roller: y.roller, rolKontenjan: y.rolKontenjan,
      rolDolu: y.rolKontenjan ? y.roller.filter(function (x) { return (say.roller[x] || 0) >= y.rolKontenjan; }) : [],
      durum: durum_(y, say), kayit: say.toplam, grupKayit: say.gruplar
    };
  });
  return json_({ ok: true, yarismalar: liste, zaman: new Date().toISOString() });
}

/* ---------------- POST: kayıt ---------------- */
function doPost(e) {
  var istek;
  try { istek = JSON.parse(e.postData.contents); } catch (x) { return hata_('Geçersiz istek.'); }
  if (istek.hp) return json_({ ok: true, no: '—' });               /* bot tuzağı doluysa sessizce geç */

  var kilit = LockService.getScriptLock();
  try { kilit.waitLock(20000); } catch (x) { return hata_('Sistem şu an yoğun, lütfen birkaç saniye sonra tekrar dene.'); }
  try {
    var y = yarismalar_().filter(function (x) { return x.kod === kirp_(istek.kod).toUpperCase(); })[0];
    if (!y) return hata_('Yarışma bulunamadı.');
    var say = kayitSayisi_(y), d = durum_(y, say);
    if (d !== 'acik') return hata_({ kapali: 'Bu yarışmanın kayıtları kapalı.', yakinda: 'Kayıtlar yakında açılacak.', sure: 'Son kayıt tarihi geçti.', dolu: 'Kontenjan doldu.' }[d]);

    var v = istek.veri || {}, satir = {}, grup = '';
    for (var i = 0; i < y.alanlar.length; i++) {
      var a = y.alanlar[i], t = ALAN[a], deger = v[a];
      if (t.tur === 'tek') {
        var rol = kirp_(Array.isArray(deger) ? deger[0] : deger);
        if (y.roller.indexOf(rol) < 0) return hata_(t.baslik + ' seçmelisin.');
        if (y.rolKontenjan && (say.roller[rol] || 0) >= y.rolKontenjan) return hata_(rol + ' kontenjanı doldu.');
        satir[t.baslik] = rol; continue;
      }
      if (t.tur === 'secim') {
        var secilen = (Array.isArray(deger) ? deger : [deger]).map(kirp_).filter(function (x) { return y.branslar.indexOf(x) >= 0; });
        if (!secilen.length && t.zorunlu) return hata_(t.baslik + ' seçmelisin.');
        satir[t.baslik] = secilen.join(', '); continue;
      }
      if (t.tur === 'onay') { satir[t.baslik] = deger === true || deger === 'evet' ? 'Evet' : 'Hayır'; continue; }
      deger = kirp_(deger).slice(0, 200);
      if (!deger) { if (t.zorunlu) return hata_(t.baslik + ' boş bırakılamaz.'); satir[t.baslik] = ''; continue; }
      if (t.tur === 'eposta' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(deger)) return hata_(t.baslik + ' geçerli değil.');
      if (t.tur === 'tel') { var rakam = deger.replace(/\D/g, ''); if (rakam.length < 10 || rakam.length > 13) return hata_(t.baslik + ' geçerli değil.'); }
      if (t.tur === 'tarih') {
        var m = deger.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return hata_('Doğum tarihi geçerli değil.');
        var yil = +m[1], simdi = +Utilities.formatDate(new Date(), AYAR.SAAT_DILIMI, 'yyyy');
        if (yil < 1930 || yil > simdi) return hata_('Doğum tarihi geçerli değil.');
        deger = m[3] + '.' + m[2] + '.' + m[1];
        if (y.gruplar.length) {
          var yas = (y.yasYili || simdi) - yil;
          var g = y.gruplar.filter(function (x) { return yas >= x.min && yas <= x.max; })[0];
          if (!g) return hata_('Bu yarışmanın yaş aralığına uymuyor (' + y.yasYili + ' yılında ' + yas + ' yaş).');
          grup = g.ad;
        }
      }
      satir[t.baslik] = deger;
    }
    if (v.kvkk !== true) return hata_('Devam etmek için onay kutusunu işaretlemelisin.');

    var sh = sekme_(y);
    var tum = sh.getDataRange().getValues(), bas = tum.shift().map(kirp_);

    /* Aynı kişi (ad + doğum tarihi) iki kez kaydolamaz */
    var iA = bas.indexOf('Ad Soyad'), iD = bas.indexOf('Doğum Tarihi'), iS = bas.indexOf('Durum');
    if (iA >= 0 && satir['Ad Soyad']) {
      var ayni = tum.filter(function (r) {
        var dg = r[iD] instanceof Date ? Utilities.formatDate(r[iD], AYAR.SAAT_DILIMI, 'dd.MM.yyyy') : kirp_(r[iD]);
        return sade_(r[iA]) === sade_(satir['Ad Soyad']) && (iD < 0 || dg === satir['Doğum Tarihi']) && !(iS >= 0 && sade_(r[iS]) === 'iptal');
      })[0];
      if (ayni) return hata_('Bu kişi zaten kayıtlı (' + ayni[0] + ').');
    }

    /* Kayıt no: KOD-001 */
    var enBuyuk = 0;
    tum.forEach(function (r) { var mm = String(r[0]).match(/-(\d+)$/); if (mm) enBuyuk = Math.max(enBuyuk, +mm[1]); });
    var no = y.kod + '-' + ('00' + (enBuyuk + 1)).slice(-3);

    satir['Kayıt No'] = no;
    satir['Kayıt Zamanı'] = Utilities.formatDate(new Date(), AYAR.SAAT_DILIMI, 'dd.MM.yyyy HH:mm');
    if (grup) satir['Yaş Grubu'] = grup;
    satir[kidsMi_(y) ? 'Veli ve KVKK Onayı' : 'KVKK Onayı'] = 'Evet';
    satir['Durum'] = 'Yeni';

    /* Başlığa göre yaz; tabloda olmayan bir başlık varsa sona sütun ekle */
    Object.keys(satir).forEach(function (b) {
      if (bas.indexOf(b) < 0) { bas.push(b); sh.getRange(1, bas.length).setValue(b).setFontWeight('bold'); }
    });
    var yeni = bas.map(function (b) { return b in satir ? guvenli_(satir[b]) : ''; });
    sh.getRange(sh.getLastRow() + 1, 1, 1, yeni.length).setNumberFormat('@').setValues([yeni]);
    SpreadsheetApp.flush();

    try { mailler_(y, satir, no, grup); } catch (x) { /* mail hatası kaydı bozmasın */ }
    return json_({ ok: true, no: no, grup: grup, yarisma: y.ad });
  } finally {
    kilit.releaseLock();
  }
}

function mailler_(y, s, no, grup) {
  var kime = s['E-posta (Veli / Yarışmacı)'] || s['Veli E-posta'] || s['E-posta'];
  if (AYAR.ONAY_MAILI && kime) {
    MailApp.sendEmail({
      to: kime, name: 'EDF · Eskişehir Dans Festivali',
      subject: 'EDF 2027 · ' + y.ad + ' kaydın alındı (' + no + ')',
      htmlBody: '<div style="font-family:Montserrat,Arial,sans-serif;color:#1B2E4A">' +
        '<h2 style="margin:0 0 8px">Kaydın alındı 🎉</h2>' +
        '<p><b>' + y.ad + '</b><br>Kayıt no: <b>' + no + '</b><br>Katılımcı: ' + s['Ad Soyad'] + (grup ? '<br>Yaş grubu: ' + grup : '') + '</p>' +
        '<p>Yarışma saati ve detaylar edfturkey.com/pages/yarismalar sayfasında. Görüşmek üzere!</p>' +
        '<p style="color:#888;font-size:12px">EDF · Eskişehir Dans Festivali · info@edfturkey.com</p></div>'
    });
  }
  if (AYAR.BILDIRIM_MAILI) {
    MailApp.sendEmail(AYAR.BILDIRIM_MAILI, 'Yeni kayıt: ' + y.ad + ' · ' + no, s['Ad Soyad'] + (grup ? ' · ' + grup : ''));
  }
}

/* Apps Script editöründe elle çalıştırıp denemek için (tabloya yazmaz) */
function test_bilgi() { Logger.log(doGet().getContent()); }
