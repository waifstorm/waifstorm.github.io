/* AtamaLab — Hesap, 5 Adımlı Profil Sihirbazı ve Bana Uygun İlanlar (GitHub Pages / Statik) */
const Hesap = (() => {
  const SUPABASE_URL = 'https://vxscmtijzmipoafevdsm.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_c_GBYNO7ZdCYBwwPgOwFhg_52Oe2AvD';
  const ADMIN_EMAIL  = 'burakcyln20@gmail.com';
  const SESSION_KEY = 'atamalab_sb_session_v1';

  const EHLIYETLER = {
    '6506': { ad: 'B Sınıfı',          ikon: '🚗', aciklama: 'Otomobil / Kamyonet (6506)' },
    '6507': { ad: 'BE Sınıfı',         ikon: '🚙', aciklama: 'Römorklu B (6507)' },
    '6508': { ad: 'C1 Sınıfı',         ikon: '🚐', aciklama: 'Orta Kamyon (6508)' },
    '6510': { ad: 'C Sınıfı',          ikon: '🚛', aciklama: 'Kamyon / Çekici (6510)' },
    '6511': { ad: 'CE Sınıfı',         ikon: '🚚', aciklama: 'Tır / Römorklu C (6511)' },
    '6512': { ad: 'D1 Sınıfı',         ikon: '🚐', aciklama: 'Minibüs (6512)' },
    '6514': { ad: 'D Sınıfı',          ikon: '🚌', aciklama: 'Otobüs (6514)' },
    '6517': { ad: 'DE Sınıfı',         ikon: '🚌', aciklama: 'Römorklu Otobüs (6517)' },
    '6503': { ad: 'A2 Sınıfı',         ikon: '🏍️', aciklama: 'Motosiklet (6503)' },
    '6504': { ad: 'A Sınıfı',          ikon: '🏍️', aciklama: 'Ağır Motosiklet (6504)' },
    '6516': { ad: 'G Sınıfı',          ikon: '🚜', aciklama: 'İş Makinesi (6516)' },
    '6515': { ad: 'F Sınıfı',          ikon: '🚜', aciklama: 'Traktör (6515)' },
    '6519': { ad: '5+ Yıllık Ehliyet', ikon: '📅', aciklama: 'En az 5 yıldır ehliyet sahibi (6519)' },
  };

  const SRC_BELGELER = {
    SRC1:  { ad: 'SRC-1',       aciklama: 'Uluslararası Yolcu Taşımacılığı' },
    SRC2:  { ad: 'SRC-2',       aciklama: 'Yurtiçi Yolcu Taşımacılığı' },
    SRC3:  { ad: 'SRC-3',       aciklama: 'Uluslararası Eşya/Kargo' },
    SRC4:  { ad: 'SRC-4',       aciklama: 'Yurtiçi Eşya/Kargo' },
    SRC5:  { ad: 'SRC-5 (ADR)', aciklama: 'Tehlikeli Madde Taşımacılığı' },
    PSIKO: { ad: 'Psikoteknik', aciklama: 'Psikoteknik Değerlendirme Belgesi' },
  };

  const GUVENLIK_SECENEKLER = {
    yok:      { ad: 'Yok',                ikon: '➖', aciklama: 'Özel güvenlik kartım yok', kodlar: [] },
    silahsiz: { ad: 'Silahsız ÖGG Kartı', ikon: '🛡️', aciklama: '5188 sayılı kanun · Silahsız kimlik kartı (6551 · 7303)', kodlar: ['6551', '7303'] },
    silahli:  { ad: 'Silahlı ÖGG Kartı',  ikon: '🔫', aciklama: 'Silahlı + Silahsız tüm güvenlik ilanları (6551 · 7303 · 7304)', kodlar: ['6551', '7303', '7304'] },
  };

  const SERTIFIKALAR = {
    '6225': { ad: 'Bilgisayar İşletmenliği',     ikon: '💻', aciklama: 'MEB onaylı Bilgisayar İşletmenliği (6225)' },
    '6297': { ad: 'Kalorifer Ateşçiliği',        ikon: '🔥', aciklama: 'MEB onaylı Kalorifer Ateşçiliği (6297)' },
    '6251': { ad: 'Doğalgaz Kalorifer Ateşçisi', ikon: '🔥', aciklama: 'MEB onaylı Doğalgaz Kalorifer (6251)' },
    '6205': { ad: 'Aşçılık Sertifikası',         ikon: '🍳', aciklama: 'MEB onaylı Aşçılık Sertifikası (6205)' },
    '6262': { ad: 'Temizlik / Hijyen',           ikon: '🧹', aciklama: 'Temizlik / Destek Personeli (6262)' },
    '6233': { ad: 'Bilgisayarlı Muhasebe',       ikon: '📊', aciklama: 'MEB Bilgisayarlı Muhasebe (6233)' },
    '6257': { ad: 'Elektrikçilik Sertifikası',   ikon: '⚡', aciklama: 'MEB Elektrikçilik / Tesisat (6257)' },
    '6253': { ad: 'Doğalgaz Tesisatçılığı',      ikon: '🔧', aciklama: 'MEB Doğalgaz Tesisatçılığı (6253)' },
    '7163': { ad: 'C Sınıfı İş Güvenliği (İSG)', ikon: '🦺', aciklama: 'C Sınıfı İş Güvenliği Uzmanı (7163)' },
    '7165': { ad: 'B Sınıfı İş Güvenliği (İSG)', ikon: '🦺', aciklama: 'B Sınıfı İş Güvenliği Uzmanı (7165)' },
    '7205': { ad: 'Avukatlık Ruhsatı',           ikon: '⚖️', aciklama: 'Avukatlık Ruhsatı sahibi (7205)' },
    '7115': { ad: 'YDS İngilizce E (50+)',       ikon: '🌍', aciklama: 'YDS en az E düzeyi (7115)' },
    '7113': { ad: 'YDS İngilizce D (60+)',       ikon: '🌍', aciklama: 'YDS en az D düzeyi (7113)' },
    '7111': { ad: 'YDS İngilizce C (70+)',       ikon: '🌍', aciklama: 'YDS en az C düzeyi (7111)' },
    '7109': { ad: 'YDS İngilizce B (80+)',       ikon: '🌍', aciklama: 'YDS en az B düzeyi (7109)' },
    '7107': { ad: 'YDS İngilizce A (90+)',       ikon: '🌍', aciklama: 'YDS A düzeyi (7107)' },
  };

  async function sbIstek(method, path, body = null, bearer = null, extraHeaders = {}) {
    const headers = {
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + (bearer || SUPABASE_KEY),
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...extraHeaders,
    };
    const res = await fetch(SUPABASE_URL + path, {
      method,
      headers,
      body: body != null ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    return { ok: res.ok, status: res.status, data };
  }

  function sessionOku() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function sessionYaz(s) {
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }
  function profilNorm(r) {
    if (!r) return null;
    return {
      ...r,
      bolumler: Array.isArray(r.bolumler) ? r.bolumler.map(String) : [],
      bolum_tecrube: (r.bolum_tecrube && typeof r.bolum_tecrube === 'object') ? r.bolum_tecrube : {},
      ehliyetler: Array.isArray(r.ehliyetler) ? r.ehliyetler.map(String) : [],
      srcler: Array.isArray(r.srcler) ? r.srcler.map(String) : [],
      sertifikalar: Array.isArray(r.sertifikalar) ? r.sertifikalar.map(String) : [],
      ozel_kodlar: Array.isArray(r.ozel_kodlar) ? r.ozel_kodlar.map(String) : [],
      kpss_puan: r.kpss_puan != null && r.kpss_puan !== '' ? Number(r.kpss_puan) : null,
      tecrube_yil: Number(r.tecrube_yil || 0),
      cinsiyet: r.cinsiyet === 'kadin' ? 'kadin' : 'erkek',
      duzey: DUZEYLER[r.duzey] ? r.duzey : 'onlisans',
      guvenlik: GUVENLIK_SECENEKLER[r.guvenlik] ? r.guvenlik : 'yok',
      mail_bildirim: r.mail_bildirim !== false,
    };
  }
  function aktifKullanici() {
    const s = sessionOku();
    return (s && s.access_token && s.profil) ? profilNorm(s.profil) : null;
  }
  function cikisYap() {
    const s = sessionOku();
    if (s && s.access_token) {
      sbIstek('POST', '/auth/v1/logout', null, s.access_token).catch(() => {});
    }
    sessionYaz(null);
    navGuncelle();
  }
  async function sbProfilGetir(uid, token) {
    const r = await sbIstek('GET', `/rest/v1/profiller?id=eq.${encodeURIComponent(uid)}&select=*`, null, token);
    if (r.ok && Array.isArray(r.data) && r.data[0]) return profilNorm(r.data[0]);
    return null;
  }
  async function sbProfilKaydet(profil, token) {
    return sbIstek('POST', '/rest/v1/profiller?on_conflict=id', profil, token, {
      Prefer: 'resolution=merge-duplicates,return=representation',
    });
  }
  async function oturumTazele() {
    const s = sessionOku();
    if (!s || !s.refresh_token) return;
    let token = s.access_token;
    let p = await sbProfilGetir(s.user_id, token);
    if (!p) {
      const ref = await sbIstek('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token });
      if (ref.ok && ref.data?.access_token) {
        token = ref.data.access_token;
        s.access_token = token;
        s.refresh_token = ref.data.refresh_token || s.refresh_token;
        p = await sbProfilGetir(s.user_id, token);
      }
    }
    if (p) {
      s.profil = p;
      sessionYaz(s);
      navGuncelle();
    }
  }

  function adminMi() {
    const u = aktifKullanici();
    return Boolean(u && String(u.email || '').trim().toLowerCase() === ADMIN_EMAIL);
  }

  function navGuncelle() {
    const btn = document.getElementById('hesapNavBtn');
    const admBtn = document.getElementById('adminNavBtn');
    const u = aktifKullanici();
    if (admBtn) {
      admBtn.style.display = adminMi() ? '' : 'none';
    }
    if (!btn) return;
    if (u) {
      btn.textContent = (u.cinsiyet === 'kadin' ? '👩 ' : '👨 ') + u.ad;
      btn.title = 'Profilimi Düzenle';
    } else {
      btn.textContent = '👤 Giriş';
      btn.title = 'Giriş Yap / Hesap Oluştur';
    }
  }

  function yasHesapla(dogum) {
    if (!dogum || !/^\d{4}-\d{2}-\d{2}$/.test(dogum)) return null;
    const d = new Date(dogum + 'T00:00:00');
    const bugun = new Date();
    let y = bugun.getFullYear() - d.getFullYear();
    const m = bugun.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && bugun.getDate() < d.getDate())) y--;
    return y >= 0 && y < 120 ? y : null;
  }

  function tumKodlar(u) {
    const D = DUZEYLER[u.duzey] || DUZEYLER.onlisans;
    const egitim = [...new Set([...(u.bolumler || []), D.herhangi])];
    const ozel = new Set([u.cinsiyet === 'kadin' ? '1103' : '1101']);

    const eh = u.ehliyetler || [];
    eh.forEach(k => ozel.add(k));
    if (eh.some(k => ['6507', '6508', '6510', '6511', '6512', '6514', '6517'].includes(k))) ozel.add('6506');
    if (eh.some(k => ['6510', '6511'].includes(k))) ozel.add('6508');
    if (eh.some(k => ['6514', '6517'].includes(k))) ozel.add('6512');
    if (eh.includes('6504')) ozel.add('6503');

    (GUVENLIK_SECENEKLER[u.guvenlik || 'yok']?.kodlar || []).forEach(k => ozel.add(k));

    const sert = u.sertifikalar || [];
    sert.forEach(k => ozel.add(k));
    const yds = ['7107', '7109', '7111', '7113', '7115'];
    for (let i = 0; i < yds.length; i++) {
      if (sert.includes(yds[i])) {
        for (let j = i; j < yds.length; j++) ozel.add(yds[j]);
        break;
      }
    }
    if (sert.includes('7165')) ozel.add('7163');
    (u.ozel_kodlar || []).forEach(k => ozel.add(k));

    const ozelArr = [...ozel];
    return { egitim, ozel: ozelArr, hepsi: [...new Set([...egitim, ...ozelArr])] };
  }

  function kadroUygunMu(u, kadro, kodSet) {
    const nits = String(kadro.nitelikler || '').trim().split(/\s+/).filter(Boolean);
    const egitimSet = new Set(kodSet.egitim);
    const ozelSet = new Set(kodSet.ozel);

    // 0. Yaş / doğum tarihi / minimum KPSS puanı kontrolü
    const dogum = String(u.dogum_tarihi || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(dogum)) {
      if (kadro.dogum_min && dogum < String(kadro.dogum_min)) return { uygun: false, eslesen: [] };
      if (kadro.dogum_max && dogum > String(kadro.dogum_max)) return { uygun: false, eslesen: [] };
      if (kadro.yas_max) {
        const yas = yasHesapla(dogum);
        if (yas != null && yas >= Number(kadro.yas_max)) return { uygun: false, eslesen: [] };
      }
    }
    if (kadro.min_puan != null && u.kpss_puan != null && Number(u.kpss_puan) < Number(kadro.min_puan)) {
      return { uygun: false, eslesen: [] };
    }
    if (kadro.tecrube_yil) {
      const gereken = Number(kadro.tecrube_yil);
      const bt = u.bolum_tecrube || {};
      const eslesenBol = (u.bolumler || []).filter(bk => nits.includes(bk));
      let sahip = 0;
      if (eslesenBol.length) {
        for (const bk of eslesenBol) sahip = Math.max(sahip, Number(bt[bk] || 0));
      } else {
        sahip = Number(u.tecrube_yil || 0);
      }
      if (sahip < gereken) return { uygun: false, eslesen: [] };
    }

    if (u.cinsiyet === 'erkek' && nits.includes('1103')) return { uygun: false, eslesen: [] };
    if (u.cinsiyet === 'kadin' && nits.includes('1101')) return { uygun: false, eslesen: [] };

    const ehliyetler = nits.filter(c => Number(c) >= 6501 && Number(c) <= 6517);
    if (ehliyetler.length && !ehliyetler.some(c => ozelSet.has(c))) return { uygun: false, eslesen: [] };
    if (nits.includes('6519') && !ozelSet.has('6519')) return { uygun: false, eslesen: [] };

    const unvanF = fold(kadro.unvan || '');
    if (nits.includes('7304') && !ozelSet.has('7304')) return { uygun: false, eslesen: [] };
    if ((nits.includes('6551') || nits.includes('7303') || unvanF.includes('guvenlik gorevlisi')) && !ozelSet.has('6551')) {
      return { uygun: false, eslesen: [] };
    }

    const kontrol = ['6225', '6297', '6251', '6205', '6233', '6257', '6253', '7163', '7165', '7205', '7107', '7109', '7111', '7113', '7115'];
    for (const ck of kontrol) {
      if (nits.includes(ck) && !ozelSet.has(ck)) return { uygun: false, eslesen: [] };
    }

    const eslesen = [...new Set(nits.filter(nk => egitimSet.has(nk) || ozelSet.has(nk)))];
    return { uygun: true, eslesen };
  }

  function bolumSadeAra(duzey, qStr) {
    const f = fold(qStr);
    if (!f) return [];
    const kelimeler = f.split(' ').filter(Boolean);
    const w = ["kod NOT IN ('2001','3001','4001')"];
    const p = [];
    for (const k of kelimeler) { w.push('ara LIKE ?'); p.push(`%${k}%`); }
    if (DUZEYLER[duzey]) { w.push('duzey = ?'); p.push(duzey); }
    p.push(qStr.trim(), f + '%');
    return DB.q(
      `SELECT kod, duzey, aciklama FROM nitelik_genel WHERE ${w.join(' AND ')}
       ORDER BY (kod = ?) DESC, (ara LIKE ?) DESC, LENGTH(aciklama) LIMIT 20`, p
    ).map(r => ({ kod: r.kod, ad: kisaBolum(r.aciklama) }));
  }

  function ozelAra(qStr) {
    const f = fold(qStr);
    if (!f) return [];
    const kelimeler = f.split(' ').filter(Boolean);
    const w = ["duzey = 'ozel'"];
    const p = [];
    for (const k of kelimeler) { w.push('ara LIKE ?'); p.push(`%${k}%`); }
    p.push(qStr.trim(), f + '%');
    return DB.q(
      `SELECT kod, aciklama FROM nitelik_genel WHERE ${w.join(' AND ')}
       ORDER BY (kod = ?) DESC, (ara LIKE ?) DESC, kod LIMIT 20`, p
    ).map(r => ({ kod: r.kod, ad: r.aciklama }));
  }

  /* ==================== HESAP / SİHİRBAZ SAYFASI ==================== */
  function renderHesap(params) {
    const modParam = (params.get('mod') || '').trim();
    if (modParam === 'cikis') {
      cikisYap();
      setTimeout(() => { location.hash = '#/'; }, 0);
      return { title: 'Çıkış', nav: '', html: '' };
    }

    const u = aktifKullanici();
    const mod = modParam || (u ? 'duzenle' : 'giris');
    const v = u || {
      ad: '', soyad: '', email: '', cinsiyet: 'erkek', dogum_tarihi: '',
      duzey: 'onlisans', kpss_puan: null, bolumler: [], ehliyetler: [],
      srcler: [], guvenlik: 'yok', sertifikalar: [], ozel_kodlar: [], tecrube_yil: 0, bolum_tecrube: {}, mail_bildirim: true,
    };
    const aciklama = DB.nitelikAciklamalari([...(v.bolumler || []), ...(v.ozel_kodlar || [])]);
    const D = DUZEYLER[v.duzey] || DUZEYLER.onlisans;
    const dIkon = { lisans: '🎓', onlisans: '📘', ortaogretim: '🏫' };

    const html = `
<div class="hesap-kap">
  ${!u ? `
    <div class="hesap-ust-sekmeler">
      <a href="${hashUrl('hesap', { mod: 'giris' })}" class="${mod === 'giris' ? 'aktif' : ''}">🔑 Giriş Yap</a>
      <a href="${hashUrl('hesap', { mod: 'kayit' })}" class="${mod === 'kayit' ? 'aktif' : ''}">✨ Yeni Hesap Oluştur</a>
    </div>` : `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <h1 style="margin:0;">Profilimi Düzenle</h1>
      <div style="display:flex;gap:8px;">
        <a href="${hashUrl('bana-uygun')}" class="mini-btn">← Bana Uygun İlanlar</a>
        <a href="${hashUrl('hesap', { mod: 'cikis' })}" class="mini-btn bot-sil-btn">Çıkış Yap</a>
      </div>
    </div>`}

  <div id="hesapHata" class="uyari" style="display:none;"></div>

  ${(!u && mod === 'giris') ? `
    <form class="kart giris-form" id="spaGirisForm">
      <div class="wiz-baslik">
        <span class="wiz-emoji">👋</span>
        <h2>Tekrar Hoş Geldin!</h2>
        <p class="silik">Hesabına giriş yap; puanına, bölümüne ve belgelerine uyan güncel ilanları hemen gör.</p>
      </div>
      <label class="alan">E-posta adresin
        <input type="email" name="email" required placeholder="ornek@mail.com" autofocus>
      </label>
      <label class="alan">Şifren
        <input type="password" name="sifre" required placeholder="••••••••">
      </label>
      <button class="btn" style="width:100%;justify-content:center;padding:12px;">Giriş Yap →</button>
      <p class="silik" style="text-align:center;margin:10px 0 0;font-size:.88rem;">
        Henüz hesabın yok mu? <a href="${hashUrl('hesap', { mod: 'kayit' })}"><b>Hemen 1 dakikada oluştur →</b></a>
      </p>
    </form>` : `
    <form class="kart wiz-kart" id="spaProfilForm" data-duzenle="${u ? '1' : '0'}">
      <div class="wiz-adimlar" id="wizAdimlar">
        <button type="button" class="wiz-adim aktif" data-adim="1"><i>1</i><span>Hesap</span></button>
        <button type="button" class="wiz-adim" data-adim="2"><i>2</i><span>KPSS &amp; Kişisel</span></button>
        <button type="button" class="wiz-adim" data-adim="3"><i>3</i><span>Bölümler</span></button>
        <button type="button" class="wiz-adim" data-adim="4"><i>4</i><span>Ehliyet &amp; Güvenlik</span></button>
        <button type="button" class="wiz-adim" data-adim="5"><i>5</i><span>Sertifikalar</span></button>
      </div>
      <div class="wiz-ilerleme"><i id="wizBar" style="width:20%"></i></div>

      <div class="wiz-panel aktif" data-panel="1">
        <div class="wiz-baslik">
          <span class="wiz-emoji">🚀</span>
          <h2>${u ? 'Temel Bilgilerin' : 'Hadi Başlayalım!'}</h2>
          <p class="silik">${u ? 'İsim veya şifre bilgilerini buradan güncelleyebilirsin.' : 'Önce hesabını oluşturalım, sonra sana özel ilan radarını 4 hızlı adımda kuralım.'}</p>
        </div>
        <div class="iki-kolon">
          <label class="alan">Adın
            <input type="text" name="ad" value="${esc(v.ad)}" required placeholder="örn. Ahmet">
          </label>
          <label class="alan">Soyadın
            <input type="text" name="soyad" value="${esc(v.soyad)}" required placeholder="örn. Yılmaz">
          </label>
        </div>
        <div class="iki-kolon" style="margin-top:12px;">
          <label class="alan">E-posta
            <input type="email" name="email" value="${esc(v.email)}" ${u ? 'readonly' : 'required'} placeholder="ornek@mail.com">
          </label>
          <label class="alan">${u ? 'Yeni Şifre (değiştirmek istersen)' : 'Şifre (en az 6 karakter)'}
            <input type="password" name="sifre" ${u ? '' : 'required minlength="6"'} placeholder="••••••••">
          </label>
        </div>
      </div>

      <div class="wiz-panel" data-panel="2">
        <div class="wiz-baslik">
          <span class="wiz-emoji">🎯</span>
          <h2>Seni Biraz Tanıyalım</h2>
          <p class="silik">Cinsiyet, yaş ve KPSS düzeyin ilanlardaki özel şartları (1101/1103, 2001/3001/4001) otomatik eşleştirmek için kullanılır.</p>
        </div>
        <div class="alan" style="margin-bottom:14px;">
          <span>Cinsiyetin</span>
          <div class="secim-izgara iki">
            <label class="secim-kart">
              <input type="radio" name="cinsiyet" value="erkek"${v.cinsiyet === 'erkek' ? ' checked' : ''}>
              <span class="sk-ic"><em>👨</em><b>Erkek</b><small>1101 şartlı ilanlar dahil</small></span>
            </label>
            <label class="secim-kart">
              <input type="radio" name="cinsiyet" value="kadin"${v.cinsiyet === 'kadin' ? ' checked' : ''}>
              <span class="sk-ic"><em>👩</em><b>Kadın</b><small>1103 şartlı ilanlar dahil</small></span>
            </label>
          </div>
        </div>
        <div class="alan" style="margin-bottom:14px;">
          <span>KPSS Öğrenim Düzeyin</span>
          <div class="secim-izgara uc">
            ${Object.entries(DUZEYLER).map(([dk, di]) => `
              <label class="secim-kart">
                <input type="radio" name="duzey" value="${dk}"${v.duzey === dk ? ' checked' : ''}>
                <span class="sk-ic"><em>${dIkon[dk]}</em><b>${esc(di.ad)}</b><small>${di.puan} · ${di.herhangi} otomatik</small></span>
              </label>`).join('')}
          </div>
        </div>
        <div class="iki-kolon">
          <label class="alan">Doğum Tarihin
            <input type="date" name="dogum_tarihi" value="${esc(v.dogum_tarihi || '')}">
          </label>
          <label class="alan">KPSS Puanın <small class="silik">(isteğe bağlı)</small>
            <input type="text" name="kpss_puan" inputmode="decimal" value="${v.kpss_puan != null ? fmtNum(v.kpss_puan, 2) : ''}" placeholder="örn. 82,45">
          </label>
        </div>
      </div>

      <div class="wiz-panel" data-panel="3">
        <div class="wiz-baslik">
          <span class="wiz-emoji">🎓</span>
          <h2>Mezun Olduğun Bölümler</h2>
          <p class="silik">Sadece seçtiğin <b id="seciliDuzeyAd">${esc(D.ad)}</b> düzeyindeki bölümler listelenir. İstediğin kadar bölüm ekleyebilirsin!</p>
        </div>
        <div class="bilgi-notu" style="margin-bottom:14px;">
          <span class="bilgi-ikon">✓</span>
          <div id="otoKodNotu"><b>${D.herhangi}</b> ("Herhangi bir ${esc(D.ad.toLowerCase())} programından mezun olmak") kodu profiline <b>otomatik</b> eklenir; aşağıdan sadece kendi mezun olduğun bölümleri eklemen yeterli.</div>
        </div>
        <div class="alan">
          <span>Bölüm adı veya nitelik kodu yazıp tıkla</span>
          <div class="cip-kutu" id="bolumCipKutu">
            ${(v.bolumler || []).map(bk => `<span class="cip" data-kod="${esc(bk)}">${esc(bk)} <small>${esc(strimwidth(kisaBolum(aciklama[bk] || ''), 55))}</small><button type="button">×</button></span>`).join('')}
            <div class="wiz-otomatik cip-giris">
              <input type="search" id="bolumAraInput" placeholder="örn. tıbbi dokümantasyon, işletme, muhasebe, 3047…" autocomplete="off">
              <ul class="oneriler" id="bolumOneriler"></ul>
            </div>
          </div>
          <input type="hidden" name="bolumler" id="bolumlerInput" value="${esc((v.bolumler || []).join(' '))}">
        </div>
        <div class="alan" id="bolumTecrubeAlani" style="margin-top:16px;${(v.bolumler || []).length ? '' : 'display:none;'}">
          <span>Bölüm Bazlı SGK Mesleki Tecrübe Süren</span>
          <div class="bolum-tecrube-liste" id="bolumTecrubeListe">
            ${(v.bolumler || []).map(bk => {
              const btVal = Number((v.bolum_tecrube || {})[bk] || 0);
              return `<div class="bt-satir" data-kod="${esc(bk)}">
                <span class="rozet rozet-ok">${esc(bk)}</span>
                <span class="bt-ad">${esc(strimwidth(kisaBolum(aciklama[bk] || '') || ('Bölüm ' + bk), 65))}</span>
                <select name="bolum_tecrube_${esc(bk)}" data-bt-kod="${esc(bk)}" aria-label="Bölüm tecrübe yılı">
                  ${[[0, 'Tecrübe yok (0 yıl)'], [1, '1 yıl SGK'], [2, '2 yıl SGK'], [3, '3 yıl SGK'], [4, '4 yıl SGK'], [5, '5+ yıl SGK']].map(([ty, tAd]) =>
                    `<option value="${ty}"${btVal === ty ? ' selected' : ''}>${esc(tAd)}</option>`
                  ).join('')}
                </select>
              </div>`;
            }).join('')}
          </div>
          <small class="silik">Her bölüm için mezuniyet sonrası barkodlu SGK Hizmet Dökümü ile belgeleyebileceğin tecrübe yılını ayrı ayrı seçebilirsin.</small>
        </div>
        <div class="alan" style="margin-top:16px;">
          <span>Genel (2001 / 3001 / 4001) ilanlar için genel iş tecrüben</span>
          <div class="rozet-secim-izgara">
            ${[[0, 'Tecrübem yok (0 yıl)'], [1, '1 yıl'], [2, '2 yıl'], [3, '3 yıl'], [4, '4 yıl'], [5, '5+ yıl']].map(([ty, tAd]) => `
              <label class="rozet-secim">
                <input type="radio" name="tecrube_yil" value="${ty}"${Number(v.tecrube_yil || 0) === ty ? ' checked' : ''}>
                <span>💼 <b>${esc(tAd)}</b></span>
              </label>`).join('')}
          </div>
        </div>
      </div>

      <div class="wiz-panel" data-panel="4">
        <div class="wiz-baslik">
          <span class="wiz-emoji">🚗</span>
          <h2>Ehliyet, SRC &amp; Özel Güvenlik</h2>
          <p class="silik">Sahip olduklarını seç; şoför, destek personeli ve koruma-güvenlik kadrolarını senin için otomatik eşleştirelim.</p>
        </div>
        <div class="alan" style="margin-bottom:16px;">
          <span>Sürücü Belgelerin (Ehliyet)</span>
          <div class="rozet-secim-izgara">
            ${Object.entries(EHLIYETLER).map(([ek, ei]) => `
              <label class="rozet-secim" title="${esc(ei.aciklama)}">
                <input type="checkbox" name="ehliyetler" value="${ek}"${(v.ehliyetler || []).includes(ek) ? ' checked' : ''}>
                <span>${ei.ikon} <b>${esc(ei.ad)}</b> <small>${ek}</small></span>
              </label>`).join('')}
          </div>
        </div>
        <div class="alan" style="margin-bottom:16px;">
          <span>SRC &amp; Psikoteknik Belgelerin</span>
          <div class="rozet-secim-izgara">
            ${Object.entries(SRC_BELGELER).map(([sk, si]) => `
              <label class="rozet-secim" title="${esc(si.aciklama)}">
                <input type="checkbox" name="srcler" value="${sk}"${(v.srcler || []).includes(sk) ? ' checked' : ''}>
                <span>🪪 <b>${esc(si.ad)}</b></span>
              </label>`).join('')}
          </div>
        </div>
        <div class="alan">
          <span>Özel Güvenlik Görevlisi (ÖGG) Kimlik Kartın</span>
          <div class="secim-izgara uc">
            ${Object.entries(GUVENLIK_SECENEKLER).map(([gk, gi]) => `
              <label class="secim-kart">
                <input type="radio" name="guvenlik" value="${gk}"${(v.guvenlik || 'yok') === gk ? ' checked' : ''}>
                <span class="sk-ic"><em>${gi.ikon}</em><b>${esc(gi.ad)}</b><small>${esc(gi.aciklama)}</small></span>
              </label>`).join('')}
          </div>
        </div>
      </div>

      <div class="wiz-panel" data-panel="5">
        <div class="wiz-baslik">
          <span class="wiz-emoji">🏆</span>
          <h2>Sertifikaların &amp; Yabancı Dil</h2>
          <p class="silik">Sahip olduğun MEB sertifikaları, İSG veya YDS belgelerini seç. Hazırsan profilini tamamlayıp sana uygun ilanları açalım!</p>
        </div>
        <div class="rozet-secim-izgara" style="margin-bottom:16px;">
          ${Object.entries(SERTIFIKALAR).map(([sk, si]) => `
            <label class="rozet-secim" title="${esc(si.aciklama)}">
              <input type="checkbox" name="sertifikalar" value="${sk}"${(v.sertifikalar || []).includes(sk) ? ' checked' : ''}>
              <span>${si.ikon} <b>${esc(si.ad)}</b> <small>${sk}</small></span>
            </label>`).join('')}
        </div>
        <div class="alan">
          <span>Başka özel nitelik / sertifika kodun varsa ekle <small class="silik">(isteğe bağlı)</small></span>
          <div class="cip-kutu" id="ozelCipKutu">
            ${(v.ozel_kodlar || []).map(ok => `<span class="cip" data-kod="${esc(ok)}">${esc(ok)} <small>${esc(strimwidth(aciklama[ok] || '', 50))}</small><button type="button">×</button></span>`).join('')}
            <div class="wiz-otomatik cip-giris">
              <input type="search" id="ozelAraInput" placeholder="örn. daktilo, forklift, yazılım, 7283…" autocomplete="off">
              <ul class="oneriler" id="ozelOneriler"></ul>
            </div>
          </div>
          <input type="hidden" name="ozel_kodlar" id="ozelKodlarInput" value="${esc((v.ozel_kodlar || []).join(' '))}">
        </div>
        <div style="margin-top:16px;padding:12px 14px;border-radius:12px;background:var(--bg-2);border:1px solid var(--cizgi);">
          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:600;font-size:.9rem;">
            <input type="checkbox" name="mail_bildirim" value="1"${v.mail_bildirim !== false ? ' checked' : ''} style="width:18px;height:18px;accent-color:var(--ana);">
            <span>📧 Bana uygun yeni ilan yayınlandığında e-posta bildirimi al</span>
          </label>
          <small class="silik" style="display:block;margin:4px 0 0 28px;">Her gece yapılan otomatik taramada yalnızca profiline uyan yeni bir ilan çıkarsa sana özet e-posta gönderilir.</small>
        </div>
      </div>

      <div class="wiz-alt">
        <button type="button" class="mini-btn" id="wizGeri" style="visibility:hidden;">← Geri</button>
        <button type="button" class="btn" id="wizIleri">Devam Et →</button>
        <button type="submit" class="btn" id="wizKaydet" style="display:none;">✨ ${u ? 'Profilimi Kaydet & İlanları Gör' : 'Hesabımı Oluştur & İlanları Gör'}</button>
      </div>
    </form>`}
</div>`;

    return { title: u ? 'Profilimi Düzenle' : 'Hesap Oluştur / Giriş Yap', nav: 'hesap', html };
  }

  /* ==================== BANA UYGUN İLANLAR SAYFASI ==================== */
  function renderBanaUygun(params) {
    const u = aktifKullanici();
    if (!u) {
      return {
        title: 'Bana Uygun İlanlar',
        nav: 'bana-uygun',
        html: `
<section class="kart" style="max-width:660px;margin:32px auto;text-align:center;padding:40px 28px;">
  <div style="font-size:2.6rem;margin-bottom:10px;">🎯</div>
  <h1 style="margin:0 0 10px;">Sana Özel İlan Radarını Kur</h1>
  <p class="silik" style="max-width:500px;margin:0 auto 22px;">
    KPSS düzeyini, puanını, mezun olduğun bölümleri, ehliyet, özel güvenlik kartı ve sertifikalarını 1 dakikada seç;
    AtamaLab senin için <b>yalnızca başvurabileceğin güncel ilanları</b> otomatik listelesin!
  </p>
  <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
    <a href="${hashUrl('hesap', { mod: 'kayit' })}" class="btn">✨ Ücretsiz Profil Oluştur →</a>
    <a href="${hashUrl('hesap', { mod: 'giris' })}" class="mini-btn" style="padding:10px 18px;font-size:.9rem;">🔑 Giriş Yap</a>
  </div>
</section>`,
      };
    }

    const D = DUZEYLER[u.duzey] || DUZEYLER.onlisans;
    const kodSet = tumKodlar(u);
    const yas = yasHesapla(u.dogum_tarihi);
    let sekme = (params.get('sekme') || 'guncel').trim();
    if (!['guncel', 'aciktan', 'osym', 'hepsi'].includes(sekme)) sekme = 'guncel';
    const il = (params.get('il') || '').trim();
    const ara = (params.get('ara') || '').trim();
    const puanFiltre = (u.kpss_puan != null) && (params.get('puan_filtre') ?? '1') === '1';
    const bugun = new Date().toISOString().slice(0, 10);

    const w = ['k.duzey = ?'];
    const p = [u.duzey];
    const inEg = kodSet.egitim.map(() => '?').join(',');
    w.push(`EXISTS (SELECT 1 FROM kadro_nitelik kn WHERE kn.kadro_id = k.id AND kn.kod IN (${inEg}))`);
    p.push(...kodSet.egitim);

    if (sekme === 'guncel') {
      w.push("y.kaynak = 'aciktan' AND y.bitis_tarih IS NOT NULL AND y.bitis_tarih >= ?");
      p.push(bugun);
    } else if (sekme === 'aciktan') {
      w.push("y.kaynak = 'aciktan'");
    } else if (sekme === 'osym') {
      w.push("y.kaynak = 'osym'");
      if (puanFiltre) {
        w.push('(k.taban IS NOT NULL AND k.taban <= ?)');
        p.push(u.kpss_puan);
      }
    }
    if (il) { w.push('k.il = ?'); p.push(il); }
    if (ara) {
      for (const kel of fold(ara).split(' ').filter(Boolean)) { w.push('k.ara LIKE ?'); p.push(`%${kel}%`); }
    }

    let order;
    if (sekme === 'guncel') {
      order = 'y.bitis_tarih ASC NULLS LAST, y.tarih DESC, k.kontenjan DESC';
    } else if (sekme === 'osym') {
      order = 'y.yil DESC, k.taban DESC NULLS LAST';
    } else {
      order = 'y.yil DESC, y.tarih DESC, y.bitis_tarih DESC NULLS LAST, k.kontenjan DESC';
    }

    const ham = DB.q(
      `SELECT k.*, y.yil, y.no, y.ad AS yad, y.kaynak, y.tarih, y.bitis_tarih, y.ekleyen, y.url
       FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
       WHERE ${w.join(' AND ')}
       ORDER BY ${order} LIMIT 3000`, p
    );

    const uygunlar = [];
    const illerSet = new Set();
    const tumKod = [...kodSet.hepsi];
    for (const r of ham) {
      const k = kadroUygunMu(u, r, kodSet);
      if (!k.uygun) continue;
      r._eslesen = k.eslesen;
      uygunlar.push(r);
      if (r.il) illerSet.add(r.il);
      for (const kk of String(r.nitelikler || '').split(/\s+/)) if (kk) tumKod.push(kk);
    }
    const iller = [...illerSet].sort((a, b) => a.localeCompare(b, 'tr'));
    const aciklama = DB.nitelikAciklamalari(tumKod);

    const ilanGruplari = new Map();
    let topKont = 0;
    for (const r of uygunlar) {
      const knt = Number(r.kontenjan ?? r.adet ?? 0);
      topKont += knt;
      if (!ilanGruplari.has(r.yerlestirme_id)) {
        ilanGruplari.set(r.yerlestirme_id, { bilgi: r, kadrolar: [], kont: 0 });
      }
      const g = ilanGruplari.get(r.yerlestirme_id);
      g.kadrolar.push(r);
      g.kont += knt;
    }

    const hos = params.get('hosgeldin') === '1';
    const gun = params.get('guncellendi') === '1';

    const html = `
${hos ? `<div class="bilgi-notu" style="border-left-color:var(--yesil);"><span class="bilgi-ikon" style="background:var(--yesil-2);color:var(--yesil);">✓</span><div><b>Hoş geldin ${esc(u.ad)}!</b> Profilin oluşturuldu. Aşağıda puanına, bölümüne ve belgelerine göre başvurabileceğin ilanları görüyorsun.</div></div>` : ''}
${gun ? `<div class="bilgi-notu" style="border-left-color:var(--yesil);"><span class="bilgi-ikon" style="background:var(--yesil-2);color:var(--yesil);">✓</span><div><b>Profilin güncellendi!</b> İlan listesi yeni bilgilerine göre yenilendi.</div></div>` : ''}

<section class="kart profil-ozet-kart">
  <div class="po-ust">
    <div class="po-kimlik">
      <span class="po-avatar">${u.cinsiyet === 'kadin' ? '👩' : '👨'}</span>
      <div>
        <h1 style="margin:0;font-size:1.35rem;">${esc(u.ad + ' ' + u.soyad)}</h1>
        <div class="silik" style="font-size:.86rem;">
          ${esc(D.ad + ' (' + D.puan + ')')}
          ${u.kpss_puan != null ? ' · Puan: <b>' + fmtNum(u.kpss_puan, 2) + '</b>' : ''}
          ${yas != null ? ' · ' + yas + ' yaş' : ''}
          · ${Number(u.tecrube_yil || 0) > 0 ? '💼 ' + Number(u.tecrube_yil) + ' yıl SGK tecrübe' : '🆕 Tecrübesiz'}
        </div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <a href="${hashUrl('hesap', { mod: 'duzenle' })}" class="btn">✏️ Profili Düzenle</a>
      <a href="${hashUrl('hesap', { mod: 'cikis' })}" class="mini-btn bot-sil-btn">Çıkış</a>
    </div>
  </div>
  <div class="po-etiketler">
    ${kodSet.egitim.map(ek => {
      const btY = Number((u.bolum_tecrube || {})[ek] || 0);
      return `<span class="rozet rozet-ok" data-tip="${esc(ek + ' — ' + (aciklama[ek] || '') + (btY > 0 ? ` (${btY} yıl SGK tecrübe)` : ''))}">${esc(ek)}${ek === D.herhangi ? ' (oto)' : (btY > 0 ? ' · ' + btY + 'y' : '')}</span>`;
    }).join('')}
    ${(u.ehliyetler || []).map(eh => EHLIYETLER[eh] ? `<span class="etiket">${EHLIYETLER[eh].ikon} ${esc(EHLIYETLER[eh].ad)}</span>` : '').join('')}
    ${(u.srcler || []).map(sr => `<span class="etiket">🪪 ${esc(SRC_BELGELER[sr]?.ad || sr)}</span>`).join('')}
    ${(u.guvenlik && u.guvenlik !== 'yok' && GUVENLIK_SECENEKLER[u.guvenlik]) ? `<span class="etiket">${GUVENLIK_SECENEKLER[u.guvenlik].ikon} ${esc(GUVENLIK_SECENEKLER[u.guvenlik].ad)}</span>` : ''}
    ${(u.sertifikalar || []).map(st => SERTIFIKALAR[st] ? `<span class="etiket">${SERTIFIKALAR[st].ikon} ${esc(SERTIFIKALAR[st].ad)}</span>` : '').join('')}
  </div>
</section>

<div class="sekme-bar">
  <a href="${hashUrl('bana-uygun', { sekme: 'guncel' })}" class="${sekme === 'guncel' ? 'aktif' : ''}">🟢 Güncel Açık İlanlar</a>
  <a href="${hashUrl('bana-uygun', { sekme: 'aciktan' })}" class="${sekme === 'aciktan' ? 'aktif' : ''}">📋 Tüm Açıktan İlanlar</a>
  <a href="${hashUrl('bana-uygun', { sekme: 'osym' })}" class="${sekme === 'osym' ? 'aktif' : ''}">🏛️ ÖSYM Merkezi${u.kpss_puan != null ? ' (Puanıma Uygun)' : ''}</a>
  <a href="${hashUrl('bana-uygun', { sekme: 'hepsi' })}" class="${sekme === 'hepsi' ? 'aktif' : ''}">🌐 Tümü</a>
</div>

<form class="kart filtre satir" data-route="bana-uygun">
  <input type="hidden" name="sekme" value="${esc(sekme)}">
  <select name="il" data-auto-submit>
    <option value="">Tüm iller (${iller.length})</option>
    ${iller.map(x => `<option${il === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}
  </select>
  <input type="search" name="ara" value="${esc(ara)}" placeholder="Kurum, ünvan veya il ara…">
  ${(sekme === 'osym' && u.kpss_puan != null) ? `
    <label style="display:inline-flex;align-items:center;gap:6px;font-size:.86rem;font-weight:600;white-space:nowrap;cursor:pointer;">
      <input type="hidden" name="puan_filtre" value="0">
      <input type="checkbox" name="puan_filtre" value="1"${puanFiltre ? ' checked' : ''} data-auto-submit>
      Sadece puanımın yettikleri (≤ ${fmtNum(u.kpss_puan, 2)})
    </label>` : ''}
  <button class="btn">Filtrele</button>
</form>

<div class="istat-satir kucuk">
  <div class="istat"><b>${sayi(ilanGruplari.size)}</b><span>sana uygun ilan</span></div>
  <div class="istat"><b>${sayi(uygunlar.length)}</b><span>uygun kadro</span></div>
  <div class="istat"><b>${sayi(topKont)}</b><span>toplam kontenjan</span></div>
</div>

${!ilanGruplari.size ? `
  <div class="bos-durum">
    Bu sekmede profiline uyan ilan bulunamadı.<br>
    <small class="silik">Diğer sekmelere bakabilir veya <a href="${hashUrl('hesap', { mod: 'duzenle' })}">profiline bölüm / ehliyet / sertifika</a> ekleyebilirsin.</small>
  </div>` : [...ilanGruplari.values()].map((blok, idxG) => {
    const b = blok.bilgi;
    return `
    <details class="kart yerl-blok"${(sekme === 'guncel' || idxG < 5) ? ' open' : ''}>
      <summary>
        ${yerlestirmeEtiket(b)}${basvuruDurumRozet(b)}
        <b>${esc(b.yad)}</b>
        <span class="silik"> · ${blok.kadrolar.length} kadro · <b>${sayi(blok.kont)} kişi</b></span>
        ${b.url ? ` · <a href="${esc(b.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">İlana Git ↗</a>` : ''}
      </summary>
      <div class="tablo-kap"><table class="tablo">
        <thead><tr><th>Kurum</th><th>Ünvan</th><th>İl / İlçe</th><th class="sag">Kontenjan</th>${b.kaynak === 'osym' ? '<th class="sag">Taban</th><th class="sag">Tavan</th>' : ''}<th>Eşleşen Nitelikler</th></tr></thead>
        <tbody>
        ${blok.kadrolar.map(r => `
          <tr class="tik" data-href="${hashUrl('kadro', { id: r.id })}">
            <td>${esc(r.kurum)}</td>
            <td>
              <b>${esc(r.unvan)}</b>
              ${(() => {
                const s = [];
                if (r.dogum_min && r.dogum_max) s.push('🎂 ' + tarihTrKisa(r.dogum_min) + '–' + tarihTrKisa(r.dogum_max));
                else if (r.dogum_min) s.push('🎂 ' + tarihTrKisa(r.dogum_min) + '+');
                if (r.yas_max) s.push('🎂 <' + r.yas_max + ' yaş');
                if (r.min_puan) s.push('🎯 min ' + Math.round(r.min_puan) + ' puan');
                if (r.tecrube_yil) s.push('💼 min ' + r.tecrube_yil + ' yıl tecrübe');
                return s.length ? '<div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;">' + s.map(x => `<span class="durum-rozet durum-bitti">${esc(x)}</span>`).join('') + '</div>' : '';
              })()}
            </td>
            <td>${esc(r.il || '—')}${r.ilce ? ' / ' + esc(r.ilce) : ''}</td>
            <td class="sag"><b>${sayi(r.kontenjan ?? r.adet)}</b></td>
            ${b.kaynak === 'osym' ? `<td class="sag"><b>${puan(r.taban)}</b></td><td class="sag">${puan(r.tavan)}</td>` : ''}
            <td class="rozetler">${kodRozetleri(r.nitelikler, aciklama, r._eslesen)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </details>`;
  }).join('')}`;

    return { title: 'Bana Uygun İlanlar', nav: 'bana-uygun', html };
  }

  /* ==================== ETKİLEŞİM BAĞLAYICI ==================== */
  function bindWidgets(root) {
    navGuncelle();
    const hataEl = root.querySelector('#hesapHata');
    const hataGoster = msg => {
      if (!hataEl) return;
      hataEl.textContent = msg;
      hataEl.style.display = 'block';
      hataEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    const girisForm = root.querySelector('#spaGirisForm');
    if (girisForm) {
      girisForm.addEventListener('submit', async e => {
        e.preventDefault();
        const btn = girisForm.querySelector('button[type="submit"], button.btn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Giriş yapılıyor…'; }
        const fd = new FormData(girisForm);
        const email = String(fd.get('email') || '').trim().toLowerCase();
        const sifre = String(fd.get('sifre') || '');
        const res = await sbIstek('POST', '/auth/v1/token?grant_type=password', { email, password: sifre });
        if (!res.ok || !res.data?.access_token) {
          hataGoster('E-posta adresi veya şifre hatalı.');
          if (btn) { btn.disabled = false; btn.textContent = 'Giriş Yap →'; }
          return;
        }
        const token = res.data.access_token;
        const uid = res.data.user?.id || '';
        const profil = await sbProfilGetir(uid, token) || profilNorm({ id: uid, ad: email.split('@')[0], soyad: '', email });
        sessionYaz({
          access_token: token,
          refresh_token: res.data.refresh_token || '',
          user_id: uid,
          profil,
        });
        navGuncelle();
        location.hash = hashUrl('bana-uygun');
      });
    }

    const profilForm = root.querySelector('#spaProfilForm');
    if (!profilForm) return;

    let aktifAdim = 1;
    const toplamAdim = 5;
    const duzeyBilgi = {
      lisans:      { ad: 'Lisans',      kod: '4001', kucuk: 'lisans' },
      onlisans:    { ad: 'Ön Lisans',   kod: '3001', kucuk: 'ön lisans' },
      ortaogretim: { ad: 'Ortaöğretim', kod: '2001', kucuk: 'ortaöğretim' },
    };

    function adimGoster(n) {
      aktifAdim = Math.max(1, Math.min(toplamAdim, n));
      profilForm.querySelectorAll('.wiz-panel').forEach(p => p.classList.toggle('aktif', Number(p.dataset.panel) === aktifAdim));
      profilForm.querySelectorAll('.wiz-adim').forEach(b => {
        const a = Number(b.dataset.adim);
        b.classList.toggle('aktif', a === aktifAdim);
        b.classList.toggle('tamam', a < aktifAdim);
      });
      const bar = profilForm.querySelector('#wizBar');
      if (bar) bar.style.width = (aktifAdim * 100 / toplamAdim) + '%';
      const geri = profilForm.querySelector('#wizGeri');
      const ileri = profilForm.querySelector('#wizIleri');
      const kaydet = profilForm.querySelector('#wizKaydet');
      if (geri) geri.style.visibility = aktifAdim > 1 ? 'visible' : 'hidden';
      if (ileri) ileri.style.display = aktifAdim < toplamAdim ? 'inline-flex' : 'none';
      if (kaydet) kaydet.style.display = aktifAdim === toplamAdim ? 'inline-flex' : 'none';
    }

    profilForm.querySelectorAll('.wiz-adim').forEach(b => b.addEventListener('click', () => adimGoster(Number(b.dataset.adim))));
    profilForm.querySelector('#wizGeri')?.addEventListener('click', () => adimGoster(aktifAdim - 1));
    profilForm.querySelector('#wizIleri')?.addEventListener('click', () => {
      if (aktifAdim === 1) {
        const p1 = profilForm.querySelector('.wiz-panel[data-panel="1"]');
        for (const inp of p1.querySelectorAll('input[required]')) {
          if (!inp.reportValidity()) return;
        }
      }
      adimGoster(aktifAdim + 1);
    });

    function seciliDuzey() {
      return profilForm.querySelector('input[name="duzey"]:checked')?.value || 'onlisans';
    }

    profilForm.querySelectorAll('input[name="duzey"]').forEach(r => r.addEventListener('change', () => {
      const d = duzeyBilgi[seciliDuzey()] || duzeyBilgi.onlisans;
      const adEl = profilForm.querySelector('#seciliDuzeyAd');
      const notEl = profilForm.querySelector('#otoKodNotu');
      if (adEl) adEl.textContent = d.ad;
      if (notEl) notEl.innerHTML = `<b>${d.kod}</b> ("Herhangi bir ${d.kucuk} programından mezun olmak") kodu profiline <b>otomatik</b> eklenir; aşağıdan sadece kendi mezun olduğun bölümleri eklemen yeterli.`;
    }));

    function cipSenk(kutuId, hiddenId) {
      const kodlar = [...profilForm.querySelectorAll(`#${kutuId} .cip`)].map(c => c.dataset.kod);
      profilForm.querySelector(`#${hiddenId}`).value = kodlar.join(' ');
    }

    function btSatirEkle(kod, ad) {
      const alan = profilForm.querySelector('#bolumTecrubeAlani');
      const liste = profilForm.querySelector('#bolumTecrubeListe');
      if (!alan || !liste || liste.querySelector(`.bt-satir[data-kod="${kod}"]`)) return;
      const row = document.createElement('div');
      row.className = 'bt-satir';
      row.dataset.kod = kod;
      row.innerHTML = `<span class="rozet rozet-ok">${esc(kod)}</span><span class="bt-ad">${esc(strimwidth(ad, 65))}</span>`
        + `<select name="bolum_tecrube_${esc(kod)}" data-bt-kod="${esc(kod)}" aria-label="Bölüm tecrübe yılı">`
        + '<option value="0">Tecrübe yok (0 yıl)</option><option value="1">1 yıl SGK</option>'
        + '<option value="2">2 yıl SGK</option><option value="3">3 yıl SGK</option>'
        + '<option value="4">4 yıl SGK</option><option value="5">5+ yıl SGK</option></select>';
      liste.appendChild(row);
      alan.style.display = 'flex';
    }

    function btSatirSil(kod) {
      const alan = profilForm.querySelector('#bolumTecrubeAlani');
      const liste = profilForm.querySelector('#bolumTecrubeListe');
      if (!liste) return;
      liste.querySelector(`.bt-satir[data-kod="${kod}"]`)?.remove();
      if (alan && !liste.children.length) alan.style.display = 'none';
    }

    function cipEkle(kutuId, hiddenId, kod, ad) {
      const kutu = profilForm.querySelector(`#${kutuId}`);
      if (kutu.querySelector(`.cip[data-kod="${kod}"]`)) return;
      const cip = document.createElement('span');
      cip.className = 'cip';
      cip.dataset.kod = kod;
      cip.innerHTML = `${esc(kod)} <small>${esc(strimwidth(ad, 55))}</small><button type="button">×</button>`;
      cip.querySelector('button').onclick = () => {
        cip.remove();
        cipSenk(kutuId, hiddenId);
        if (kutuId === 'bolumCipKutu') btSatirSil(kod);
      };
      kutu.insertBefore(cip, kutu.querySelector('.cip-giris'));
      cipSenk(kutuId, hiddenId);
      if (kutuId === 'bolumCipKutu') btSatirEkle(kod, ad);
    }

    ['bolumCipKutu:bolumlerInput', 'ozelCipKutu:ozelKodlarInput'].forEach(pair => {
      const [kId, hId] = pair.split(':');
      profilForm.querySelectorAll(`#${kId} .cip button`).forEach(btn => {
        btn.onclick = () => {
          const cip = btn.closest('.cip');
          const kod = cip.dataset.kod;
          cip.remove();
          cipSenk(kId, hId);
          if (kId === 'bolumCipKutu') btSatirSil(kod);
        };
      });
    });

    function aramaBagla(inputId, ulId, kutuId, hiddenId, araFn) {
      const inp = profilForm.querySelector(`#${inputId}`);
      const ul = profilForm.querySelector(`#${ulId}`);
      if (!inp || !ul) return;
      let timer = null;
      inp.addEventListener('input', () => {
        clearTimeout(timer);
        const q = inp.value.trim();
        if (!q) { ul.classList.remove('acik'); ul.innerHTML = ''; return; }
        timer = setTimeout(() => {
          const data = araFn(q);
          if (!data.length) {
            ul.innerHTML = '<li class="bos">Sonuç bulunamadı</li>';
          } else {
            ul.innerHTML = data.map(d => `<li data-kod="${esc(d.kod)}" data-ad="${esc(d.ad)}"><span class="kod">${esc(d.kod)}</span><span class="ad">${esc(d.ad)}</span></li>`).join('');
            ul.querySelectorAll('li[data-kod]').forEach(li => {
              li.addEventListener('mousedown', e => {
                e.preventDefault();
                cipEkle(kutuId, hiddenId, li.dataset.kod, li.dataset.ad);
                inp.value = '';
                ul.classList.remove('acik');
              });
            });
          }
          ul.classList.add('acik');
        }, 120);
      });
      inp.addEventListener('blur', () => setTimeout(() => ul.classList.remove('acik'), 150));
    }

    aramaBagla('bolumAraInput', 'bolumOneriler', 'bolumCipKutu', 'bolumlerInput', q => bolumSadeAra(seciliDuzey(), q));
    aramaBagla('ozelAraInput', 'ozelOneriler', 'ozelCipKutu', 'ozelKodlarInput', q => ozelAra(q));

    profilForm.addEventListener('submit', async e => {
      e.preventDefault();
      const duzenle = profilForm.dataset.duzenle === '1';
      const fd = new FormData(profilForm);
      const ad = String(fd.get('ad') || '').trim();
      const soyad = String(fd.get('soyad') || '').trim();
      const email = String(fd.get('email') || '').trim().toLowerCase();
      const sifre = String(fd.get('sifre') || '');
      if (!ad || !soyad) { hataGoster('Lütfen ad ve soyad bilgilerini gir.'); adimGoster(1); return; }
      if (!duzenle && (!email.includes('@') || sifre.length < 6)) {
        hataGoster('Geçerli bir e-posta ve en az 6 karakterlik şifre gir.'); adimGoster(1); return;
      }

      const kaydetBtn = profilForm.querySelector('#wizKaydet');
      if (kaydetBtn) { kaydetBtn.disabled = true; kaydetBtn.textContent = '⏳ Kaydediliyor…'; }

      const duzey = DUZEYLER[fd.get('duzey')] ? String(fd.get('duzey')) : 'onlisans';
      const hane = DUZEYLER[duzey].hane;
      const puanHam = String(fd.get('kpss_puan') || '').trim().replace(',', '.');
      const kpssPuan = puanHam !== '' && !Number.isNaN(Number(puanHam)) ? Math.max(0, Math.min(100, Number(puanHam))) : null;
      const bolumler = kodlarAl(String(fd.get('bolumler') || '')).filter(c => c[0] === hane && !['2001', '3001', '4001'].includes(c));
      const ozelKodlar = kodlarAl(String(fd.get('ozel_kodlar') || ''));
      const bolumTecrube = {};
      for (const bk of bolumler) {
        const sel = profilForm.querySelector(`select[data-bt-kod="${bk}"]`);
        bolumTecrube[bk] = Math.max(0, Math.min(30, parseInt(sel ? sel.value : '0', 10) || 0));
      }

      const profilVeri = {
        ad, soyad, email,
        cinsiyet: fd.get('cinsiyet') === 'kadin' ? 'kadin' : 'erkek',
        dogum_tarihi: String(fd.get('dogum_tarihi') || '') || null,
        duzey, kpss_puan: kpssPuan,
        bolumler,
        bolum_tecrube: bolumTecrube,
        ehliyetler: fd.getAll('ehliyetler').map(String),
        srcler: fd.getAll('srcler').map(String),
        guvenlik: String(fd.get('guvenlik') || 'yok'),
        sertifikalar: fd.getAll('sertifikalar').map(String),
        ozel_kodlar: ozelKodlar,
        tecrube_yil: Math.max(0, Math.min(30, parseInt(fd.get('tecrube_yil') || '0', 10) || 0)),
        mail_bildirim: fd.get('mail_bildirim') === '1',
      };

      if (!duzenle) {
        const res = await sbIstek('POST', '/auth/v1/signup', { email, password: sifre });
        if (!res.ok || !res.data?.access_token) {
          const msg = res.data?.msg || res.data?.error_description || res.data?.message || 'Kayıt başarısız.';
          hataGoster(msg.toLowerCase().includes('already') ? 'Bu e-posta adresi zaten kayıtlı. Giriş yapmayı dene.' : msg);
          adimGoster(1);
          if (kaydetBtn) { kaydetBtn.disabled = false; kaydetBtn.textContent = '✨ Hesabımı Oluştur & İlanları Gör'; }
          return;
        }
        const token = res.data.access_token;
        const uid = res.data.user?.id || '';
        profilVeri.id = uid;
        const save = await sbProfilKaydet(profilVeri, token);
        if (!save.ok) {
          hataGoster('Profil kaydedilemedi (Supabase izinlerini kontrol et): ' + (save.data?.message || ''));
          if (kaydetBtn) { kaydetBtn.disabled = false; kaydetBtn.textContent = '✨ Hesabımı Oluştur & İlanları Gör'; }
          return;
        }
        sessionYaz({ access_token: token, refresh_token: res.data.refresh_token || '', user_id: uid, profil: profilNorm(profilVeri) });
        navGuncelle();
        location.hash = hashUrl('bana-uygun', { hosgeldin: '1' });
      } else {
        const s = sessionOku();
        if (!s || !s.access_token) { location.hash = hashUrl('hesap', { mod: 'giris' }); return; }
        profilVeri.id = s.user_id;
        profilVeri.email = s.profil?.email || email;
        const save = await sbProfilKaydet(profilVeri, s.access_token);
        if (sifre.length >= 6) {
          await sbIstek('PUT', '/auth/v1/user', { password: sifre }, s.access_token);
        }
        if (!save.ok) {
          hataGoster('Profil güncellenemedi: ' + (save.data?.message || 'Tekrar giriş yapmayı dene.'));
          if (kaydetBtn) { kaydetBtn.disabled = false; kaydetBtn.textContent = '✨ Profilimi Kaydet & İlanları Gör'; }
          return;
        }
        s.profil = profilNorm(profilVeri);
        sessionYaz(s);
        navGuncelle();
        location.hash = hashUrl('bana-uygun', { guncellendi: '1' });
      }
    });
  }

  return {
    renderHesap, renderBanaUygun, bindWidgets, navGuncelle, aktifKullanici, oturumTazele,
    adminMi, ADMIN_EMAIL, sessionOku, sbIstek, profilNorm, tumKodlar, kadroUygunMu, yasHesapla,
    EHLIYETLER, SRC_BELGELER, GUVENLIK_SECENEKLER, SERTIFIKALAR,
  };
})();
