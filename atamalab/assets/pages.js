/* Tüm 9 sayfanın render fonksiyonları */
const Pages = (() => {
  function getYilRange(params) {
    const yillar = DB.getYillar();
    const minYil = yillar.length ? Math.min(...yillar) : 2020;
    const maxYil = yillar.length ? Math.max(...yillar) : 2026;
    let yilBas = parseInt(params.get('yil_bas') || String(minYil), 10);
    let yilSon = parseInt(params.get('yil_son') || String(maxYil), 10);
    if (Number.isNaN(yilBas) || yilBas < minYil || yilBas > maxYil) yilBas = minYil;
    if (Number.isNaN(yilSon) || yilSon < minYil || yilSon > maxYil) yilSon = maxYil;
    if (yilBas > yilSon) [yilBas, yilSon] = [yilSon, yilBas];
    return { yillar, minYil, maxYil, yilBas, yilSon, yilFiltreli: yilBas > minYil || yilSon < maxYil };
  }

  function yilSecSelects(yillar, yilBas, yilSon, autoSubmit = false) {
    const attr = autoSubmit ? ' data-auto-submit' : '';
    const asc = [...yillar].reverse();
    return `<div style="display:flex;gap:6px;align-items:center;">
      <select name="yil_bas"${attr} aria-label="Başlangıç yılı">
        ${asc.map(y => `<option value="${y}"${yilBas === y ? ' selected' : ''}>${y}</option>`).join('')}
      </select>
      <span class="silik">–</span>
      <select name="yil_son"${attr} aria-label="Bitiş yılı">
        ${yillar.map(y => `<option value="${y}"${yilSon === y ? ' selected' : ''}>${y}</option>`).join('')}
      </select>
    </div>`;
  }

  function sayfalamaHtml(route, par, sayfa, toplam, limit) {
    const sayfaSay = Math.ceil(toplam / limit);
    if (sayfaSay <= 1) return '';
    let links = '';
    for (let i = Math.max(1, sayfa - 4); i <= Math.min(sayfaSay, sayfa + 4); i++) {
      links += `<a class="${i === sayfa ? 'aktif' : ''}" href="${esc(hashUrl(route, { ...par, s: i }))}">${i}</a>`;
    }
    return `<nav class="sayfalama">${links}<span class="silik">${sayfaSay} sayfa</span></nav>`;
  }

  /* ==================== 1. ANA SAYFA ==================== */
  function renderHome() {
    const ozet = DB.q(
      `SELECT COUNT(DISTINCT y.id) AS yerlestirme, COUNT(k.id) AS kadro, SUM(k.kontenjan) AS kontenjan,
              SUM(k.yerlesen) AS yerlesen, MIN(y.yil) AS ilk, MAX(y.yil) AS son
       FROM yerlestirme y LEFT JOIN kadro k ON k.yerlestirme_id = y.id WHERE y.kaynak = 'osym'`
    )[0];
    const acikOzet = DB.q(
      `SELECT COUNT(DISTINCT y.id) AS ilan, COUNT(k.id) AS kadro, SUM(k.kontenjan) AS kontenjan, MIN(y.yil) AS ilk, MAX(y.yil) AS son
       FROM yerlestirme y LEFT JOIN kadro k ON k.yerlestirme_id = y.id WHERE y.kaynak = 'aciktan'`
    )[0];
    const sonlar = DB.q(
      `SELECT y.*, COUNT(k.id) AS kadro, SUM(k.kontenjan) AS kontenjan, SUM(k.yerlesen) AS yerlesen
       FROM yerlestirme y LEFT JOIN kadro k ON k.yerlestirme_id = y.id
       WHERE y.kaynak = 'osym'
       GROUP BY y.id ORDER BY y.yil DESC, y.no DESC LIMIT 6`
    );
    const sonAciktan = DB.q(
      `SELECT y.*, COUNT(k.id) AS kadro, SUM(k.kontenjan) AS kontenjan
       FROM yerlestirme y LEFT JOIN kadro k ON k.yerlestirme_id = y.id
       WHERE y.kaynak = 'aciktan'
       GROUP BY y.id ORDER BY y.tarih DESC, y.id DESC LIMIT 6`
    );
    const yillik = DB.q(
      `SELECT y.yil, k.duzey, AVG(k.taban) AS ort
       FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
       WHERE y.kaynak = 'osym' AND k.taban IS NOT NULL AND k.duzey IS NOT NULL
       GROUP BY y.yil, k.duzey`
    );
    const seriler = {};
    for (const [d, info] of Object.entries(DUZEYLER)) {
      seriler[d] = { ad: `${info.ad} (${info.puan})`, veri: {} };
    }
    for (const r of yillik) {
      if (seriler[r.duzey]) seriler[r.duzey].veri[r.yil] = Number(r.ort);
    }

    const populer = [
      ['HUKUK', 'Hukuk'],
      ['HEMŞİRELİK', 'Hemşirelik'],
      ['İKTİSAT', 'İktisat'],
      ['BİLGİSAYAR MÜHENDİSLİĞİ', 'Bilgisayar Mühendisliği'],
      ['MUHASEBE VE VERGİ UYGULAMALARI', 'Muhasebe Ve Vergi Uygulamaları'],
      ['TIBBİ DOKÜMANTASYON VE SEKRETERLİK', 'Tıbbi Dokümantasyon Ve Sekreterlik'],
    ];

    return {
      title: 'Ana Sayfa',
      nav: '',
      html: `
<section class="hero">
  <span class="hero-rozet">
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v5.2L5.3 17.6A2.2 2.2 0 0 0 7.3 21h9.4a2.2 2.2 0 0 0 2-3.4L14 8.2V3"/></svg>
    AtamaLab · ÖSYM + Kariyer Kapısı Veri Laboratuvarı
  </span>
  <h1>KPSS tercihlerini geçmiş verilerle yap</h1>
  <p>${esc(ozet.ilk)}–${esc(ozet.son)} yılları arasındaki tüm ÖSYM merkezi yerleştirmelerinin
     kadroları, nitelik kodları, taban ve tavan puanları tek yerde.</p>
  <div class="istat-satir">
    <div class="istat"><b>${sayi(ozet.yerlestirme)}</b><span>ÖSYM yerleştirme</span></div>
    <div class="istat"><b>${sayi(ozet.kadro)}</b><span>ÖSYM kadro</span></div>
    <div class="istat"><b>${sayi(ozet.kontenjan)}</b><span>ÖSYM kontenjan</span></div>
    <div class="istat"><b>${sayi(acikOzet.ilan)}</b><span>Kariyer Kapısı açıktan ilan</span></div>
    <div class="istat"><b>${sayi(acikOzet.kontenjan)}</b><span>Açıktan kontenjan (${esc(acikOzet.ilk || 2021)}–${esc(acikOzet.son || 2026)})</span></div>
  </div>
</section>

<section class="iki-kolon">
  <form class="kart giris-kart" data-route="puan">
    <h2><span class="kart-ikon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg></span> Puanıma uygun kadrolar</h2>
    <p class="silik">Puanını ve bölümünü gir; geçmişte bu puanla yerleşebileceğin kadroları gör.</p>
    <div class="sekmeler">
      ${Object.entries(DUZEYLER).map(([d, i]) =>
        `<label><input type="radio" name="duzey" value="${d}"${d === 'lisans' ? ' checked' : ''}><span>${esc(i.ad)}</span></label>`
      ).join('')}
    </div>
    <label class="alan">KPSS puanın
      <input type="text" name="puan" inputmode="decimal" placeholder="örn. 82,45" required>
    </label>
    <button class="btn">Kadroları göster →</button>
  </form>

  <div class="kart giris-kart">
    <h2><span class="kart-ikon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 3 5-6"/></svg></span> Bölüm / Nitelik analizi</h2>
    <p class="silik">Bölümünü veya nitelik kodunu yaz; 2020'den bu yana yıl yıl hangi kadroların kaç puanla kapandığını gör.</p>
    <div class="otomatik" data-tur="nitelik" data-hedef="bolum">
      <input type="search" placeholder="örn. tıbbi dokümantasyon, 3047, hukuk, 4419…" autocomplete="off">
      <ul class="oneriler"></ul>
    </div>
    <div class="hizli">
      Popüler:
      ${populer.map(([ara, etiket]) => `<a href="#" data-ara="${esc(ara)}">${esc(etiket)}</a>`).join('')}
    </div>
  </div>
</section>

<section class="kart">
  <h2>Yıllara göre ortalama taban puan</h2>
  ${svgGrafik(seriler)}
</section>

<section>
  <h2>Son ÖSYM yerleştirmeleri</h2>
  <div class="izgara">
    ${sonlar.map(y => `
      <a class="kart mini" href="${hashUrl('yerlestirmeler', { id: y.id })}">
        ${yerlestirmeEtiket(y)}
        <b>${esc(y.ad)}</b>
        <span class="silik">${sayi(y.kadro)} kadro · ${sayi(y.kontenjan)} kontenjan${Number(y.yerlesen) > 0 ? ' · ' + sayi(y.yerlesen) + ' yerleşen' : ''}</span>
      </a>
    `).join('')}
  </div>
</section>
${sonAciktan.length ? `
<section>
  <div style="display:flex;justify-content:space-between;align-items:baseline;">
    <h2>Son Kariyer Kapısı açıktan alımları (${esc(acikOzet.ilk || 2021)}–${esc(acikOzet.son || 2026)})</h2>
    <a href="${hashUrl('yerlestirmeler', { kaynak: 'aciktan' })}" class="silik" style="font-size:.9rem;">Tümünü gör (${sayi(acikOzet.ilan)}) →</a>
  </div>
  <div class="izgara">
    ${sonAciktan.map(y => `
      <a class="kart mini" href="${hashUrl('yerlestirmeler', { id: y.id })}">
        <div>${yerlestirmeEtiket(y)}${basvuruDurumRozet(y)}</div>
        <b>${esc(strimwidth(y.ad, 90))}</b>
        <span class="silik">${sayi(y.kadro)} kadro · ${sayi(y.kontenjan)} kontenjan</span>
      </a>
    `).join('')}
  </div>
</section>` : ''}`,
    };
  }

  /* ==================== 2. PUANIMA GÖRE KADROLAR ==================== */
  function renderPuan(params) {
    const duzeyRaw = params.get('duzey') || 'lisans';
    const duzey = DUZEYLER[duzeyRaw] ? duzeyRaw : 'lisans';
    const kaynak = kaynakAl(params, 'hepsi');
    const D = DUZEYLER[duzey];
    const puanStr = (params.get('puan') || '').trim();
    const puanHam = puanStr.replace(',', '.');
    const puanVal = puanHam !== '' && !Number.isNaN(Number(puanHam)) ? Number(puanHam) : null;
    const kodlar = kodlarAl(params.get('kodlar'));
    const herhangi = (params.get('herhangi') ?? '1') === '1';
    const eksartGizle = params.get('eksart') === '1';
    const bosDahil = params.get('bos') === '1';
    const mod = params.get('mod') === 'ust' ? 'ust' : 'normal';
    const { yillar, minYil, maxYil, yilBas, yilSon, yilFiltreli } = getYilRange(params);
    const il = (params.get('il') || '').trim();
    const ara = (params.get('ara') || '').trim();
    const sirala = params.get('sirala') || 'taban_desc';
    const sayfa = Math.max(1, parseInt(params.get('s') || '1', 10) || 1);
    const limit = 50;

    let egitim = kodlar.filter(k => k[0] === D.hane);
    if (herhangi) egitim.push(D.herhangi);
    egitim = [...new Set(egitim)];
    const aciklama = DB.nitelikAciklamalari([...kodlar, D.herhangi]);

    const iller = DB.q("SELECT DISTINCT il FROM kadro WHERE il IS NOT NULL AND il <> '' AND duzey = ? ORDER BY il", [duzey]).map(r => r.il);

    let sonuc = [], toplam = 0, ozet = null, yilDagilim = [];
    const aramaYapildi = puanVal !== null || kodlar.length > 0;

    if (aramaYapildi && egitim.length) {
      const w = ['k.duzey = ?', kaynakSql(kaynak)];
      const p = [duzey];
      const inSql = egitim.map(() => '?').join(',');
      w.push(`EXISTS (SELECT 1 FROM kadro_nitelik kn WHERE kn.kadro_id = k.id AND kn.kod IN (${inSql}))`);
      p.push(...egitim);

      if (puanVal !== null && kaynak !== 'aciktan') {
        if (mod === 'ust') {
          w.push('k.taban > ? AND k.taban <= ?');
          p.push(puanVal, puanVal + 3);
        } else {
          w.push(bosDahil ? '((k.taban IS NOT NULL AND k.taban <= ?) OR k.bos > 0)' : (kaynak === 'hepsi' ? "((k.taban IS NOT NULL AND k.taban <= ?) OR y.kaynak = 'aciktan')" : '(k.taban IS NOT NULL AND k.taban <= ?)'));
          p.push(puanVal);
        }
      }
      if (eksartGizle) {
        const tum = kodlar.length ? kodlar : ['0000'];
        const in2 = tum.map(() => '?').join(',');
        w.push(`NOT EXISTS (SELECT 1 FROM kadro_nitelik kn WHERE kn.kadro_id = k.id AND substr(kn.kod,1,1) <> ? AND kn.kod NOT IN (${in2}))`);
        p.push(D.hane, ...tum);
      }
      if (yilFiltreli) { w.push('y.yil BETWEEN ? AND ?'); p.push(yilBas, yilSon); }
      if (il !== '') { w.push('k.il = ?'); p.push(il); }
      if (ara !== '') {
        for (const kel of fold(ara).split(' ').filter(Boolean)) {
          w.push('k.ara LIKE ?');
          p.push(`%${kel}%`);
        }
      }
      const where = w.join(' AND ');
      const siralar = {
        taban_desc: 'k.taban DESC NULLS LAST',
        taban_asc:  'k.taban ASC NULLS LAST',
        kontenjan:  'k.kontenjan DESC, k.taban DESC',
        yil:        'y.yil DESC, y.no DESC, k.taban DESC',
      };
      const order = siralar[sirala] || siralar.taban_desc;

      ozet = DB.q(
        `SELECT COUNT(*) AS n, SUM(k.kontenjan) AS kontenjan, SUM(k.yerlesen) AS yerlesen,
                COUNT(DISTINCT k.kurum) AS kurum, MIN(k.taban) AS min, MAX(k.taban) AS max
         FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id WHERE ${where}`, p
      )[0];
      toplam = Number(ozet.n);
      yilDagilim = DB.q(
        `SELECT y.yil, COUNT(*) AS n, SUM(k.kontenjan) AS kontenjan
         FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
         WHERE ${where} GROUP BY y.yil ORDER BY y.yil DESC`, p
      );
      sonuc = DB.q(
        `SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen
         FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
         WHERE ${where} ORDER BY ${order} LIMIT ${limit} OFFSET ${(sayfa - 1) * limit}`, p
      );

      const tumKod = [];
      for (const r of sonuc) {
        for (const k of String(r.nitelikler || '').split(/\s+/)) if (k) tumKod.push(k);
      }
      Object.assign(aciklama, DB.nitelikAciklamalari(tumKod));
    }

    const par = {
      duzey, kaynak, puan: puanStr, kodlar: kodlar.join(' '), herhangi: herhangi ? '1' : '0',
      eksart: eksartGizle ? '1' : '', bos: bosDahil ? '1' : '', mod: mod === 'ust' ? 'ust' : '',
      yil_bas: yilBas > minYil ? yilBas : '', yil_son: yilSon < maxYil ? yilSon : '',
      il, ara, sirala,
    };

    const gelismisAcik = yilFiltreli || il || ara || eksartGizle || bosDahil;
    const vurgulaSet = [...kodlar, ...egitim];
    const kodSet = new Set(kodlar);

    let sonucHtml = '';
    if (!aramaYapildi) {
      sonucHtml = `<div class="bos-durum">Puanını ve nitelik kodlarını (veya bölümünü) girip <b>Ara</b>'ya bas.<br>
        Nitelik kodu girmezsen sadece "herhangi bir programdan mezun olmak" şartlı kadrolar listelenir.</div>`;
    } else if (!egitim.length) {
      sonucHtml = `<div class="uyari">En az bir ${esc(D.ad)} öğrenim nitelik kodu (${D.hane}xxx) gir ya da "herhangi" seçeneğini aç.</div>`;
    } else {
      sonucHtml = `
      ${aciktanBilgiNotu(kaynak, true)}
      <div class="sekme-bar">
        <a class="${mod === 'normal' ? 'aktif' : ''}" href="${esc(hashUrl('puan', { ...par, mod: '', s: '' }))}">✅ Puanımın yettiği kadrolar</a>
        ${puanVal !== null ? `<a class="${mod === 'ust' ? 'aktif' : ''}" href="${esc(hashUrl('puan', { ...par, mod: 'ust', s: '' }))}">🔥 Kıl payı kaçanlar (+3 puana kadar)</a>` : ''}
      </div>
      <div class="istat-satir kucuk">
        <div class="istat"><b>${sayi(toplam)}</b><span>kadro</span></div>
        <div class="istat"><b>${sayi(ozet.kontenjan || 0)}</b><span>kontenjan</span></div>
        <div class="istat"><b>${sayi(ozet.kurum || 0)}</b><span>farklı kurum</span></div>
        <div class="istat"><b>${puan(ozet.min)}</b><span>en düşük taban</span></div>
        <div class="istat"><b>${puan(ozet.max)}</b><span>en yüksek taban</span></div>
      </div>
      ${yilDagilim.length ? `<div class="yil-cipleri">${yilDagilim.map(yd => {
        const tekYil = yilBas === Number(yd.yil) && yilSon === Number(yd.yil);
        return `<a class="${tekYil ? 'aktif' : ''}" href="${esc(hashUrl('puan', { ...par, yil_bas: tekYil ? '' : yd.yil, yil_son: tekYil ? '' : yd.yil, s: '' }))}"><b>${yd.yil}</b> ${sayi(yd.n)} kadro · ${sayi(yd.kontenjan)} kont.</a>`;
      }).join('')}</div>` : ''}
      ${!sonuc.length
        ? `<div class="bos-durum">Bu kriterlere uyan kadro bulunamadı. Filtreleri genişletmeyi veya "kıl payı kaçanlar" sekmesine bakmayı dene.</div>`
        : `<div class="tablo-kap"><table class="tablo">
            <thead><tr><th>Yerleştirme</th><th>Kurum</th><th>Ünvan</th><th>İl / İlçe</th><th class="sag">Kont.</th><th class="sag">Yerleşen</th><th class="sag">Taban</th><th class="sag">Tavan</th>${puanVal !== null ? '<th class="sag">Fark</th>' : ''}<th>Nitelikler</th></tr></thead>
            <tbody>
            ${sonuc.map(r => {
              const ek = String(r.nitelikler || '').split(/\s+/).filter(k => k && k[0] !== D.hane && !kodSet.has(k));
              const fark = (puanVal !== null && r.taban != null) ? puanVal - Number(r.taban) : null;
              return `<tr class="tik" data-href="${hashUrl('kadro', { id: r.id })}">
                <td>${yerlestirmeEtiket(r)}${r.bitis_tarih ? `<div style="margin-top:4px;">${basvuruDurumRozet(r)}</div>` : ''}</td>
                <td>${esc(r.kurum)}${r.istihdam ? `<br><small class="silik">${esc(r.istihdam)}</small>` : ''}</td>
                <td><b>${esc(r.unvan)}</b></td>
                <td>${esc(r.il)}${r.ilce ? `<br><small class="silik">${esc(r.ilce)}</small>` : ''}</td>
                <td class="sag">${sayi(r.kontenjan)}</td>
                <td class="sag">${sayi(r.yerlesen)}${r.bos > 0 ? `<br><small class="turuncu">${r.bos} boş</small>` : ''}</td>
                <td class="sag"><b>${puan(r.taban)}</b></td>
                <td class="sag">${puan(r.tavan)}</td>
                ${puanVal !== null ? `<td class="sag ${fark == null ? '' : (fark >= 0 ? 'yesil' : 'kirmizi')}">${fark == null ? '—' : (fark >= 0 ? '+' : '') + fmtNum(fark, 2)}</td>` : ''}
                <td class="rozetler">${kodRozetleri(r.nitelikler, aciklama, vurgulaSet)}${ek.length ? `<span class="ek-sart" data-tip="${esc('Ek şart: ' + ek.join(', '))}">ek şart</span>` : ''}</td>
              </tr>`;
            }).join('')}
            </tbody>
          </table></div>
          ${sayfalamaHtml('puan', par, sayfa, toplam, limit)}
          <p class="silik kucuk-not">Yeşil rozetler senin girdiğin kodlarla eşleşenler. "Ek şart" etiketli kadrolar ehliyet, sertifika, cinsiyet gibi ek koşullar ister; rozetin üzerine gelince açıklaması görünür. Bir kadroya tıklayınca geçmiş yıllardaki puanları da görünür.</p>`}`;
    }

    return {
      title: 'Puanıma Göre Kadrolar',
      nav: 'puan',
      html: `
<h1>Puanıma uygun kadrolar</h1>
<form class="kart filtre" data-route="puan" id="puanForm">
  ${kaynakSecici(kaynak)}
  <div class="sekmeler">
    ${Object.entries(DUZEYLER).map(([d, i]) =>
      `<label><input type="radio" name="duzey" value="${d}"${d === duzey ? ' checked' : ''} data-auto-submit><span>${esc(i.ad)} <small>${i.puan}</small></span></label>`
    ).join('')}
  </div>

  <div class="filtre-izgara">
    <label class="alan">KPSS ${D.puan} puanın
      <input type="text" name="puan" inputmode="decimal" value="${esc(puanStr)}" placeholder="örn. 82,45">
    </label>
    <div class="alan">
      <span>Nitelik kodların <small class="silik">(bölüm adı veya 4 haneli kod yazıp seç)</small></span>
      <div class="cip-kutu" id="cipKutu">
        ${kodlar.map(k => `<span class="cip" data-kod="${esc(k)}" title="${esc(aciklama[k] || '')}">${esc(k)} <small>${esc(strimwidth(aciklama[k] || '', 60))}</small><button type="button">×</button></span>`).join('')}
        <div class="otomatik cip-giris" data-tur="nitelik" data-duzey="${duzey}" data-hedef="cip">
          <input type="search" placeholder="örn. tıbbi dokümantasyon, 3047, B sınıfı ehliyet…" autocomplete="off">
          <ul class="oneriler"></ul>
        </div>
      </div>
      <input type="hidden" name="kodlar" id="kodlar" value="${esc(kodlar.join(' '))}">
    </div>
  </div>

  <details class="gelismis"${gelismisAcik ? ' open' : ''}>
    <summary>Filtreler</summary>
    <div class="filtre-izgara">
      <div class="alan"><span>Yıl aralığı</span>${yilSecSelects(yillar, yilBas, yilSon)}</div>
      <label class="alan">İl
        <select name="il"><option value="">Tüm iller</option>
          ${iller.map(x => `<option${il === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}
        </select>
      </label>
      <label class="alan">Kurum / ünvan ara
        <input type="search" name="ara" value="${esc(ara)}" placeholder="örn. üniversite, memur">
      </label>
      <label class="alan">Sırala
        <select name="sirala">
          ${Object.entries({ taban_desc: 'Taban puan (yüksekten)', taban_asc: 'Taban puan (düşükten)', kontenjan: 'Kontenjan', yil: 'En yeni' })
            .map(([k, v]) => `<option value="${k}"${sirala === k ? ' selected' : ''}>${v}</option>`).join('')}
        </select>
      </label>
    </div>
    <div class="secenekler">
      <label><input type="hidden" name="herhangi" value="0"><input type="checkbox" name="herhangi" value="1"${herhangi ? ' checked' : ''}> "Herhangi bir ${D.ad.toLowerCase()} programı" (${D.herhangi}) kadrolarını dahil et</label>
      <label><input type="checkbox" name="eksart" value="1"${eksartGizle ? ' checked' : ''}> Sahip olmadığım ek şartları (ehliyet, sertifika, cinsiyet…) isteyenleri gizle</label>
      <label><input type="checkbox" name="bos" value="1"${bosDahil ? ' checked' : ''}> Boş kalan kontenjanı olan kadroları da göster</label>
    </div>
  </details>
  <input type="hidden" name="mod" value="${mod === 'ust' ? 'ust' : ''}">
  <button class="btn">Ara</button>
</form>
${sonucHtml}`,
    };
  }

  /* ==================== 3. BÖLÜM ANALİZİ ==================== */
  function renderBolum(params) {
    let duzey = (params.get('duzey') || '').trim();
    const kaynak = kaynakAl(params, 'hepsi');
    const programKod = (params.get('program') || '').trim();
    const nitelikKod = (params.get('nitelik') || '').trim();
    const herhangi = params.get('herhangi') === '1';
    const secYil = parseInt(params.get('yil') || '0', 10) || 0;
    const { yillar: tumYillarDb, minYil, maxYil, yilBas, yilSon, yilFiltreli } = getYilRange(params);

    let baslik = null, kodlar = [], program = null;
    if (programKod && DUZEYLER[duzey]) {
      const D = DUZEYLER[duzey];
      const adlar = DB.q('SELECT ad FROM program WHERE duzey = ? AND kod = ? ORDER BY LENGTH(ad)', [duzey, programKod]).map(r => r.ad);
      program = { kod: programKod, adlar };
      baslik = adlar[0] || ('Program ' + programKod);
      kodlar = DB.q(
        'SELECT DISTINCT nitelik_kod FROM nitelik_alan WHERE alan_kod = ? AND substr(nitelik_kod,1,1) = ? ORDER BY nitelik_kod',
        [programKod, D.hane]
      ).map(r => r.nitelik_kod);
      if (herhangi) kodlar.push(D.herhangi);
    } else if (/^\d{4}$/.test(nitelikKod)) {
      kodlar = [nitelikKod];
      duzey = String(DB.q1('SELECT duzey FROM nitelik_genel WHERE kod = ?', [nitelikKod]) || duzey);
      baslik = 'Nitelik kodu ' + nitelikKod;
    }

    const aciklama = DB.nitelikAciklamalari(kodlar);
    let kadrolar = [];
    if (kodlar.length) {
      const inSql = kodlar.map(() => '?').join(',');
      const ySql = (yilFiltreli ? ' AND y.yil BETWEEN ? AND ?' : '') + ' AND ' + kaynakSql(kaynak);
      if (program) {
        const D = DUZEYLER[duzey];
        const herhangiSql = herhangi ? ' OR kn.kod = ?' : '';
        const p = [programKod];
        if (herhangi) p.push(D.herhangi);
        p.push(...kodlar, duzey);
        if (yilFiltreli) p.push(yilBas, yilSon);
        kadrolar = DB.q(
          `SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
           WHERE k.id IN (
             SELECT kn.kadro_id FROM kadro_nitelik kn JOIN kadro k2 ON k2.id = kn.kadro_id
             WHERE EXISTS (SELECT 1 FROM nitelik_alan na WHERE na.yerlestirme_id = k2.yerlestirme_id AND na.nitelik_kod = kn.kod AND na.alan_kod = ?)
                   ${herhangiSql}
                   OR (kn.kod IN (${inSql}) AND NOT EXISTS (SELECT 1 FROM nitelik_alan na2 WHERE na2.yerlestirme_id = k2.yerlestirme_id))
           ) AND k.duzey = ? ${ySql}
           ORDER BY y.yil DESC, y.tarih DESC, y.no DESC, k.taban DESC NULLS LAST`, p
        );
      } else {
        const p = [...kodlar];
        if (yilFiltreli) p.push(yilBas, yilSon);
        kadrolar = DB.q(
          `SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
           WHERE k.id IN (SELECT kadro_id FROM kadro_nitelik WHERE kod IN (${inSql})) ${ySql}
           ORDER BY y.yil DESC, y.tarih DESC, y.no DESC, k.taban DESC NULLS LAST`, p
        );
      }
      const tumKod = [];
      for (const r of kadrolar) for (const kk of String(r.nitelikler || '').split(/\s+/)) if (kk) tumKod.push(kk);
      Object.assign(aciklama, DB.nitelikAciklamalari(tumKod));
    }

    const yillik = new Map(), yerl = new Map(), unvan = new Map(), kurum = new Map(), il = new Map();
    for (const k of kadrolar) {
      const y = Number(k.yil);
      if (!yillik.has(y)) yillik.set(y, { kadro: 0, kontenjan: 0, yerlesen: 0, bos: 0, tabanlar: [], tavan: null, yerl: new Set() });
      const Y = yillik.get(y);
      Y.kadro++;
      Y.kontenjan += Number(k.kontenjan || 0);
      Y.yerlesen += Number(k.yerlesen || 0);
      Y.bos += Number(k.bos || 0);
      if (k.taban != null) Y.tabanlar.push(Number(k.taban));
      if (k.tavan != null) Y.tavan = Math.max(Y.tavan ?? 0, Number(k.tavan));
      Y.yerl.add(yerlestirmeAdi(k));

      if (!yerl.has(k.yerlestirme_id)) yerl.set(k.yerlestirme_id, { bilgi: k, kadrolar: [] });
      yerl.get(k.yerlestirme_id).kadrolar.push(k);

      for (const [alan, map] of [['unvan', unvan], ['kurum', kurum], ['il', il]]) {
        const v = k[alan] || '—';
        if (!map.has(v)) map.set(v, { n: 0, kontenjan: 0, tabanlar: [] });
        const entry = map.get(v);
        entry.n++;
        entry.kontenjan += Number(k.kontenjan || 0);
        if (k.taban != null) entry.tabanlar.push(Number(k.taban));
      }
    }

    const tumYillar = [...yillik.keys()].sort((a, b) => b - a);
    const top10 = map => [...map.entries()].sort((a, b) => b[1].kontenjan - a[1].kontenjan).slice(0, 10);

    const grafik = {
      min: { ad: 'En düşük taban', veri: {} },
      ort: { ad: 'Ortalama taban', veri: {} },
      max: { ad: 'En yüksek tavan', veri: {} },
    };
    for (const y of tumYillar) {
      const Y = yillik.get(y);
      grafik.min.veri[y] = Y.tabanlar.length ? Math.min(...Y.tabanlar) : null;
      grafik.ort.veri[y] = ort(Y.tabanlar);
      grafik.max.veri[y] = Y.tavan;
    }

    let seciliAd = '';
    if (nitelikKod && aciklama[nitelikKod]) seciliAd = kisaBolum(aciklama[nitelikKod]);
    else if (program) seciliAd = baslik;
    const kisaBaslik = nitelikKod ? (nitelikKod + (seciliAd ? ' · ' + seciliAd : '')) : (baslik || '');

    const bolumBase = program
      ? { duzey, program: programKod, herhangi: herhangi ? '1' : '' }
      : { nitelik: nitelikKod };
    if (kaynak !== 'hepsi') bolumBase.kaynak = kaynak;
    if (yilBas > minYil) bolumBase.yil_bas = yilBas;
    if (yilSon < maxYil) bolumBase.yil_son = yilSon;

    let bodyHtml = '';
    if (!baslik) {
      bodyHtml = `<div class="bos-durum">Yazmaya başla, önerilerden bölümünü seç. Bölüm adının bir kısmını yazman yeterli.<br>
        Her yıl hangi kurumların hangi kadroları açtığını, kaç kontenjan olduğunu, kaç kişinin yerleştiğini ve taban/tavan puanları gösteririz.</div>`;
    } else if (!kadrolar.length) {
      bodyHtml = `<div class="bos-durum">2020'den bu yana bu bölümün mezunlarını alan bir kadro bulunamadı.</div>`;
    } else {
      const gosterYil = secYil > 0 ? secYil : 0;
      const topKont = kadrolar.reduce((s, r) => s + Number(r.kontenjan || 0), 0);
      const topYerl = kadrolar.reduce((s, r) => s + Number(r.yerlesen || 0), 0);

      let detayBloklar = '';
      let sonYil = null;
      for (const [, blok] of yerl) {
        const b = blok.bilgi;
        if (gosterYil > 0 && Number(b.yil) !== gosterYil) continue;
        if (sonYil !== Number(b.yil)) {
          if (sonYil !== null) detayBloklar += '</details>';
          sonYil = Number(b.yil);
          detayBloklar += `<details class="yil-grup" id="yil-${sonYil}" open><summary class="yil-baslik">${sonYil}</summary>`;
        }
        const blokKont = blok.kadrolar.reduce((s, r) => s + Number(r.kontenjan || 0), 0);
        detayBloklar += `
        <details class="kart yerl-blok" open>
          <summary>
            ${yerlestirmeEtiket(b)}${basvuruDurumRozet(b)} <b>${esc(b.yad)}</b>
            <span class="silik"> · ${blok.kadrolar.length} kadro · ${sayi(blokKont)} kontenjan</span>
          </summary>
          <div class="tablo-kap"><table class="tablo">
            <thead><tr><th>Kurum</th><th>Ünvan</th><th>İl / İlçe</th><th class="sag">Kontenjan</th><th class="sag">Yerleşen</th><th class="sag">Taban</th><th class="sag">Tavan</th><th>Nitelikler</th></tr></thead>
            <tbody>
            ${blok.kadrolar.map(r => `
              <tr class="tik" data-href="${hashUrl('kadro', { id: r.id })}">
                <td>${esc(r.kurum)}</td>
                <td><b>${esc(r.unvan)}</b></td>
                <td>${esc(r.il)}${r.ilce ? ' / ' + esc(r.ilce) : ''}</td>
                <td class="sag">${sayi(r.kontenjan)}</td>
                <td class="sag">${sayi(r.yerlesen)}${r.bos > 0 ? ` <small class="turuncu">(${r.bos} boş)</small>` : ''}</td>
                <td class="sag"><b>${puan(r.taban)}</b></td>
                <td class="sag">${puan(r.tavan)}</td>
                <td class="rozetler">${kodRozetleri(r.nitelikler, aciklama, kodlar)}</td>
              </tr>`).join('')}
            </tbody>
          </table></div>
        </details>`;
      }
      if (sonYil !== null) detayBloklar += '</details>';

      const osymTag = kaynak !== 'osym' ? ' <span class="osym-etiket" title="Yalnızca ÖSYM merkezi yerleştirme verileri">ÖSYM</span>' : '';

      bodyHtml = `
      ${aciktanBilgiNotu(kaynak)}
      <div class="istat-satir kucuk">
        <div class="istat"><b>${sayi(kadrolar.length)}</b><span>kadro (${yerl.size} yerleştirmede)</span></div>
        <div class="istat"><b>${sayi(topKont)}</b><span>toplam kontenjan</span></div>
        <div class="istat"><b>${sayi(topYerl)}</b><span>yerleşen${osymTag}</span></div>
        <div class="istat"><b>${sayi(kurum.size)}</b><span>farklı kurum</span></div>
      </div>

      <section class="kart">
        <h2>Yıllara göre puanlar${kaynak !== 'osym' ? ' <small class="silik">(Yalnızca ÖSYM merkezi)</small>' : ''}</h2>
        ${svgGrafik(grafik)}
      </section>

      <section class="kart">
        <h2>Yıl yıl özet <small class="silik">— ${esc(kisaBaslik)}</small></h2>
        <div class="tablo-kap"><table class="tablo">
          <thead><tr><th>Atama yılı</th><th>Yerleştirmeler</th><th class="sag">Kadro</th><th class="sag">Kontenjan</th><th class="sag">Yerleşen${osymTag}</th><th class="sag">Boş kalan</th><th class="sag">En düşük taban${osymTag}</th><th class="sag">Ortanca taban${osymTag}</th><th class="sag">Ortalama taban${osymTag}</th><th class="sag">En yüksek tavan${osymTag}</th></tr></thead>
          <tbody>
          ${tumYillar.map(y => {
            const Y = yillik.get(y);
            const clickAttr = secYil
              ? `data-href="${esc(hashUrl('bolum', { ...bolumBase, yil: y }, 'detay-liste'))}"`
              : `onclick="var el=document.getElementById('yil-${y}');if(el)el.scrollIntoView({behavior:'smooth'})"`;
            return `<tr class="tik" ${clickAttr}>
              <td><b>${y}</b></td>
              <td>${esc([...Y.yerl].join(', '))}</td>
              <td class="sag">${sayi(Y.kadro)}</td>
              <td class="sag">${sayi(Y.kontenjan)}</td>
              <td class="sag">${sayi(Y.yerlesen)}</td>
              <td class="sag ${Y.bos ? 'turuncu' : ''}">${sayi(Y.bos)}</td>
              <td class="sag"><b>${puan(Y.tabanlar.length ? Math.min(...Y.tabanlar) : null)}</b></td>
              <td class="sag">${puan(medyan(Y.tabanlar))}</td>
              <td class="sag">${puan(ort(Y.tabanlar))}</td>
              <td class="sag">${puan(Y.tavan)}</td>
            </tr>`;
          }).join('')}
          </tbody>
        </table></div>
      </section>

      <section class="uc-kolon">
        ${[['En çok alım yapan ünvanlar', unvan], ['En çok alım yapan kurumlar', kurum], ['En çok kontenjan açılan iller', il]].map(([bas, map]) => `
          <div class="kart">
            <h3>${bas}</h3>
            <ol class="sirali">
              ${top10(map).map(([ad, v]) => `<li><span>${esc(ad)}</span><small class="silik">${sayi(v.kontenjan)} kont. · ort. ${puan(ort(v.tabanlar))}</small></li>`).join('')}
            </ol>
          </div>`).join('')}
      </section>

      <h2 id="detay-liste">Yerleştirme bazında kadrolar</h2>
      ${tumYillar.length > 1 ? `<div class="yil-cipleri">
        <a class="${gosterYil === 0 ? 'aktif' : ''}" href="${esc(hashUrl('bolum', bolumBase, 'detay-liste'))}"><b>Tüm yıllar</b> (${sayi(kadrolar.length)})</a>
        ${tumYillar.map(y => `<a class="${gosterYil === y ? 'aktif' : ''}" href="${esc(hashUrl('bolum', { ...bolumBase, yil: y }, 'detay-liste'))}"><b>${y}</b> (${sayi(yillik.get(y).kadro)} kadro)</a>`).join('')}
      </div>` : ''}
      <input type="search" class="tablo-filtre" placeholder="Bu listede kurum, ünvan veya il ara…" data-hedef=".yerl-blok">
      ${detayBloklar}`;
    }

    return {
      title: kisaBaslik ? `${kisaBaslik} · Bölüm Analizi` : 'Bölüm Analizi',
      nav: 'bolum',
      html: `
<h1>${kisaBaslik ? esc(kisaBaslik) : 'Bölüm / Nitelik analizi'}${kisaBaslik && DUZEYLER[duzey] ? ` <span class="etiket">${esc(DUZEYLER[duzey].ad + ' · ' + DUZEYLER[duzey].puan)}</span>` : ''}</h1>
<div class="kart">
  ${baslik ? `<form data-route="bolum" style="margin-bottom:10px;">
    ${program
      ? `<input type="hidden" name="duzey" value="${esc(duzey)}"><input type="hidden" name="program" value="${esc(programKod)}">${herhangi ? '<input type="hidden" name="herhangi" value="1">' : ''}`
      : `<input type="hidden" name="nitelik" value="${esc(nitelikKod)}">`}
    ${yilBas > minYil ? `<input type="hidden" name="yil_bas" value="${yilBas}">` : ''}
    ${yilSon < maxYil ? `<input type="hidden" name="yil_son" value="${yilSon}">` : ''}
    ${kaynakSecici(kaynak)}
  </form>` : ''}
  <div class="filtre-izgara" style="grid-template-columns:1fr 220px;margin-bottom:0;align-items:end;">
    <div class="otomatik buyuk" data-tur="nitelik" data-hedef="bolum">
      <input type="search" value="${esc(nitelikKod ? nitelikKod + (seciliAd ? ' - ' + strimwidth(seciliAd, 80) : '') : '')}" placeholder="Bölüm adı veya nitelik kodu yaz… (örn. tıbbi dokümantasyon, 3047, hukuk, 4419)" autocomplete="off"${baslik ? '' : ' autofocus'}>
      <ul class="oneriler"></ul>
    </div>
    ${baslik ? `<form data-route="bolum" class="alan">
      <input type="hidden" name="kaynak" value="${esc(kaynak)}">
      ${program
        ? `<input type="hidden" name="duzey" value="${esc(duzey)}"><input type="hidden" name="program" value="${esc(programKod)}">${herhangi ? '<input type="hidden" name="herhangi" value="1">' : ''}`
        : `<input type="hidden" name="nitelik" value="${esc(nitelikKod)}">`}
      <span>Yıl aralığı</span>
      ${yilSecSelects(tumYillarDb, yilBas, yilSon, true)}
    </form>` : ''}
  </div>
</div>
${bodyHtml}`,
    };
  }

  /* ==================== 4. EN ÇOK ATANANLAR ==================== */
  function renderEnCok(params) {
    let duzey = (params.get('duzey') || '').trim();
    if (duzey && !DUZEYLER[duzey]) duzey = '';
    const kaynak = kaynakAl(params, 'hepsi');
    const { yillar, minYil, maxYil, yilBas, yilSon, yilFiltreli } = getYilRange(params);
    const genelGizle = (params.get('genel') ?? '1') === '1';
    const sadeceAof = params.get('aof') === '1';
    const sirala = params.get('sirala') || 'kontenjan';
    const ara = (params.get('ara') || '').trim();
    let limitSec = parseInt(params.get('limit') || '100', 10);
    if (![50, 100, 250, 1000].includes(limitSec)) limitSec = 100;

    const w = ["ng.duzey IN ('lisans', 'onlisans', 'ortaogretim')", kaynakSql(kaynak)];
    const p = [];
    if (duzey) { w.push('ng.duzey = ?'); p.push(duzey); }
    if (yilFiltreli) { w.push('y.yil BETWEEN ? AND ?'); p.push(yilBas, yilSon); }
    if (genelGizle) w.push("ng.kod NOT IN ('2001', '3001', '4001')");
    if (sadeceAof) w.push('EXISTS (SELECT 1 FROM aof_nitelik a WHERE a.nitelik_kod = ng.kod)');
    if (ara) {
      for (const kel of fold(ara).split(' ').filter(Boolean)) { w.push('ng.ara LIKE ?'); p.push(`%${kel}%`); }
    }
    const where = w.join(' AND ');
    const siralar = {
      yerlesen:  'yerlesen DESC, kontenjan DESC',
      kontenjan: 'kontenjan DESC, yerlesen DESC',
      kadro:     'kadro DESC, yerlesen DESC',
      ort_asc:   'ort_taban ASC NULLS LAST, yerlesen DESC',
      min_asc:   'min_taban ASC NULLS LAST, yerlesen DESC',
    };
    const having = (sirala === 'ort_asc' || sirala === 'min_asc') ? 'HAVING yerlesen >= 10 AND min_taban IS NOT NULL' : '';
    const order = siralar[sirala] || siralar.kontenjan;

    const liste = DB.q(
      `SELECT ng.kod, ng.duzey, ng.aciklama,
              COUNT(DISTINCT k.id) AS kadro,
              SUM(COALESCE(k.kontenjan, 0)) AS kontenjan,
              SUM(COALESCE(k.yerlesen, 0)) AS yerlesen,
              SUM(COALESCE(k.bos, 0)) AS bos,
              MIN(k.taban) AS min_taban,
              AVG(k.taban) AS ort_taban,
              MAX(k.tavan) AS max_tavan
       FROM kadro_nitelik kn
       JOIN nitelik_genel ng ON ng.kod = kn.kod
       JOIN kadro k ON k.id = kn.kadro_id
       JOIN yerlestirme y ON y.id = k.yerlestirme_id
       WHERE ${where}
       GROUP BY ng.kod
       ${having}
       ORDER BY ${order}
       LIMIT ${limitSec}`, p
    );

    const aofHarita = {};
    if (liste.length) {
      const tamAdlar = {
        'Anadolu': 'Anadolu Üniversitesi AÖF',
        'ATA-AÖF': 'Atatürk Üniversitesi ATA-AÖF',
        'AUZEF':   'İstanbul Üniversitesi AUZEF',
        'ANKUZEF': 'Ankara Üniversitesi ANKUZEF',
      };
      const kodListe = liste.map(r => r.kod);
      for (let i = 0; i < kodListe.length; i += 500) {
        const slice = kodListe.slice(i, i + 500);
        const inAof = slice.map(() => '?').join(',');
        for (const ar of DB.q(
          `SELECT nitelik_kod, kurum, GROUP_CONCAT(program_ad, ', ') AS proglar
           FROM aof_nitelik WHERE nitelik_kod IN (${inAof})
           GROUP BY nitelik_kod, kurum
           ORDER BY CASE kurum WHEN 'Anadolu' THEN 1 WHEN 'ATA-AÖF' THEN 2 WHEN 'AUZEF' THEN 3 ELSE 4 END`, slice
        )) {
          (aofHarita[ar.nitelik_kod] ||= []).push({
            kurum: ar.kurum,
            tip: `${tamAdlar[ar.kurum] || ar.kurum} — Aktif program: ${ar.proglar}`,
          });
        }
      }
    }

    const aofRozetleri = kod => {
      const kurumlar = aofHarita[kod] || [];
      if (!kurumlar.length) {
        return '<span class="aof-yok" data-tip="4 açıköğretim kurumunda (Anadolu, ATA-AÖF, AUZEF, ANKUZEF) aktif program bulunamadı">Örgün</span>';
      }
      return '<div class="aof-grup">' + kurumlar.map(k => `<span class="aof-var" data-tip="${esc(k.tip)}">${esc(k.kurum)}</span>`).join('') + '</div>';
    };

    const maxBar = liste.length ? Math.max(1, ...liste.map(r => Number(sirala === 'yerlesen' ? r.yerlesen : r.kontenjan) || 0)) : 1;
    const madalya = ['🥇 #1', '🥈 #2', '🥉 #3'];
    const osymTag = kaynak !== 'osym' ? ' <span class="osym-etiket" title="Yalnızca ÖSYM merkezi yerleştirme verileri">ÖSYM</span>' : '';

    return {
      title: 'En Çok Atanan Bölümler',
      nav: 'en-cok',
      html: `
<h1>En Çok Atanan Nitelik Kodları &amp; Bölümler</h1>
<p class="silik" style="margin-top:-6px;margin-bottom:16px;">ÖSYM ve Kariyer Kapısı KPSS yerleştirmelerinde en çok atama yapılan öğrenim nitelik kodları ve bölüm adları (tıklayarak yıl yıl detayını inceleyebilirsin).</p>

<form class="kart filtre" data-route="en-cok">
  ${kaynakSecici(kaynak)}
  <div class="sekmeler">
    <label><input type="radio" name="duzey" value=""${duzey === '' ? ' checked' : ''} data-auto-submit><span>Tümü</span></label>
    ${Object.entries(DUZEYLER).map(([d, i]) =>
      `<label><input type="radio" name="duzey" value="${d}"${duzey === d ? ' checked' : ''} data-auto-submit><span>${esc(i.ad)} <small>${i.puan}</small></span></label>`
    ).join('')}
  </div>
  <div class="filtre-izgara" style="grid-template-columns:210px 230px 1fr 130px;">
    <div class="alan"><span>Yıl aralığı</span>${yilSecSelects(yillar, yilBas, yilSon, true)}</div>
    <label class="alan">Sıralama
      <select name="sirala" data-auto-submit>
        <option value="kontenjan"${sirala === 'kontenjan' ? ' selected' : ''}>En çok kontenjan</option>
        <option value="yerlesen"${sirala === 'yerlesen' ? ' selected' : ''}>En çok atanan (yerleşen)</option>
        <option value="kadro"${sirala === 'kadro' ? ' selected' : ''}>En çok kadro / ilan</option>
        <option value="ort_asc"${sirala === 'ort_asc' ? ' selected' : ''}>En düşük ortalama taban (10+ atama)</option>
        <option value="min_asc"${sirala === 'min_asc' ? ' selected' : ''}>En düşük kapanış puanı (10+ atama)</option>
      </select>
    </label>
    <label class="alan">Bölüm veya kod ara
      <input type="search" name="ara" value="${esc(ara)}" placeholder="örn. hemşirelik, mühendis, muhasebe, 3047…">
    </label>
    <label class="alan">Göster
      <select name="limit" data-auto-submit>
        ${[[50, 'İlk 50'], [100, 'İlk 100'], [250, 'İlk 250'], [1000, 'Tümü']].map(([k, v]) =>
          `<option value="${k}"${limitSec === k ? ' selected' : ''}>${v}</option>`
        ).join('')}
      </select>
    </label>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
    <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:.92rem;">
      <label><input type="hidden" name="genel" value="0"><input type="checkbox" name="genel" value="1"${genelGizle ? ' checked' : ''} data-auto-submit> Genel kodları (2001 / 3001 / 4001) gizle</label>
      <label><input type="checkbox" name="aof" value="1"${sadeceAof ? ' checked' : ''} data-auto-submit> Sadece <b>açıköğretimde aktif</b> olanları göster</label>
    </div>
    <button class="btn">Filtrele</button>
  </div>
</form>

${aciktanBilgiNotu(kaynak)}
${!liste.length ? '<div class="bos-durum">Bu kriterlere uyan nitelik kodu bulunamadı.</div>' : `
  ${liste.length >= 3 && ara === '' ? `<section class="podyum">${[0, 1, 2].map(i => {
    const r = liste[i], D = DUZEYLER[r.duzey];
    return `<a class="kart podyum-kart p${i + 1}" href="${hashUrl('bolum', { nitelik: r.kod })}">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span class="etiket">${madalya[i]} · ${esc(r.kod)}</span>
        ${D ? `<small class="silik">${esc(D.ad + ' · ' + D.puan)}</small>` : ''}
      </div>
      <b style="font-size:1rem;">${esc(strimwidth(kisaBolum(r.aciklama), 120))}</b>
      ${aofRozetleri(r.kod)}
      <div class="kars-sayilar">
        <div><b>${sayi(r.kontenjan)}</b><span>kontenjan (${sayi(r.yerlesen)} atanan)</span></div>
        <div><b>${puan(r.ort_taban)}</b><span>ort. taban (min ${puan(r.min_taban)})</span></div>
      </div>
    </a>`;
  }).join('')}</section>` : ''}

  <p class="silik">${liste.length} nitelik kodu listeleniyor (${yilBas === yilSon ? `${yilBas} yılı` : `${yilBas}–${yilSon} arası`}). Satıra tıklayarak o bölümün tüm ilanlarını ve yıllara göre taban puanlarını görebilirsin.</p>
  <div class="tablo-kap"><table class="tablo">
    <thead><tr><th>#</th><th>Açıköğretim</th><th>Kod</th><th>Bölüm Adı / Öğrenim Koşulu</th><th>Düzey</th><th class="sag">Kontenjan</th><th class="sag">Kadro / İlan</th><th class="sag">Atanan (Yerleşen)${osymTag}</th><th class="sag">En Düşük Taban${osymTag}</th><th class="sag">Ortalama Taban${osymTag}</th><th class="sag">En Yüksek Tavan${osymTag}</th></tr></thead>
    <tbody>
    ${liste.map((r, i) => {
      const D = DUZEYLER[r.duzey];
      const barVal = Number(sirala === 'yerlesen' ? r.yerlesen : r.kontenjan) || 0;
      const bar = Math.round((barVal / maxBar) * 100);
      return `<tr class="tik" data-href="${hashUrl('bolum', { nitelik: r.kod, kaynak: kaynak !== 'hepsi' ? kaynak : '' })}">
        <td class="sira-no">${i + 1}</td>
        <td>${aofRozetleri(r.kod)}</td>
        <td><span class="rozet rozet-ok">${esc(r.kod)}</span></td>
        <td><b>${esc(kisaBolum(r.aciklama))}</b></td>
        <td><span class="etiket">${esc(D ? D.ad : r.duzey)}</span></td>
        <td class="sag"><b>${sayi(r.kontenjan)}</b><div class="mini-bar"><i style="width:${Math.max(2, bar)}%"></i></div>${Number(r.bos) > 0 ? `<small class="turuncu">${sayi(r.bos)} boş</small>` : ''}</td>
        <td class="sag">${sayi(r.kadro)}</td>
        <td class="sag">${sayi(r.yerlesen)}</td>
        <td class="sag"><b>${puan(r.min_taban)}</b></td>
        <td class="sag">${puan(r.ort_taban)}</td>
        <td class="sag">${puan(r.max_tavan)}</td>
      </tr>`;
    }).join('')}
    </tbody>
  </table></div>
`}`,
    };
  }

  /* ==================== 5. KARŞILAŞTIR ==================== */
  function renderKarsilastir(params) {
    const kodlar = kodlarAl(params.get('kodlar')).slice(0, 6);
    const kaynak = kaynakAl(params, 'hepsi');
    const secYil = parseInt(params.get('yil') || '0', 10) || 0;
    const { yillar: tumYillarDb, minYil, maxYil, yilBas, yilSon, yilFiltreli } = getYilRange(params);

    const aciklama = DB.nitelikAciklamalari(kodlar);
    const duzeyler = {};
    if (kodlar.length) {
      const inSql = kodlar.map(() => '?').join(',');
      for (const r of DB.q(`SELECT kod, duzey FROM nitelik_genel WHERE kod IN (${inSql})`, kodlar)) {
        duzeyler[r.kod] = r.duzey;
      }
    }

    const veri = [];
    const tumYilSet = new Set();
    const tumKadroKod = [];

    for (const kod of kodlar) {
      const qp = [kod];
      let ySql = ' AND ' + kaynakSql(kaynak);
      if (yilFiltreli) { ySql += ' AND y.yil BETWEEN ? AND ?'; qp.push(yilBas, yilSon); }
      const kadrolar = DB.q(
        `SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
         WHERE k.id IN (SELECT kadro_id FROM kadro_nitelik WHERE kod = ?) ${ySql}
         ORDER BY y.yil DESC, y.tarih DESC, y.no DESC, k.taban DESC NULLS LAST`, qp
      );
      const yillik = new Map(), kurum = new Map(), unvan = new Map(), tumTaban = [];
      let tavan = null, kontTop = 0, yerlTop = 0, bosTop = 0;

      for (const k of kadrolar) {
        for (const kk of String(k.nitelikler || '').split(/\s+/)) if (kk) tumKadroKod.push(kk);
        const y = Number(k.yil);
        tumYilSet.add(y);
        if (!yillik.has(y)) yillik.set(y, { kadro: 0, kontenjan: 0, yerlesen: 0, bos: 0, tabanlar: [], tavan: null, bloklar: new Map() });
        const Y = yillik.get(y);
        Y.kadro++;
        Y.kontenjan += Number(k.kontenjan || 0);
        Y.yerlesen += Number(k.yerlesen || 0);
        Y.bos += Number(k.bos || 0);
        if (k.taban != null) { Y.tabanlar.push(Number(k.taban)); tumTaban.push(Number(k.taban)); }
        if (k.tavan != null) {
          Y.tavan = Math.max(Y.tavan ?? 0, Number(k.tavan));
          tavan = Math.max(tavan ?? 0, Number(k.tavan));
        }
        if (!Y.bloklar.has(k.yerlestirme_id)) Y.bloklar.set(k.yerlestirme_id, { bilgi: k, kadrolar: [] });
        Y.bloklar.get(k.yerlestirme_id).kadrolar.push(k);

        kontTop += Number(k.kontenjan || 0);
        yerlTop += Number(k.yerlesen || 0);
        bosTop += Number(k.bos || 0);

        for (const [alan, map] of [['kurum', kurum], ['unvan', unvan]]) {
          const val = k[alan] || '—';
          if (!map.has(val)) map.set(val, { kontenjan: 0, tabanlar: [] });
          const e = map.get(val);
          e.kontenjan += Number(k.kontenjan || 0);
          if (k.taban != null) e.tabanlar.push(Number(k.taban));
        }
      }
      const top6 = map => [...map.entries()].sort((a, b) => b[1].kontenjan - a[1].kontenjan).slice(0, 6);
      const ad = kisaBolum(aciklama[kod] || '') || ('Nitelik ' + kod);
      veri.push({
        kod, ad, kisa: `${kod} · ${strimwidth(ad, 32)}`,
        duzey: duzeyler[kod] || null,
        kadro: kadrolar.length, kontenjan: kontTop, yerlesen: yerlTop, bos: bosTop,
        min: tumTaban.length ? Math.min(...tumTaban) : null,
        medyan: medyan(tumTaban), ort: ort(tumTaban), max: tavan,
        kurumSay: kurum.size, yillik,
        topKurum: top6(kurum), topUnvan: top6(unvan),
      });
    }

    const tumYillar = [...tumYilSet].sort((a, b) => b - a);
    Object.assign(aciklama, DB.nitelikAciklamalari(tumKadroKod));

    const grafikMin = [], grafikOrt = [], grafikKont = [];
    for (const v of veri) {
      const m = {}, o = {}, kn = {};
      for (const y of tumYillar) {
        const Y = v.yillik.get(y);
        m[y] = (Y && Y.tabanlar.length) ? Math.min(...Y.tabanlar) : null;
        o[y] = (Y && Y.tabanlar.length) ? ort(Y.tabanlar) : null;
        kn[y] = Y ? Y.kontenjan : 0;
      }
      grafikMin.push({ ad: v.kisa, veri: m });
      grafikOrt.push({ ad: v.kisa, veri: o });
      grafikKont.push({ ad: v.kisa, veri: kn });
    }

    const gosterYil = secYil > 0 ? secYil : 0;
    const karsBase = {
      kodlar: kodlar.join(' '),
      yil_bas: yilBas > minYil ? yilBas : '',
      yil_son: yilSon < maxYil ? yilSon : '',
    };

    let bodyHtml = '';
    if (!veri.length) {
      bodyHtml = `<div class="bos-durum">Karşılaştırmak istediğin bölümleri veya nitelik kodlarını yukarıdaki kutudan seçip <b>Karşılaştır</b>'a bas.<br>
        2020–2026 yılları arasındaki kontenjan, yerleşen, taban/tavan puanları ve en çok alım yapan kurumları yan yana görebilirsin.</div>`;
    } else {
      bodyHtml = `
      ${aciktanBilgiNotu(kaynak)}
      ${veri.length === 1 ? '<div class="uyari">Yan yana karşılaştırma için yukarıdan en az bir bölüm/nitelik kodu daha ekleyebilirsin.</div>' : ''}

      <section class="kars-izgara">
        ${veri.map((v, i) => {
          const D = DUZEYLER[v.duzey];
          return `<div class="kart kars-kart r${i % 6}">
            <div>
              <span class="etiket">${esc(v.kod)}${D ? ` · ${D.ad} (${D.puan})` : ''}</span>
              <h3 style="margin-top:8px;">${esc(v.ad)}</h3>
            </div>
            <div class="kars-sayilar">
              <div><b>${sayi(v.kontenjan)}</b><span>toplam kontenjan</span></div>
              <div><b>${sayi(v.yerlesen)}</b><span>toplam yerleşen</span></div>
              <div><b>${sayi(v.kadro)}</b><span>kadro / ilan</span></div>
              <div><b>${sayi(v.kurumSay)}</b><span>farklı kurum</span></div>
              <div><b>${puan(v.min)}</b><span>en düşük taban</span></div>
              <div><b>${puan(v.ort)}</b><span>ortalama taban</span></div>
              <div><b>${puan(v.medyan)}</b><span>ortanca taban</span></div>
              <div><b>${puan(v.max)}</b><span>en yüksek tavan</span></div>
            </div>
            <a href="${hashUrl('bolum', { nitelik: v.kod })}" class="silik" style="font-size:.86rem;">Tüm kadrolarını incele →</a>
          </div>`;
        }).join('')}
      </section>

      <section class="iki-kolon">
        <div class="kart"><h2>Yıllara göre en düşük taban puan</h2>${svgGrafik(grafikMin)}</div>
        <div class="kart"><h2>Yıllara göre toplam kontenjan</h2>${svgGrafik(grafikKont, ' kişi', 0)}</div>
      </section>

      <section class="kart"><h2>Yıllara göre ortalama taban puan</h2>${svgGrafik(grafikOrt)}</section>

      <section class="kart">
        <h2>Yıl yıl yan yana detaylı karşılaştırma</h2>
        <div class="tablo-kap"><table class="tablo kars-tablo">
          <thead><tr><th>Yıl</th>${veri.map((v, i) => `<th><i class="kars-renk g-s${i % 6}"></i>${esc(v.kisa)}</th>`).join('')}</tr></thead>
          <tbody>
          ${tumYillar.map(y => {
            const minler = veri.map(v => { const Y = v.yillik.get(y); return Y && Y.tabanlar.length ? Math.min(...Y.tabanlar) : null; }).filter(x => x != null);
            const kontlar = veri.map(v => (v.yillik.get(y)?.kontenjan || 0));
            const enDusukTaban = minler.length ? Math.min(...minler) : null;
            const enCokKont = kontlar.length ? Math.max(...kontlar) : 0;
            return `<tr><td><b>${y}</b></td>${veri.map(v => {
              const Y = v.yillik.get(y);
              if (!Y) return '<td class="hucre"><span class="silik">Alım yok</span></td>';
              const mn = Y.tabanlar.length ? Math.min(...Y.tabanlar) : null;
              const tCls = (veri.length > 1 && mn != null && mn === enDusukTaban) ? 'yesil' : '';
              const kCls = (veri.length > 1 && Y.kontenjan > 0 && Y.kontenjan === enCokKont) ? 'yesil' : '';
              return `<td class="hucre">
                <div>Taban: <b class="${tCls}">${puan(mn)}</b> · Tavan: ${puan(Y.tavan)}</div>
                <span class="alt-bilgi">Ort: ${puan(ort(Y.tabanlar))} · Ortanca: ${puan(medyan(Y.tabanlar))}</span>
                <span class="alt-bilgi"><b class="${kCls}">${sayi(Y.kontenjan)} kontenjan</b> · ${sayi(Y.yerlesen)} yerleşen${Y.bos ? ` · <span class="turuncu">${Y.bos} boş</span>` : ''} (${sayi(Y.kadro)} kadro)</span>
              </td>`;
            }).join('')}</tr>`;
          }).join('')}
          </tbody>
        </table></div>
        ${veri.length > 1 ? '<p class="silik kucuk-not" style="margin-top:16px;">Yeşil değerler o yıl karşılaştırılan bölümler arasında en düşük taban puanı ve en yüksek kontenjanı gösterir.</p>' : ''}
      </section>

      <h2>En çok alım yapan kurumlar ve ünvanlar (yan yana)</h2>
      <section class="kars-izgara">
        ${veri.map((v, i) => `
          <div class="kart kars-kart r${i % 6}">
            <h3>${esc(v.kisa)}</h3>
            <div>
              <b class="silik" style="font-size:.82rem;">ÜNVANLAR</b>
              <ol class="sirali" style="margin-top:6px;">
                ${v.topUnvan.map(([ad, d]) => `<li><span>${esc(ad)}</span><small class="silik">${sayi(d.kontenjan)} kont. · ort. ${puan(ort(d.tabanlar))}</small></li>`).join('')}
              </ol>
            </div>
            <div style="margin-top:6px;">
              <b class="silik" style="font-size:.82rem;">KURUMLAR</b>
              <ol class="sirali" style="margin-top:6px;">
                ${v.topKurum.map(([ad, d]) => `<li><span>${esc(ad)}</span><small class="silik">${sayi(d.kontenjan)} kont. · ort. ${puan(ort(d.tabanlar))}</small></li>`).join('')}
              </ol>
            </div>
          </div>`).join('')}
      </section>

      <h2 id="detay-liste">Yerleştirme bazında kadrolar (yan yana)</h2>
      ${tumYillar.length > 1 ? `<div class="yil-cipleri">
        <a class="${gosterYil === 0 ? 'aktif' : ''}" href="${esc(hashUrl('karsilastir', karsBase, 'detay-liste'))}"><b>Tüm yıllar</b></a>
        ${tumYillar.map(y => `<a class="${gosterYil === y ? 'aktif' : ''}" href="${esc(hashUrl('karsilastir', { ...karsBase, yil: y }, 'detay-liste'))}"><b>${y}</b></a>`).join('')}
      </div>` : ''}
      <input type="search" class="tablo-filtre" placeholder="Bu listede kurum, ünvan veya il ara…" data-hedef=".yerl-blok">
      ${tumYillar.filter(y => gosterYil === 0 || y === gosterYil).map(y => `
        <details class="yil-grup" id="yil-${y}" open>
          <summary class="yil-baslik">${y}</summary>
          <section class="kars-izgara">
            ${veri.map((v, i) => {
              const Y = v.yillik.get(y);
              return `<div class="kart kars-kart r${i % 6}">
                <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;">
                  <h3 style="margin:0;">${esc(v.kisa)}</h3>
                  ${Y ? `<small class="silik">${sayi(Y.kadro)} kadro · ${sayi(Y.kontenjan)} kontenjan</small>` : ''}
                </div>
                ${!Y ? '<p class="silik" style="margin:4px 0;">Bu yılda alım yok.</p>' : [...Y.bloklar.values()].map(blok => {
                  const b = blok.bilgi;
                  const bk = blok.kadrolar.reduce((s, r) => s + Number(r.kontenjan || 0), 0);
                  return `<details class="yerl-blok kars-yerl" open>
                    <summary>${yerlestirmeEtiket(b)}${basvuruDurumRozet(b)} <b>${esc(b.yad)}</b> <span class="silik"> · ${blok.kadrolar.length} kadro · ${sayi(bk)} kont.</span></summary>
                    <div class="tablo-kap"><table class="tablo kars-detay-tablo">
                      <thead><tr><th>Kurum / Ünvan / İl</th><th class="sag">Kont. / Yerl.</th><th class="sag">Taban / Tavan</th><th>Nitelikler</th></tr></thead>
                      <tbody>${blok.kadrolar.map(r => `
                        <tr class="tik" data-href="${hashUrl('kadro', { id: r.id })}">
                          <td><b>${esc(r.unvan)}</b><br><small>${esc(r.kurum)}</small><br><small class="silik">${esc(r.il)}${r.ilce ? ' / ' + esc(r.ilce) : ''}</small></td>
                          <td class="sag">${sayi(r.kontenjan)} / ${sayi(r.yerlesen)}${r.bos > 0 ? `<br><small class="turuncu">${r.bos} boş</small>` : ''}</td>
                          <td class="sag"><b>${puan(r.taban)}</b><br><small class="silik">${puan(r.tavan)}</small></td>
                          <td class="rozetler">${kodRozetleri(r.nitelikler, aciklama, [v.kod])}</td>
                        </tr>`).join('')}</tbody>
                    </table></div>
                  </details>`;
                }).join('')}
              </div>`;
            }).join('')}
          </section>
        </details>`).join('')}`;
    }

    return {
      title: 'Bölüm Karşılaştır',
      nav: 'karsilastir',
      html: `
<h1>Bölüm / Nitelik Karşılaştır</h1>
<form class="kart filtre" data-route="karsilastir" id="puanForm">
  ${kaynakSecici(kaynak)}
  <div class="filtre-izgara" style="grid-template-columns:1fr 220px;">
    <div class="alan">
      <span>Karşılaştırılacak bölümler / nitelik kodları <small class="silik">(en fazla 6 adet seçebilirsin)</small></span>
      <div class="cip-kutu" id="cipKutu">
        ${kodlar.map(k => `<span class="cip" data-kod="${esc(k)}" title="${esc(aciklama[k] || '')}">${esc(k)} <small>${esc(strimwidth(kisaBolum(aciklama[k] || ''), 50))}</small><button type="button">×</button></span>`).join('')}
        <div class="otomatik cip-giris" data-tur="nitelik" data-hedef="cip">
          <input type="search" placeholder="Bölüm adı veya nitelik kodu yazıp seç (örn. 4431, 4421, tıbbi dokümantasyon)…" autocomplete="off"${kodlar.length ? '' : ' autofocus'}>
          <ul class="oneriler"></ul>
        </div>
      </div>
      <input type="hidden" name="kodlar" id="kodlar" value="${esc(kodlar.join(' '))}">
    </div>
    <div class="alan"><span>Yıl aralığı</span>${yilSecSelects(tumYillarDb, yilBas, yilSon, true)}</div>
  </div>
  <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px;">
    <button class="btn">Karşılaştır</button>
    <div class="hizli">
      Örnekler:
      <a href="${hashUrl('karsilastir', { kodlar: '4431 4421 4429' })}">İşletme · İktisat · Maliye</a>
      <a href="${hashUrl('karsilastir', { kodlar: '3047 3005 3025' })}">Tıbbi Dok. · İlk ve Acil · Anestezi</a>
      <a href="${hashUrl('karsilastir', { kodlar: '4611 4639 4669' })}">Elektrik-Elektronik · Makine · İnşaat Müh.</a>
      <a href="${hashUrl('karsilastir', { kodlar: '3249 3173 3163' })}">Bilgisayar Prog. · Muhasebe · İşletme (Ön Lisans)</a>
    </div>
  </div>
</form>
${bodyHtml}`,
    };
  }

  /* ==================== 6. KESİŞİM / FARK ==================== */
  function renderKesisim(params) {
    const kodlar = kodlarAl(params.get('kodlar')).slice(0, 4);
    const kaynak = kaynakAl(params, 'hepsi');
    let secGrup = (params.get('grup') || '').trim();
    const { yillar: tumYillarDb, minYil, maxYil, yilBas, yilSon, yilFiltreli } = getYilRange(params);
    const yilEtiket = yilBas === yilSon ? `${yilBas}` : `${yilBas}–${yilSon}`;
    const aciklama = DB.nitelikAciklamalari(kodlar);

    const n = kodlar.length;
    const tamMask = n > 0 ? (1 << n) - 1 : 0;
    const par = {
      kodlar: kodlar.join(' '),
      kaynak: kaynak !== 'hepsi' ? kaynak : '',
      yil_bas: yilBas > minYil ? yilBas : '',
      yil_son: yilSon < maxYil ? yilSon : '',
    };

    let bodyHtml = '';
    if (n < 2) {
      bodyHtml = `<div class="bos-durum">En az <b>2 nitelik kodu</b> seçip <b>Analiz Et</b>'e bas.<br>
        Örneğin <code>3163</code> ve <code>3173</code> seçtiğinde; ikisinin birlikte geçtiği ilanları, sadece 3163'ün olduğu ilanları ve sadece 3173'ün olduğu ilanları ayrı ayrı gösterir.</div>`;
    } else {
      const inSql = kodlar.map(() => '?').join(',');
      const p = [...kodlar];
      let yilSql = ' AND ' + kaynakSql(kaynak);
      if (yilFiltreli) { yilSql += ' AND y.yil BETWEEN ? AND ?'; p.push(yilBas, yilSon); }

      const kadrolar = DB.q(
        `SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
         WHERE k.id IN (SELECT kadro_id FROM kadro_nitelik WHERE kod IN (${inSql})) ${yilSql}
         ORDER BY y.yil DESC, y.tarih DESC, y.no DESC, k.taban DESC NULLS LAST`, p
      );

      const gruplarMap = new Map();
      for (let m = 1; m <= tamMask; m++) {
        const varArr = [], yokArr = [];
        for (let i = 0; i < n; i++) {
          if (m & (1 << i)) varArr.push(kodlar[i]); else yokArr.push(kodlar[i]);
        }
        gruplarMap.set(m, { mask: m, var: varArr, yok: yokArr, varSay: varArr.length, kadro: 0, kontenjan: 0, yerlesen: 0, tabanlar: [], liste: [] });
      }
      const ozetKod = {};
      for (const kod of kodlar) {
        ozetKod[kod] = { toplam: 0, toplamKont: 0, sadece: 0, sadeceKont: 0, ortak: 0, ortakKont: 0, tabanlar: [], son3Kont: 0, son3Kadro: 0 };
      }

      const enYeniYil = yilSon;
      const son3Esik = Math.max(yilBas, enYeniYil - 2);
      const yillikMask = new Map();
      let toplamKadro = 0, toplamKont = 0;

      for (const k of kadrolar) {
        const set = new Set(String(k.nitelikler || '').trim().split(/\s+/).filter(Boolean));
        let m = 0;
        for (let i = 0; i < n; i++) if (set.has(kodlar[i])) m |= (1 << i);
        if (m === 0) continue;

        const y = Number(k.yil);
        if (!yillikMask.has(y)) yillikMask.set(y, new Map());
        const ym = yillikMask.get(y);
        if (!ym.has(m)) ym.set(m, { kadro: 0, kontenjan: 0 });
        ym.get(m).kadro++;
        ym.get(m).kontenjan += Number(k.kontenjan || 0);

        toplamKadro++;
        toplamKont += Number(k.kontenjan || 0);
        const g = gruplarMap.get(m);
        g.kadro++;
        g.kontenjan += Number(k.kontenjan || 0);
        g.yerlesen += Number(k.yerlesen || 0);
        if (k.taban != null) g.tabanlar.push(Number(k.taban));
        g.liste.push(k);

        const tek = (m & (m - 1)) === 0;
        for (let i = 0; i < n; i++) {
          if (!(m & (1 << i))) continue;
          const kd = kodlar[i], o = ozetKod[kd];
          o.toplam++;
          o.toplamKont += Number(k.kontenjan || 0);
          if (k.taban != null) o.tabanlar.push(Number(k.taban));
          if (y >= son3Esik) { o.son3Kadro++; o.son3Kont += Number(k.kontenjan || 0); }
          if (tek) { o.sadece++; o.sadeceKont += Number(k.kontenjan || 0); }
          else { o.ortak++; o.ortakKont += Number(k.kontenjan || 0); }
        }
      }

      const gruplarSirali = [...gruplarMap.values()].sort((a, b) => (b.varSay - a.varSay) || (b.kadro - a.kadro));
      const yillikYillar = [...yillikMask.keys()].sort((a, b) => b - a);

      const renkPalet = ['#12965a', '#2f5bea', '#e0533d', '#9b51e0', '#d9731a', '#0e9aa7', '#c23b8a', '#607d8b'];
      const grupRenk = {}, grupAd = {};
      gruplarSirali.forEach((g, ri) => {
        grupRenk[g.mask] = renkPalet[ri % renkPalet.length];
        grupAd[g.mask] = g.varSay === n
          ? `Hepsi birlikte (${g.var.join('+')})`
          : (g.varSay === 1 ? `Sadece ${g.var[0]}` : `${g.var.join('+')} (${g.yok.join(',')} yok)`);
      });

      if (!secGrup) {
        const tamG = gruplarMap.get(tamMask);
        secGrup = String(tamG && tamG.kadro > 0 ? tamMask : gruplarSirali[0].mask);
      }

      const seciliGrup = secGrup === 'hepsi' ? null : gruplarMap.get(Number(secGrup));
      const seciliListe = secGrup === 'hepsi' ? kadrolar : (seciliGrup ? seciliGrup.liste : []);
      const tumKod = [];
      for (const r of seciliListe) for (const kk of String(r.nitelikler || '').split(/\s+/)) if (kk) tumKod.push(kk);
      Object.assign(aciklama, DB.nitelikAciklamalari(tumKod));

      // Tavsiye köşesi puanlaması
      const maxKont = Math.max(1, ...kodlar.map(kd => ozetKod[kd].toplamKont));
      const maxSon3 = Math.max(1, ...kodlar.map(kd => ozetKod[kd].son3Kont));
      const maxSadece = Math.max(1, ...kodlar.map(kd => ozetKod[kd].sadeceKont));
      const ortTabanlar = {};
      for (const kd of kodlar) ortTabanlar[kd] = ort(ozetKod[kd].tabanlar);
      const doluTaban = Object.values(ortTabanlar).filter(v => v != null);
      const minOrtT = doluTaban.length ? Math.min(...doluTaban) : null;
      const maxOrtT = doluTaban.length ? Math.max(...doluTaban) : null;

      const tavsiyeSirali = kodlar.map(kd => {
        const o = ozetKod[kd];
        const pKont = 45 * (o.toplamKont / maxKont);
        const pSon3 = 25 * (o.son3Kont / maxSon3);
        const pSadece = 10 * (o.sadeceKont / maxSadece);
        const pTaban = (ortTabanlar[kd] == null || maxOrtT == null || (maxOrtT - minOrtT) < 0.01)
          ? 20
          : 20 * ((maxOrtT - ortTabanlar[kd]) / (maxOrtT - minOrtT));
        return {
          kod: kd,
          ad: kisaBolum(aciklama[kd] || '') || ('Nitelik ' + kd),
          skor: Math.round(pKont + pSon3 + pTaban + pSadece),
          kapsama: toplamKont > 0 ? Math.round(o.toplamKont * 1000 / toplamKont) / 10 : 0,
          ortTaban: ortTabanlar[kd],
          minTaban: o.tabanlar.length ? Math.min(...o.tabanlar) : null,
          o,
        };
      }).sort((a, b) => (b.skor - a.skor) || (b.o.toplamKont - a.o.toplamKont));

      let tavsiyeHtml = '';
      if (tavsiyeSirali.length && toplamKadro > 0) {
        const b1 = tavsiyeSirali[0], b2 = tavsiyeSirali[1] || null;
        const birinciBit = 1 << kodlar.indexOf(b1.kod);
        let enIyiEk = null;
        for (const aday of tavsiyeSirali) {
          if (aday.kod === b1.kod) continue;
          const bit = 1 << kodlar.indexOf(aday.kod);
          let ekKadro = 0, ekKont = 0;
          for (const g of gruplarSirali) {
            if ((g.mask & bit) && !(g.mask & birinciBit)) { ekKadro += g.kadro; ekKont += g.kontenjan; }
          }
          if (!enIyiEk || ekKont > enIyiEk.ekKont) {
            enIyiEk = {
              kod: aday.kod, ad: aday.ad, ekKadro, ekKont,
              artisYuzde: toplamKont > 0 ? Math.round(ekKont * 1000 / toplamKont) / 10 : 0,
            };
          }
        }
        const sebepler = [
          `Seçtiğin kodlar arasındaki toplam <b>${sayi(toplamKont)} kontenjanın %${fmtNum(b1.kapsama, 1)}'ine</b> (${sayi(b1.o.toplamKont)} kontenjan · ${sayi(b1.o.toplam)} kadro) tek başına başvurabiliyorsun.`,
        ];
        if (b1.o.sadeceKont > 0) {
          sebepler.push(`Diğer seçtiğin kodların hiçbiriyle başvurulamayan <b>${sayi(b1.o.sadeceKont)} benzersiz kontenjan</b> (${sayi(b1.o.sadece)} kadro) sadece bu kodda var.`);
        }
        if (yilBas !== yilSon && b1.o.son3Kont > 0) {
          sebepler.push(`Son dönemde (${son3Esik}–${enYeniYil}) güncel olarak <b>${sayi(b1.o.son3Kont)} kontenjan</b> (${sayi(b1.o.son3Kadro)} kadro) açmış.`);
        }
        if (b1.ortTaban != null) {
          let tYazi = `Ortalama taban puanı <b>${puan(b1.ortTaban)}</b>, en düşük kapanış <b>${puan(b1.minTaban)}</b>.`;
          if (b2 && b2.ortTaban != null) {
            const farkT = b2.ortTaban - b1.ortTaban;
            if (farkT >= 0.5) tYazi += ` En yakın rakibi <b>${esc(b2.kod)}</b>'ten ortalama <b>${fmtNum(farkT, 2)} puan daha düşük</b> tabanla kapatıyor (atanma avantajı).`;
            else if (farkT <= -0.5) tYazi += ` (Not: <b>${esc(b2.kod)}</b> ortalama ${fmtNum(Math.abs(farkT), 2)} puan daha düşük kapatsa da kontenjan gücü nedeniyle <b>${esc(b1.kod)}</b> öne çıkıyor.)`;
          }
          sebepler.push(tYazi);
        }
        let ikinciYorum = '';
        if (enIyiEk) {
          if (enIyiEk.artisYuzde >= 25) {
            ikinciYorum = `İkinci bir bölüm daha okumak istersen en mantıklı tamamlayıcı <b>${esc(enIyiEk.kod)}</b> (${esc(strimwidth(enIyiEk.ad, 55))}): sana <b>+${sayi(enIyiEk.ekKont)} yeni kontenjan</b> (+${sayi(enIyiEk.ekKadro)} kadro, toplamda +%${fmtNum(enIyiEk.artisYuzde, 1)} ek kapsama) kazandırır — <b>okumaya değer</b>.`;
          } else if (enIyiEk.artisYuzde >= 10) {
            ikinciYorum = `İkinci bölüm olarak <b>${esc(enIyiEk.kod)}</b> eklemek <b>+${sayi(enIyiEk.ekKont)} ek kontenjan</b> (+${sayi(enIyiEk.ekKadro)} kadro, +%${fmtNum(enIyiEk.artisYuzde, 1)}) sağlar; orta düzeyde ek fayda sunar.`;
          } else {
            ikinciYorum = `<b>${esc(b1.kod)}</b> tek başına neredeyse tüm ilanları kapsıyor. Yanına <b>${esc(enIyiEk.kod)}</b> eklesen bile sadece <b>+${sayi(enIyiEk.ekKont)} ek kontenjan</b> (+%${fmtNum(enIyiEk.artisYuzde, 1)}) kazanırsın — <b>ikinci bir bölüm için yorulmaya değmeyebilir</b>.`;
          }
        }
        tavsiyeHtml = `
        <section class="kart tavsiye-kart">
          <div class="tavsiye-ust">
            <div>
              <span class="etiket tavsiye-rozet">💡 Tavsiye Köşesi · En Mantıklı İlk Bölüm</span>
              <h2 style="margin:8px 0 4px;">${esc(b1.kod)} · ${esc(b1.ad)}</h2>
            </div>
            <div class="tavsiye-skor"><b>${b1.skor}</b><span>/ 100 puan</span></div>
          </div>
          <ul class="tavsiye-sebepler">${sebepler.map(s => `<li>${s}</li>`).join('')}</ul>
          ${ikinciYorum ? `<div class="tavsiye-ek">🎓 <b>2. Bölüm Değerlendirmesi:</b> ${ikinciYorum}</div>` : ''}
          <div class="tavsiye-sirala">
            ${tavsiyeSirali.map((t, si) => `<span class="tavsiye-hap ${si === 0 ? 'birinci' : ''}"><b>#${si + 1} ${esc(t.kod)}</b> · ${t.skor}/100 <small>(%${fmtNum(t.kapsama, 1)} kapsama · ort. ${puan(t.ortTaban)})</small></span>`).join('')}
          </div>
          <small class="silik" style="display:block;margin-top:8px;">Puanlama kriterleri: %45 toplam kontenjan gücü, %25 son 3 yıl güncel alım, %20 düşük taban puan avantajı, %10 sadece o koda özel benzersiz kontenjan.</small>
        </section>`;
      }

      const genelKadroDilim = [], genelKontDilim = [];
      for (const g of gruplarSirali) {
        if (g.kadro <= 0) continue;
        genelKadroDilim.push({ ad: grupAd[g.mask], deger: g.kadro, renk: grupRenk[g.mask] });
        genelKontDilim.push({ ad: grupAd[g.mask], deger: g.kontenjan, renk: grupRenk[g.mask] });
      }

      const grupBaslik = secGrup === 'hepsi'
        ? 'Tüm kadrolar (Birleşim)'
        : (seciliGrup ? `Var: ${seciliGrup.var.join(', ')}${seciliGrup.yok.length ? ' · Yok: ' + seciliGrup.yok.join(', ') : ' (Hepsi birlikte)'}` : 'Grup');

      let listeHtml = '';
      if (!seciliListe.length) {
        listeHtml = '<div class="bos-durum">Bu kombinasyona uyan kadro bulunamadı.</div>';
      } else {
        const yerl = new Map();
        for (const r of seciliListe) {
          if (!yerl.has(r.yerlestirme_id)) yerl.set(r.yerlestirme_id, { bilgi: r, kadrolar: [] });
          yerl.get(r.yerlestirme_id).kadrolar.push(r);
        }
        let sonYil = null;
        let bloklar = '';
        for (const [, blok] of yerl) {
          const b = blok.bilgi;
          if (sonYil !== Number(b.yil)) {
            if (sonYil !== null) bloklar += '</details>';
            sonYil = Number(b.yil);
            bloklar += `<details class="yil-grup" id="yil-${sonYil}" open><summary class="yil-baslik">${sonYil}</summary>`;
          }
          const bk = blok.kadrolar.reduce((s, r) => s + Number(r.kontenjan || 0), 0);
          bloklar += `<details class="kart yerl-blok" open>
            <summary>${yerlestirmeEtiket(b)}${basvuruDurumRozet(b)} <b>${esc(b.yad)}</b> <span class="silik"> · ${blok.kadrolar.length} kadro · ${sayi(bk)} kontenjan</span></summary>
            <div class="tablo-kap"><table class="tablo">
              <thead><tr><th>Kurum</th><th>Ünvan</th><th>İl / İlçe</th><th class="sag">Kont.</th><th class="sag">Yerleşen</th><th class="sag">Taban</th><th class="sag">Tavan</th><th>Nitelikler</th></tr></thead>
              <tbody>${blok.kadrolar.map(r => {
                const rSet = new Set(String(r.nitelikler || '').trim().split(/\s+/).filter(Boolean));
                const eksik = kodlar.filter(k => !rSet.has(k));
                return `<tr class="tik" data-href="${hashUrl('kadro', { id: r.id })}">
                  <td>${esc(r.kurum)}</td>
                  <td><b>${esc(r.unvan)}</b></td>
                  <td>${esc(r.il)}${r.ilce ? ' / ' + esc(r.ilce) : ''}</td>
                  <td class="sag">${sayi(r.kontenjan)}</td>
                  <td class="sag">${sayi(r.yerlesen)}${r.bos > 0 ? ` <small class="turuncu">(${r.bos} boş)</small>` : ''}</td>
                  <td class="sag"><b>${puan(r.taban)}</b></td>
                  <td class="sag">${puan(r.tavan)}</td>
                  <td class="rozetler">
                    ${kodRozetleri(r.nitelikler, aciklama, kodlar)}
                    ${eksik.map(ek => `<span class="rozet rozet-yok" data-tip="${esc(ek + ' BU İLANDA YOK — ' + (aciklama[ek] || ''))}">✕ ${esc(ek)}</span>`).join('')}
                  </td>
                </tr>`;
              }).join('')}</tbody>
            </table></div>
          </details>`;
        }
        if (sonYil !== null) bloklar += '</details>';
        listeHtml = `<input type="search" class="tablo-filtre" placeholder="Bu listede kurum, ünvan veya il ara…" data-hedef=".yerl-blok">${bloklar}`;
      }

      bodyHtml = `
      ${aciktanBilgiNotu(kaynak)}
      ${tavsiyeHtml}
      <section class="kars-izgara">
        ${kodlar.map((kod, i) => {
          const o = ozetKod[kod];
          const ortusmeYuzde = o.toplam > 0 ? Math.round(o.ortak * 100 / o.toplam) : 0;
          return `<div class="kart kars-kart r${i % 6}">
            <div><span class="etiket">${esc(kod)}</span><h3 style="margin-top:6px;">${esc(kisaBolum(aciklama[kod] || '') || ('Nitelik ' + kod))}</h3></div>
            <div class="kars-sayilar">
              <div><b>${sayi(o.toplam)}</b><span>toplam kadro (${sayi(o.toplamKont)} kont.)</span></div>
              <div><b class="yesil">+${sayi(o.sadece)}</b><span>sadece bunda var (+${sayi(o.sadeceKont)} kont.)</span></div>
              <div><b>${sayi(o.ortak)}</b><span>diğerleriyle ortak (${sayi(o.ortakKont)} kont.)</span></div>
              <div><b>%${ortusmeYuzde}</b><span>örtüşme oranı</span></div>
            </div>
            <div>
              <small class="silik">Bu kodun ilanlarının %${ortusmeYuzde}'i seçtiğin diğer kodlardan en az birini de kabul ediyor.</small>
              <div class="cubuk"><i style="width:${ortusmeYuzde}%"></i></div>
            </div>
          </div>`;
        }).join('')}
      </section>

      <section class="iki-kolon">
        <div class="kart">
          <h2>Kadro Dağılımı (${esc(yilEtiket)})</h2>
          <div class="pasta-kutu">
            ${svgPasta(genelKadroDilim, 185, 'kadro')}
            <ul class="pasta-lejant">${genelKadroDilim.map(d => `<li><i style="background:${esc(d.renk)}"></i><span>${esc(d.ad)}</span><b>${sayi(d.deger)} <small class="silik">(%${toplamKadro ? fmtNum(d.deger * 100 / toplamKadro, 1) : '0'})</small></b></li>`).join('')}</ul>
          </div>
        </div>
        <div class="kart">
          <h2>Kontenjan Dağılımı (${esc(yilEtiket)})</h2>
          <div class="pasta-kutu">
            ${svgPasta(genelKontDilim, 185, 'kontenjan')}
            <ul class="pasta-lejant">${genelKontDilim.map(d => `<li><i style="background:${esc(d.renk)}"></i><span>${esc(d.ad)}</span><b>${sayi(d.deger)} <small class="silik">(%${toplamKont ? fmtNum(d.deger * 100 / toplamKont, 1) : '0'})</small></b></li>`).join('')}</ul>
          </div>
        </div>
      </section>

      ${yillikYillar.length > 1 ? `<section class="kart">
        <h2>Yıllara Göre Yüzdelik Dilimler</h2>
        <div class="pasta-yil-izgara">
          ${yillikYillar.map(y => {
            const ym = yillikMask.get(y);
            const dilim = []; let yTop = 0;
            for (const g of gruplarSirali) {
              const val = ym.get(g.mask)?.kadro || 0;
              if (val <= 0) continue;
              yTop += val;
              dilim.push({ ad: grupAd[g.mask], deger: val, renk: grupRenk[g.mask] });
            }
            return `<div class="pasta-yil-kart">
              <div class="pasta-yil-baslik"><b>${y}</b> <small class="silik">${sayi(yTop)} kadro</small></div>
              ${svgPasta(dilim, 130, 'kadro')}
              <ul class="pasta-lejant kucuk">${dilim.map(d => `<li><i style="background:${esc(d.renk)}"></i><span>${esc(d.ad)}</span><b>${sayi(d.deger)} <small class="silik">(%${yTop ? fmtNum(d.deger * 100 / yTop, 1) : '0'})</small></b></li>`).join('')}</ul>
            </div>`;
          }).join('')}
        </div>
      </section>` : ''}

      <h2>Kesişim ve Fark Grupları <small class="silik">(Toplam ${sayi(toplamKadro)} kadro · ${sayi(toplamKont)} kontenjan — incelemek istediğin gruba tıkla)</small></h2>
      <section class="kes-izgara">
        ${gruplarSirali.map(g => {
          const aktif = String(g.mask) === secGrup;
          const yuzde = toplamKadro > 0 ? Math.round(g.kadro * 1000 / toplamKadro) / 10 : 0;
          const baslik = g.varSay === n ? 'Hepsi birlikte var' : (g.varSay === 1 ? `Sadece ${g.var[0]} var` : `${g.yok.length} kod eksik`);
          return `<a class="kes-kart ${aktif ? 'aktif' : ''}" href="${esc(hashUrl('kesisim', { ...par, grup: g.mask }, 'ilan-listesi'))}">
            <div style="display:flex;justify-content:space-between;align-items:center;"><b>${esc(baslik)}</b><small class="silik">%${fmtNum(yuzde, 1)}</small></div>
            <div>
              ${g.var.map(k => `<span class="rozet rozet-var" data-tip="${esc(k + ' — ' + (aciklama[k] || ''))}">✓ ${esc(k)}</span>`).join('')}
              ${g.yok.map(k => `<span class="rozet rozet-yok" data-tip="${esc(k + ' YOK — ' + (aciklama[k] || ''))}">✕ ${esc(k)}</span>`).join('')}
            </div>
            <div class="kes-sayi">${sayi(g.kadro)} <small style="font-weight:400;font-size:.82rem;" class="silik">kadro · ${sayi(g.kontenjan)} kontenjan</small></div>
            <small class="silik">${g.tabanlar.length ? `En düşük: <b>${puan(Math.min(...g.tabanlar))}</b> · Ort: ${puan(ort(g.tabanlar))}` : 'Kadro yok'}</small>
          </a>`;
        }).join('')}
        <a class="kes-kart ${secGrup === 'hepsi' ? 'aktif' : ''}" href="${esc(hashUrl('kesisim', { ...par, grup: 'hepsi' }, 'ilan-listesi'))}">
          <b>Tümü (Birleşim)</b>
          <small class="silik">Seçilen kodlardan en az birini içeren tüm kadrolar</small>
          <div class="kes-sayi">${sayi(toplamKadro)} <small style="font-weight:400;font-size:.82rem;" class="silik">kadro · ${sayi(toplamKont)} kontenjan</small></div>
        </a>
      </section>

      <h2 id="ilan-listesi">${esc(grupBaslik)} <small class="silik">(${sayi(seciliListe.length)} kadro)</small></h2>
      ${listeHtml}`;
    }

    return {
      title: 'Nitelik Kesişim / Fark Analizi',
      nav: 'kesisim',
      html: `
<h1>Nitelik Kesişim &amp; Fark Analizi</h1>
<p class="silik" style="margin-top:-6px;margin-bottom:16px;">2–4 nitelik kodu seç; hangi ilanlarda <b>hepsinin birlikte</b> bulunduğunu, hangilerinde <b>sadece birinin</b> olduğunu ve ikinci bir bölüm okumanın sana gerçekten kaç ekstra kadro kazandıracağını gör.</p>

<form class="kart filtre" data-route="kesisim" id="puanForm">
  ${kaynakSecici(kaynak)}
  <div class="filtre-izgara" style="grid-template-columns:1fr 220px;">
    <div class="alan">
      <span>Analiz edilecek nitelik kodları <small class="silik">(2 ile 4 arası kod seç)</small></span>
      <div class="cip-kutu" id="cipKutu">
        ${kodlar.map(k => `<span class="cip" data-kod="${esc(k)}" title="${esc(aciklama[k] || '')}">${esc(k)} <small>${esc(strimwidth(kisaBolum(aciklama[k] || ''), 50))}</small><button type="button">×</button></span>`).join('')}
        <div class="otomatik cip-giris" data-tur="nitelik" data-hedef="cip">
          <input type="search" placeholder="Bölüm adı veya nitelik kodu yazıp seç (örn. 3163, 3173, 3181)…" autocomplete="off"${kodlar.length ? '' : ' autofocus'}>
          <ul class="oneriler"></ul>
        </div>
      </div>
      <input type="hidden" name="kodlar" id="kodlar" value="${esc(kodlar.join(' '))}">
    </div>
    <div class="alan"><span>Yıl aralığı</span>${yilSecSelects(tumYillarDb, yilBas, yilSon, true)}</div>
  </div>
  <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
    <button class="btn">Analiz Et</button>
    <div class="hizli">
      Örnekler:
      <a href="${hashUrl('kesisim', { kodlar: '3163 3173' })}">3163 (İşletme) vs 3173 (Muhasebe)</a>
      <a href="${hashUrl('kesisim', { kodlar: '3163 3173 3181' })}">3163 · 3173 · 3181 (Ön Lisans)</a>
      <a href="${hashUrl('kesisim', { kodlar: '4431 4421 4429' })}">4431 · 4421 · 4429 (Lisans İİBF)</a>
      <a href="${hashUrl('kesisim', { kodlar: '3249 3248' })}">3249 · 3248 (Bilgisayar)</a>
    </div>
  </div>
</form>
${bodyHtml}`,
    };
  }

  /* ==================== 7. YERLEŞTİRMELER ==================== */
  function renderYerlestirmeler(params) {
    const id = parseInt(params.get('id') || '0', 10) || 0;
    if (!id) {
      const kaynak = kaynakAl(params, 'hepsi');
      const liste = DB.q(
        `SELECT y.*, COUNT(k.id) AS kadro, SUM(COALESCE(k.kontenjan, k.adet, 0)) AS kontenjan, SUM(k.yerlesen) AS yerlesen, SUM(k.bos) AS bos,
                MIN(k.taban) AS min, MAX(k.tavan) AS max
         FROM yerlestirme y LEFT JOIN kadro k ON k.yerlestirme_id = y.id
         WHERE ${kaynakSql(kaynak)}
         GROUP BY y.id ORDER BY y.yil DESC, y.tarih DESC, y.no DESC`
      );
      return {
        title: 'Yerleştirmeler',
        nav: 'yerlestirmeler',
        html: `
<h1>Tüm yerleştirmeler &amp; ilanlar</h1>
<form data-route="yerlestirmeler" style="margin-bottom:10px;">${kaynakSecici(kaynak)}</form>
${aciktanBilgiNotu(kaynak)}
<input type="search" class="tablo-filtre" placeholder="Yerleştirme veya kurum ara (örn. sağlık, 2026, tarım)…" data-hedef="tbody tr">
<div class="tablo-kap"><table class="tablo">
  <thead><tr><th>Yerleştirme / Tür</th><th>Ad</th><th class="sag">Kadro</th><th class="sag">Kontenjan</th><th class="sag">Yerleşen</th><th class="sag">Boş kalan</th><th class="sag">En düşük taban</th><th class="sag">En yüksek tavan</th></tr></thead>
  <tbody>
  ${liste.map(y => {
    const dr = basvuruDurumRozet(y);
    return `
    <tr class="tik" data-href="${hashUrl('yerlestirmeler', { id: y.id })}">
      <td>${yerlestirmeEtiket(y)}</td>
      <td>${esc(y.ad)}${dr ? `<div style="margin-top:4px;">${dr}</div>` : ''}</td>
      <td class="sag">${sayi(y.kadro)}</td>
      <td class="sag">${sayi(y.kontenjan)}</td>
      <td class="sag">${sayi(y.yerlesen)}</td>
      <td class="sag">${sayi(y.bos)}</td>
      <td class="sag">${puan(y.min)}</td>
      <td class="sag">${puan(y.max)}</td>
    </tr>`;
  }).join('')}
  </tbody>
</table></div>`,
      };
    }

    const y = DB.q('SELECT * FROM yerlestirme WHERE id = ?', [id])[0];
    if (!y) {
      return { title: 'Bulunamadı', nav: 'yerlestirmeler', html: '<div class="bos-durum">Yerleştirme bulunamadı.</div>' };
    }

    const duzey = (params.get('duzey') || '').trim();
    const nitelikHam = (params.get('nitelik') || '').trim();
    const nitelik = /^\d{4}$/.test(nitelikHam) ? nitelikHam : '';
    const ara = (params.get('ara') || '').trim();
    const sirala = params.get('sirala') || 'taban_desc';

    const w = ['k.yerlestirme_id = ?'], p = [id];
    if (DUZEYLER[duzey]) { w.push('k.duzey = ?'); p.push(duzey); }
    if (nitelik) {
      w.push('EXISTS (SELECT 1 FROM kadro_nitelik kn WHERE kn.kadro_id = k.id AND kn.kod = ?)');
      p.push(nitelik);
    }
    if (ara) {
      for (const kel of fold(ara).split(' ').filter(Boolean)) {
        w.push('(k.ara LIKE ? OR EXISTS (SELECT 1 FROM kadro_nitelik kn JOIN nitelik_genel ng ON ng.kod = kn.kod WHERE kn.kadro_id = k.id AND ng.ara LIKE ?))');
        p.push(`%${kel}%`, `%${kel}%`);
      }
    }
    const where = w.join(' AND ');
    const order = {
      taban_desc: 'k.taban DESC NULLS LAST, k.kurum',
      taban_asc:  'k.taban ASC NULLS LAST, k.kurum',
      kontenjan:  'COALESCE(k.kontenjan, k.adet) DESC, k.kurum',
      kurum:      'k.kurum, k.unvan',
    }[sirala] || 'k.taban DESC NULLS LAST';

    const satirlar = DB.q(
      `SELECT k.*, ? AS yil, ? AS no FROM kadro k WHERE ${where} ORDER BY ${order}`,
      [y.yil, y.no, ...p]
    );
    const toplam = satirlar.length;
    const filtreKont = satirlar.reduce((s, r) => s + Number(r.kontenjan ?? r.adet ?? 0), 0);

    // İllere göre grupla
    const illerMap = new Map();
    for (const r of satirlar) {
      const ilAd = String(r.il || '').trim() || 'İL BELİRTİLMEMİŞ';
      if (!illerMap.has(ilAd)) {
        illerMap.set(ilAd, { il: ilAd, kadro: 0, kontenjan: 0, yerlesen: 0, minTaban: null, satirlar: [] });
      }
      const G = illerMap.get(ilAd);
      G.kadro++;
      G.kontenjan += Number(r.kontenjan ?? r.adet ?? 0);
      G.yerlesen += Number(r.yerlesen || 0);
      if (r.taban != null) G.minTaban = G.minTaban == null ? Number(r.taban) : Math.min(G.minTaban, Number(r.taban));
      G.satirlar.push(r);
    }
    const illerGrup = [...illerMap.values()];
    if (sirala === 'kontenjan') {
      illerGrup.sort((a, b) => (b.kontenjan - a.kontenjan) || fold(a.il).localeCompare(fold(b.il)));
    } else {
      illerGrup.sort((a, b) => fold(a.il).localeCompare(fold(b.il)));
    }

    const duzeyOzet = DB.q(
      `SELECT duzey, COUNT(*) AS n, SUM(COALESCE(kontenjan, adet, 0)) AS kontenjan, SUM(yerlesen) AS yerlesen, MIN(taban) AS min, AVG(taban) AS ort, MAX(tavan) AS max
       FROM kadro WHERE yerlestirme_id = ? GROUP BY duzey ORDER BY n DESC`, [id]
    );
    const genelKont = duzeyOzet.reduce((s, d) => s + Number(d.kontenjan || 0), 0);
    const genelKadro = duzeyOzet.reduce((s, d) => s + Number(d.n || 0), 0);
    const genelYerl = duzeyOzet.reduce((s, d) => s + Number(d.yerlesen || 0), 0);

    // Bölümlere (öğrenim nitelik kodlarına) göre kontenjan dağılımı
    const bw = ['k.yerlestirme_id = ?', "ng.duzey IN ('lisans', 'onlisans', 'ortaogretim')"];
    const bp = [id];
    if (DUZEYLER[duzey]) { bw.push('k.duzey = ?'); bp.push(duzey); }
    const bolumDagilim = DB.q(
      `SELECT ng.kod, ng.duzey, ng.aciklama, COUNT(DISTINCT k.id) AS kadro, SUM(COALESCE(k.kontenjan, k.adet, 0)) AS kontenjan
       FROM kadro k
       JOIN kadro_nitelik kn ON kn.kadro_id = k.id
       JOIN nitelik_genel ng ON ng.kod = kn.kod
       WHERE ${bw.join(' AND ')}
       GROUP BY ng.kod
       ORDER BY kontenjan DESC, kadro DESC`, bp
    );

    const aofYan = {};
    if (bolumDagilim.length) {
      const bKodlar = bolumDagilim.map(b => b.kod);
      for (let i = 0; i < bKodlar.length; i += 500) {
        const sl = bKodlar.slice(i, i + 500);
        const ph = sl.map(() => '?').join(',');
        for (const ar of DB.q(
          `SELECT nitelik_kod, kurum, GROUP_CONCAT(program_ad, ', ') AS proglar
           FROM aof_nitelik WHERE nitelik_kod IN (${ph})
           GROUP BY nitelik_kod, kurum
           ORDER BY CASE kurum WHEN 'Anadolu' THEN 1 WHEN 'ATA-AÖF' THEN 2 WHEN 'AUZEF' THEN 3 ELSE 4 END`, sl
        )) {
          if (!aofYan[ar.nitelik_kod]) aofYan[ar.nitelik_kod] = [];
          aofYan[ar.nitelik_kod].push(`${ar.kurum}: ${ar.proglar}`);
        }
      }
    }

    const tumKod = [];
    for (const r of satirlar) for (const kk of String(r.nitelikler || '').split(/\s+/)) if (kk) tumKod.push(kk);
    const aciklama = DB.nitelikAciklamalari(tumKod);
    const par = { id, duzey, nitelik, ara, sirala };

    return {
      title: yerlestirmeAdi(y),
      nav: 'yerlestirmeler',
      html: `
<a href="${hashUrl('yerlestirmeler', (y.kaynak || 'osym') === 'aciktan' ? { kaynak: 'aciktan' } : {})}" class="geri">← Tüm yerleştirmeler</a>
<h1>${yerlestirmeEtiket(y)} ${esc(y.ad)}</h1>
<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:-4px 0 12px;">
  ${basvuruDurumRozet(y)}
  ${y.url ? `<a href="${esc(y.url)}" target="_blank" rel="noopener">Kariyer Kapısı orijinal ilan sayfasını aç ↗</a>` : ''}
</div>
${aciktanBilgiNotu(y.kaynak || 'osym')}

<div class="izgara">
  <div class="kart mini" style="border-color:var(--ana);background:var(--ana-2);">
    <span class="etiket" style="background:var(--ana);color:#fff;">Genel Toplam</span>
    <b style="font-size:1.15rem;">${sayi(genelKont)} toplam kontenjan</b>
    <span class="silik">${sayi(genelKadro)} kadro · ${genelYerl > 0 ? sayi(genelYerl) + ' yerleşen' : 'Sonuç bekleniyor'} · ${bolumDagilim.length} bölüm</span>
  </div>
  ${duzeyOzet.map(d => `
    <div class="kart mini">
      <span class="etiket">${esc(DUZEYLER[d.duzey] ? DUZEYLER[d.duzey].ad : 'Belirsiz')}</span>
      <b>${sayi(d.n)} kadro · ${sayi(d.kontenjan)} kontenjan</b>
      <span class="silik">Taban: ${puan(d.min)} · Ort: ${puan(d.ort)} · Tavan: ${puan(d.max)}</span>
    </div>`).join('')}
</div>

<div class="yerl-duzen">
  <div class="yerl-ana">
    <form class="kart filtre satir" data-route="yerlestirmeler">
      <input type="hidden" name="id" value="${id}">
      ${nitelik ? `<input type="hidden" name="nitelik" value="${esc(nitelik)}">` : ''}
      <select name="duzey" data-auto-submit><option value="">Tüm düzeyler</option>
        ${Object.entries(DUZEYLER).map(([k, i]) => `<option value="${k}"${duzey === k ? ' selected' : ''}>${esc(i.ad)}</option>`).join('')}
      </select>
      <input type="search" name="ara" value="${esc(ara)}" placeholder="Kurum, ünvan, il, bölüm adı veya nitelik kodu ara…">
      <select name="sirala" data-auto-submit>
        ${Object.entries({ taban_desc: 'Taban (yüksekten)', taban_asc: 'Taban (düşükten)', kontenjan: 'Kontenjan (en çok il üstte)', kurum: 'Kurum adı' })
          .map(([k, v]) => `<option value="${k}"${sirala === k ? ' selected' : ''}>${v}</option>`).join('')}
      </select>
      <button class="btn">Filtrele</button>
    </form>

    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
      <p class="silik" style="margin:0;">
        <b>${illerGrup.length} il</b> · <b>${sayi(toplam)} kadro</b> · <b>${sayi(filtreKont)} kontenjan</b>
        ${nitelik ? ` · Filtre: <span class="rozet rozet-ok">${esc(nitelik)}</span> <a href="${hashUrl('yerlestirmeler', { ...par, nitelik: '' })}">(Filtreyi kaldır)</a>` : ''}
      </p>
      ${illerGrup.length ? `
      <div style="display:flex;gap:6px;">
        <button type="button" class="mini-btn" onclick="document.querySelectorAll('.il-grup').forEach(d=>d.open=true)">Tümünü aç</button>
        <button type="button" class="mini-btn" onclick="document.querySelectorAll('.il-grup').forEach(d=>d.open=false)">Tümünü kapat</button>
      </div>` : ''}
    </div>

    ${!illerGrup.length ? '<div class="bos-durum">Bu filtreye uyan kadro bulunamadı.</div>' : illerGrup.map(g => `
      <details class="kart il-grup">
        <summary class="il-ozet">
          <span class="il-ad">${esc(g.il)}</span>
          <span class="il-sayilar">
            <span class="etiket">${sayi(g.kadro)} kadro</span>
            <span class="etiket il-kont">${sayi(g.kontenjan)} kontenjan</span>
            ${g.minTaban != null ? `<small class="silik">min ${puan(g.minTaban)}</small>` : ''}
          </span>
        </summary>
        <div class="tablo-kap"><table class="tablo">
          <thead><tr><th>Kurum</th><th>Ünvan</th><th>İlçe</th><th>Düzey</th><th class="sag">Kont.</th><th class="sag">Yerleşen</th><th class="sag">Taban</th><th class="sag">Tavan</th><th>Nitelikler</th></tr></thead>
          <tbody>
          ${g.satirlar.map(r => `
            <tr class="tik" data-href="${hashUrl('kadro', { id: r.id })}">
              <td>${esc(r.kurum)}</td>
              <td><b>${esc(r.unvan)}</b></td>
              <td>${esc(r.ilce || '—')}</td>
              <td>${esc(DUZEYLER[r.duzey] ? DUZEYLER[r.duzey].ad : '—')}</td>
              <td class="sag">${sayi(r.kontenjan ?? r.adet)}</td>
              <td class="sag">${sayi(r.yerlesen)}</td>
              <td class="sag"><b>${puan(r.taban)}</b></td>
              <td class="sag">${puan(r.tavan)}</td>
              <td class="rozetler">${kodRozetleri(r.nitelikler, aciklama, nitelik ? [nitelik] : [])}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </details>`).join('')}
  </div>

  ${bolumDagilim.length ? `
  <aside class="kart yerl-yan">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px;">
      <h2 style="margin:0;font-size:1.05rem;">Bölüm Kontenjanları</h2>
      <span class="etiket">${sayi(genelKont)} kişi</span>
    </div>
    <input type="search" class="tablo-filtre" placeholder="Bölüm veya kod ara…" data-hedef=".yan-bolum-liste tr" style="padding:7px 10px;font-size:.86rem;margin-bottom:8px;">
    <div class="yan-kaydir">
      <table class="tablo yan-bolum-liste">
        <tbody>
        ${bolumDagilim.map(bd => {
          const aktifB = nitelik === bd.kod;
          const linkB = hashUrl('yerlestirmeler', { ...par, nitelik: aktifB ? '' : bd.kod });
          const aofList = aofYan[bd.kod] || [];
          return `
          <tr class="tik${aktifB ? ' secili' : ''}" data-href="${linkB}">
            <td>
              <span class="rozet${aktifB ? ' rozet-ok' : ''}">${esc(bd.kod)}</span>
              <span class="yan-ad">${esc(kisaBolum(bd.aciklama))}</span>
              <div style="display:flex;align-items:center;gap:6px;margin-top:3px;flex-wrap:wrap;">
                <small class="silik">${sayi(bd.kadro)} kadro</small>
                ${aofList.length
                  ? `<span class="aof-var" data-tip="${esc('Açıköğretimde aktif — ' + aofList.join(' | '))}">AÖF (${aofList.length})</span>`
                  : '<span class="aof-yok" data-tip="4 açıköğretim kurumunda aktif program bulunamadı">Örgün</span>'}
              </div>
            </td>
            <td class="sag"><b>${sayi(bd.kontenjan)}</b><br><small class="silik">kişi</small></td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
  </aside>` : ''}
</div>`,
    };
  }

  /* ==================== 8. NİTELİK KODLARI ==================== */
  function renderNitelik(params) {
    const duzey = (params.get('duzey') || '').trim();
    const ara = (params.get('ara') || '').trim();
    const w = ['1=1'], p = [];
    if (DUZEYLER[duzey] || duzey === 'ozel') { w.push('ng.duzey = ?'); p.push(duzey); }
    if (ara) {
      for (const kel of fold(ara).split(' ').filter(Boolean)) { w.push('ng.ara LIKE ?'); p.push(`%${kel}%`); }
    }
    const liste = DB.q(
      `SELECT ng.*, (SELECT COUNT(*) FROM kadro_nitelik kn WHERE kn.kod = ng.kod) AS kadro
       FROM nitelik_genel ng WHERE ${w.join(' AND ')} ORDER BY ng.kod LIMIT 400`, p
    );

    return {
      title: 'Nitelik Kodları',
      nav: 'nitelik',
      html: `
<h1>Nitelik kodları sözlüğü</h1>
<form class="kart filtre satir" data-route="nitelik">
  <select name="duzey" data-auto-submit><option value="">Tümü</option>
    ${Object.entries(DUZEYLER).map(([k, i]) => `<option value="${k}"${duzey === k ? ' selected' : ''}>${esc(i.ad)} öğrenim koşulları</option>`).join('')}
    <option value="ozel"${duzey === 'ozel' ? ' selected' : ''}>Özel koşullar (ehliyet, sertifika…)</option>
  </select>
  <input type="search" name="ara" value="${esc(ara)}" placeholder="Kod veya açıklama ara…" autofocus>
  <button class="btn">Ara</button>
</form>
<p class="silik">${liste.length} kod gösteriliyor${liste.length >= 400 ? ' (ilk 400; aramayı daraltın)' : ''}. Koda tıklayınca o kodu isteyen kadroların yıllara göre analizi açılır.</p>
<div class="tablo-kap"><table class="tablo">
  <thead><tr><th>Kod</th><th>Açıklama</th><th>Tür</th><th class="sag">Kadro sayısı</th></tr></thead>
  <tbody>
  ${liste.map(r => `
    <tr class="tik" data-href="${hashUrl('bolum', { nitelik: r.kod })}">
      <td><span class="rozet">${esc(r.kod)}</span></td>
      <td>${esc(r.aciklama)}</td>
      <td>${esc(DUZEYLER[r.duzey] ? DUZEYLER[r.duzey].ad : 'Özel koşul')}</td>
      <td class="sag">${sayi(r.kadro)}</td>
    </tr>`).join('')}
  </tbody>
</table></div>`,
    };
  }

  /* ==================== 9. KADRO DETAY ==================== */
  function renderKadro(params) {
    const id = parseInt(params.get('id') || '0', 10) || 0;
    const k = DB.q(
      'SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen, y.url FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id WHERE k.id = ?',
      [id]
    )[0];
    if (!k) {
      return { title: 'Bulunamadı', nav: '', html: '<div class="bos-durum">Kadro bulunamadı.</div>' };
    }

    const kodlar = String(k.nitelikler || '').trim().split(/\s+/).filter(Boolean);
    const aciklama = DB.nitelikAciklamalari(kodlar);
    for (const r of DB.q('SELECT kod, aciklama FROM nitelik WHERE yerlestirme_id = ?', [k.yerlestirme_id])) {
      if (kodlar.includes(r.kod) && r.aciklama) aciklama[r.kod] = r.aciklama;
    }

    const gecmis = DB.q(
      `SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
       WHERE k.kurum = ? AND k.unvan = ? AND k.duzey IS ?
       ORDER BY y.yil DESC, y.no DESC, (k.il = ?) DESC, k.taban DESC`,
      [k.kurum, k.unvan, k.duzey, k.il]
    );
    const tumGecmisKod = [];
    for (const g of gecmis) for (const kk of String(g.nitelikler || '').split(/\s+/)) if (kk) tumGecmisKod.push(kk);
    const genelAcik = DB.nitelikAciklamalari(tumGecmisKod);
    for (const [kk, vv] of Object.entries(genelAcik)) if (!aciklama[kk]) aciklama[kk] = vv;

    const grafik = {
      ayni: { ad: `Bu il (${k.il || '—'}) en düşük taban`, veri: {} },
      tum:  { ad: 'Tüm iller en düşük taban', veri: {} },
    };
    for (const g of gecmis) {
      if (g.taban == null) continue;
      const y = Number(g.yil);
      grafik.tum.veri[y] = Math.min(grafik.tum.veri[y] ?? 999, Number(g.taban));
      if (g.il === k.il) grafik.ayni.veri[y] = Math.min(grafik.ayni.veri[y] ?? 999, Number(g.taban));
    }
    const grafikFilt = Object.values(grafik).filter(s => Object.keys(s.veri).length > 0);

    const benzer = DB.q(
      `SELECT y.yil, COUNT(*) AS n, SUM(k.kontenjan) AS kontenjan, MIN(k.taban) AS min, AVG(k.taban) AS ort
       FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
       WHERE k.unvan = ? AND k.duzey IS ?
       GROUP BY y.yil ORDER BY y.yil DESC`,
      [k.unvan, k.duzey]
    );
    const D = DUZEYLER[k.duzey];
    const meta = [
      k.il, k.ilce, k.teskilat, k.istihdam,
      k.sinif ? 'Sınıf: ' + k.sinif : '',
      k.derece ? 'Derece: ' + k.derece : '',
      D ? `${D.ad} (${D.puan})` : '',
    ].filter(Boolean).join(' · ');

    return {
      title: `${k.unvan} · ${k.kurum}`,
      nav: '',
      html: `
<a href="javascript:history.back()" class="geri">← Geri</a>
<section class="kart baslik-kart">
  <div>
    ${yerlestirmeEtiket(k)}${basvuruDurumRozet(k)} <span class="silik">${esc(k.yad)}</span>
    <h1>${esc(k.unvan)}</h1>
    <p class="buyuk-metin">${esc(k.kurum)}</p>
    <p class="silik">${esc(meta)}</p>
    ${k.bitis_tarih ? `<p class="silik">Başvuru tarihleri: <b>${esc(tarihTrKisa(k.tarih))} – ${esc(tarihTrKisa(k.bitis_tarih))}</b></p>` : ''}
    <p class="silik">Kadro kodu: <b>${esc(k.kod)}</b>${k.url ? ` · <a href="${esc(k.url)}" target="_blank" rel="noopener">Kariyer Kapısı ilanına git ↗</a>` : ''}</p>
  </div>
  <div class="istat-satir kucuk dikey">
    <div class="istat"><b>${sayi(k.kontenjan ?? k.adet)}</b><span>kontenjan</span></div>
    <div class="istat"><b>${sayi(k.yerlesen)}</b><span>yerleşen</span></div>
    <div class="istat"><b>${puan(k.taban)}</b><span>taban (en küçük)</span></div>
    <div class="istat"><b>${puan(k.tavan)}</b><span>tavan (en büyük)</span></div>
  </div>
</section>

<section class="kart">
  <h2>Aranan nitelikler</h2>
  ${!kodlar.length ? '<p class="silik">Bu kadro için nitelik kodu bulunamadı.</p>' : `
  <ul class="nitelik-detay">
    ${kodlar.map(kod => `<li><a class="rozet" href="${hashUrl('bolum', { nitelik: kod })}">${esc(kod)}</a> ${esc(aciklama[kod] || 'Açıklama bulunamadı (kılavuzdaki özel koşullara bakın).')}</li>`).join('')}
  </ul>`}
</section>

${gecmis.length > 1 ? `
<section class="kart">
  <h2>Bu kurumun aynı ünvan için geçmişi</h2>
  ${svgGrafik(grafikFilt)}
  <div class="tablo-kap"><table class="tablo">
    <thead><tr><th>Yerleştirme</th><th>İl / İlçe</th><th class="sag">Kontenjan</th><th class="sag">Yerleşen</th><th class="sag">Taban</th><th class="sag">Tavan</th><th>Nitelikler</th></tr></thead>
    <tbody>
    ${gecmis.map(g => `
      <tr class="tik ${g.id == k.id ? 'secili' : ''}" data-href="${hashUrl('kadro', { id: g.id })}">
        <td>${yerlestirmeEtiket(g)}${g.bitis_tarih ? `<div style="margin-top:4px;">${basvuruDurumRozet(g)}</div>` : ''}</td>
        <td>${esc(g.il)}${g.ilce ? ' / ' + esc(g.ilce) : ''}</td>
        <td class="sag">${sayi(g.kontenjan)}</td>
        <td class="sag">${sayi(g.yerlesen)}</td>
        <td class="sag"><b>${puan(g.taban)}</b></td>
        <td class="sag">${puan(g.tavan)}</td>
        <td class="rozetler">${kodRozetleri(g.nitelikler, aciklama)}</td>
      </tr>`).join('')}
    </tbody>
  </table></div>
</section>` : ''}

<section class="kart">
  <h2>"${esc(k.unvan)}" ünvanı tüm kurumlarda</h2>
  <div class="tablo-kap"><table class="tablo">
    <thead><tr><th>Yıl</th><th class="sag">Kadro</th><th class="sag">Kontenjan</th><th class="sag">En düşük taban</th><th class="sag">Ortalama taban</th></tr></thead>
    <tbody>
    ${benzer.map(b => `<tr><td><b>${b.yil}</b></td><td class="sag">${sayi(b.n)}</td><td class="sag">${sayi(b.kontenjan)}</td><td class="sag">${puan(b.min)}</td><td class="sag">${puan(b.ort)}</td></tr>`).join('')}
    </tbody>
  </table></div>
</section>`,
    };
  }

  return {
    '':              renderHome,
    'puan':          renderPuan,
    'bolum':         renderBolum,
    'en-cok':        renderEnCok,
    'karsilastir':   renderKarsilastir,
    'kesisim':       renderKesisim,
    'yerlestirmeler': renderYerlestirmeler,
    'nitelik':       renderNitelik,
    'kadro':         renderKadro,
  };
})();
