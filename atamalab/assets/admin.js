/* AtamaLab — Güvenli Yönetim Paneli (GitHub Pages / Statik)
 * - Yalnızca burakcyln20@gmail.com (Supabase Auth JWT + RLS korumalı)
 * - Hiçbir gizli anahtar kaynak kodda tutulmaz; bot/mail aksiyonları
 *   yöneticinin kendi tarayıcısında sakladığı GitHub Fine-Grained Token ile
 *   GitHub Actions workflow_dispatch üzerinden güvenli biçimde tetiklenir.
 */
const Admin = (() => {
  const GH_KEY = 'atamalab_admin_gh_v1';

  function ghAyarOku() {
    try {
      const d = JSON.parse(localStorage.getItem(GH_KEY) || '{}');
      return {
        repo: d.repo || 'waifstorm/waifstorm.github.io',
        workflow: d.workflow || 'kariyer_tara.yml',
        branch: d.branch || 'main',
        token: d.token || '',
      };
    } catch (e) {
      return { repo: 'waifstorm/waifstorm.github.io', workflow: 'kariyer_tara.yml', branch: 'main', token: '' };
    }
  }
  function ghAyarYaz(a) {
    try { localStorage.setItem(GH_KEY, JSON.stringify(a)); } catch (e) {}
  }

  function yetkisizHtml() {
    return `
      <section class="kart" style="max-width:520px;margin:48px auto;text-align:center;padding:36px 24px">
        <div style="font-size:44px;margin-bottom:10px">🔒</div>
        <h1 style="margin:0 0 8px;font-size:22px">403 — Erişim Yetkiniz Yok</h1>
        <p class="silik" style="margin:0 0 20px">Bu yönetim paneli yalnızca yetkili sistem yöneticisi hesabına özeldir.</p>
        <a class="dugme" href="#/">← Ana Sayfaya Dön</a>
      </section>`;
  }

  function render() {
    if (!Hesap.adminMi()) {
      return { title: 'Erişim Engellendi', nav: '', html: yetkisizHtml() };
    }
    return {
      title: 'Yönetim Paneli',
      nav: 'admin',
      html: `
        <style>
          .adm-ust{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px}
          .adm-rozet{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:rgba(225,29,72,.14);border:1px solid rgba(225,29,72,.35);color:var(--vurgu,var(--ana));font-size:12px;font-weight:700}
          .adm-kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:18px}
          .adm-kpi .k{background:var(--kart);border:1px solid var(--cizgi);border-radius:14px;padding:16px 18px}
          .adm-kpi .k .etik{font-size:12px;color:var(--soluk,var(--silik));font-weight:600;margin-bottom:6px}
          .adm-kpi .k .val{font-size:26px;font-weight:800;font-family:'Plus Jakarta Sans',sans-serif;line-height:1.1}
          .adm-kpi .k .alt{font-size:12px;color:var(--soluk,var(--silik));margin-top:4px}
          .adm-eylemler{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}
          .adm-btn{display:inline-flex;align-items:center;gap:7px;padding:10px 15px;border-radius:10px;border:1px solid var(--cizgi);background:rgba(255,255,255,.04);color:var(--yazi);font-weight:600;font-size:13px;cursor:pointer;transition:.15s}
          .adm-btn:hover:not(:disabled){border-color:var(--ana);transform:translateY(-1px)}
          .adm-btn:disabled{opacity:.55;cursor:wait}
          .adm-btn-ana{background:linear-gradient(135deg,#e11d48,#db2777);border-color:transparent;color:#fff}
          .adm-btn-kucuk{padding:6px 10px;font-size:12px;border-radius:8px}
          .adm-sonuc{margin-top:12px;padding:12px 14px;border-radius:10px;font-size:13px;display:none;white-space:pre-wrap;line-height:1.5}
          .adm-sonuc.ok{display:block;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);color:#10b981}
          .adm-sonuc.hata{display:block;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.35);color:#ef4444}
          .adm-sonuc.yuk{display:block;background:rgba(59,130,246,.12);border:1px solid rgba(59,130,246,.35);color:#60a5fa}
          .adm-grid{display:grid;grid-template-columns:1fr;gap:18px}
          .adm-form-satir{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
          .adm-form label{display:block;font-size:12px;font-weight:600;color:var(--soluk,var(--silik));margin-bottom:5px}
          .adm-form input,.adm-form select,.adm-form textarea{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--cizgi);background:var(--arka);color:var(--yazi);font:inherit;font-size:14px}
          .adm-form textarea{min-height:130px;resize:vertical;line-height:1.55}
          .adm-durum-on{display:inline-block;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(16,185,129,.14);color:#10b981}
          .adm-durum-off{display:inline-block;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(148,163,184,.16);color:var(--silik)}
          @media(max-width:900px){.adm-kpi{grid-template-columns:repeat(2,1fr)}.adm-form-satir{grid-template-columns:1fr}}
        </style>
        <div id="admKok">
          <div class="kart" style="text-align:center;padding:36px">
            <div class="yukleniyor-spinner" style="margin:0 auto 12px"></div>
            <div class="silik">Yönetici yetkisi doğrulanıyor ve kullanıcılar yükleniyor…</div>
          </div>
        </div>
      `,
    };
  }

  async function ghTetikle(islem, ek, btn, kutuId) {
    const kutu = document.getElementById(kutuId || 'admGenelSonuc');
    const ayar = ghAyarOku();
    if (!ayar.token) {
      kutu.className = 'adm-sonuc hata';
      kutu.textContent = '❌ Önce yukarıdaki "GitHub Actions Bağlantısı" bölümüne kendi GitHub Token\'ını kaydetmelisin (sadece senin tarayıcında saklanır).';
      const det = document.getElementById('admGhDetay');
      if (det) det.open = true;
      return;
    }
    const eski = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ Tetikleniyor…'; }
    kutu.className = 'adm-sonuc yuk';
    kutu.textContent = '⏳ GitHub Actions iş akışı tetikleniyor…';

    const inputs = { islem: String(islem) };
    if (ek?.alici) inputs.alici = String(ek.alici);
    if (ek?.konu) inputs.konu = String(ek.konu);
    if (ek?.mesaj) inputs.mesaj = String(ek.mesaj);

    try {
      const url = `https://api.github.com/repos/${ayar.repo}/actions/workflows/${encodeURIComponent(ayar.workflow)}/dispatches`;
      const r = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + ayar.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: ayar.branch || 'main', inputs }),
      });
      if (r.status === 204) {
        kutu.className = 'adm-sonuc ok';
        kutu.innerHTML = `✅ İşlem (<b>${esc(islem)}</b>) GitHub Actions kuyruğuna alındı! ~15-30 saniye içinde tamamlanır. <a href="https://github.com/${esc(ayar.repo)}/actions" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;font-weight:700">Canlı Logları Aç ↗</a>`;
        // Kısa durum takibi
        setTimeout(() => ghSonDurum(ayar, kutu), 4500);
      } else {
        let msg = 'HTTP ' + r.status;
        try { const j = await r.json(); if (j.message) msg += ' — ' + j.message; } catch (e) {}
        kutu.className = 'adm-sonuc hata';
        kutu.textContent = '❌ GitHub API hatası: ' + msg;
      }
    } catch (e) {
      kutu.className = 'adm-sonuc hata';
      kutu.textContent = '❌ Bağlantı hatası: ' + e.message;
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = eski; }
    }
  }

  async function ghSonDurum(ayar, kutu) {
    try {
      const r = await fetch(`https://api.github.com/repos/${ayar.repo}/actions/workflows/${encodeURIComponent(ayar.workflow)}/runs?per_page=1`, {
        headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + ayar.token },
      });
      if (!r.ok) return;
      const d = await r.json();
      const run = d.workflow_runs && d.workflow_runs[0];
      if (!run) return;
      if (run.status === 'completed') {
        const ok = run.conclusion === 'success';
        kutu.className = 'adm-sonuc ' + (ok ? 'ok' : 'hata');
        kutu.innerHTML = `${ok ? '✅ İşlem başarıyla tamamlandı!' : '❌ İşlem hata ile bitti (' + esc(run.conclusion || '') + ').'} <a href="${esc(run.html_url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;font-weight:700">Detayı Gör ↗</a>`;
      } else {
        kutu.className = 'adm-sonuc yuk';
        kutu.innerHTML = `⏳ GitHub Actions çalışıyor (Durum: <b>${esc(run.status)}</b>)… <a href="${esc(run.html_url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">Canlı İzle ↗</a>`;
        setTimeout(() => ghSonDurum(ayar, kutu), 5000);
      }
    } catch (e) {}
  }

  async function bind(root) {
    const kok = root.querySelector('#admKok');
    if (!kok) return;

    // 1) Sunucu tarafı JWT doğrulama
    const s = Hesap.sessionOku();
    if (!s || !s.access_token) {
      kok.innerHTML = yetkisizHtml();
      return;
    }
    const authRes = await Hesap.sbIstek('GET', '/auth/v1/user', null, s.access_token);
    const verifiedEmail = String(authRes.data?.email || '').trim().toLowerCase();
    if (!authRes.ok || verifiedEmail !== Hesap.ADMIN_EMAIL) {
      kok.innerHTML = yetkisizHtml();
      return;
    }

    // 2) Tüm profilleri Supabase RLS (admin_hepsini_gorur politikası) üzerinden çek
    const profRes = await Hesap.sbIstek('GET', '/rest/v1/profiller?select=*&order=guncelleme.desc', null, s.access_token);
    const uyeler = (profRes.ok && Array.isArray(profRes.data)) ? profRes.data.map(Hesap.profilNorm).filter(Boolean) : [];
    const rlsUyari = (uyeler.length <= 1) ? true : false;

    // 3) Açık ilanları yerel sql.js DB'den çek ve her kullanıcı için canlı hesapla
    const bugun = new Date().toISOString().slice(0, 10);
    const acikKadrolar = DB.q(`
      SELECT k.*, y.ad AS yad, y.tarih, y.bitis_tarih, y.ekleyen
      FROM kadro k
      JOIN yerlestirme y ON y.id = k.yerlestirme_id
      WHERE y.ekleyen IN ('bot', 'csb') AND y.bitis_tarih IS NOT NULL AND y.bitis_tarih >= ?
    `, [bugun]);

    const acikIlanSet = new Set();
    let acikKont = 0;
    for (const k of acikKadrolar) {
      acikIlanSet.add(k.yerlestirme_id);
      acikKont += Number(k.kontenjan || 0);
    }

    const bolumAd = {};
    for (const b of DB.q('SELECT kod, ad FROM bolum_sade')) {
      bolumAd[String(b.kod)] = String(b.ad);
    }

    let mailAcikUye = 0;
    for (const u of uyeler) {
      if (u.mail_bildirim) mailAcikUye++;
      const kodSet = Hesap.tumKodlar(u);
      const ilanSet = new Set();
      let kont = 0;
      for (const k of acikKadrolar) {
        if (Hesap.kadroUygunMu(u, k, kodSet)) {
          ilanSet.add(k.yerlestirme_id);
          kont += Number(k.kontenjan || 0);
        }
      }
      u._uygunIlan = ilanSet.size;
      u._uygunKont = kont;
    }

    const gh = ghAyarOku();
    const ghBagli = Boolean(gh.token);

    kok.innerHTML = `
      <div class="adm-ust">
        <div>
          <h1 style="margin:0 0 4px">⚙️ AtamaLab Yönetim Paneli</h1>
          <p class="silik" style="margin:0">Canlı GitHub Pages yönetim merkezi · Supabase RLS + GitHub Actions korumalı.</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span class="adm-rozet">🛡️ Yönetici: ${esc(Hesap.ADMIN_EMAIL)}</span>
          <span class="adm-durum-${ghBagli ? 'on' : 'off'}">${ghBagli ? '● GitHub Actions Bağlı' : '○ GitHub Token Girilmedi'}</span>
        </div>
      </div>

      ${rlsUyari ? `
        <div class="bilgi-notu" style="margin-bottom:14px">
          <span class="bilgi-ikon">i</span>
          <div>Şu an yalnızca kendi profilin görünüyorsa, Supabase SQL Editor'de şu tek satırlık admin RLS politikasını çalıştır:<br>
          <code style="font-size:12px">create policy "admin_hepsini_gorur" on public.profiller for select to authenticated using (lower(auth.jwt() ->> 'email') = 'burakcyln20@gmail.com');</code></div>
        </div>
      ` : ''}

      <section class="adm-kpi">
        <div class="k">
          <div class="etik">Kayıtlı Kullanıcı</div>
          <div class="val">${sayi(uyeler.length)}</div>
          <div class="alt">Supabase <code>public.profiller</code></div>
        </div>
        <div class="k">
          <div class="etik">E-posta Bildirimi Açık</div>
          <div class="val" style="color:#10b981">${sayi(mailAcikUye)}</div>
          <div class="alt">Toplam üyenin %${uyeler.length ? Math.round(mailAcikUye * 100 / uyeler.length) : 0}'i</div>
        </div>
        <div class="k">
          <div class="etik">Güncel Açık İlan</div>
          <div class="val" style="color:var(--ana)">${sayi(acikIlanSet.size)}</div>
          <div class="alt">Kariyer Kapısı + ÇŞB Yerel</div>
        </div>
        <div class="k">
          <div class="etik">Açık Kontenjan</div>
          <div class="val">${sayi(acikKont)}</div>
          <div class="alt">${sayi(acikKadrolar.length)} aktif kadro satırı</div>
        </div>
      </section>

      <div class="adm-grid">
        <section class="kart">
          <details id="admGhDetay" ${ghBagli ? '' : 'open'}>
            <summary style="cursor:pointer;font-weight:700;font-size:15px">🔑 GitHub Actions Bağlantısı (Yalnızca Bu Tarayıcıda Saklanır)</summary>
            <p class="silik" style="font-size:12px;margin:8px 0 12px">GitHub'dan (Settings → Developer settings → Fine-grained tokens) sadece bu repo için <b>Actions: Read and write</b> yetkili bir token oluşturup buraya yapıştır; token asla koda yazılmaz, sadece senin tarayıcında kalır.</p>
            <div class="adm-form">
              <div class="adm-form-satir">
                <div>
                  <label>GitHub Repo (kullanıcı/repo)</label>
                  <input type="text" id="ghRepo" value="${esc(gh.repo)}" placeholder="waifstorm/waifstorm.github.io">
                </div>
                <div>
                  <label>Workflow Dosyası</label>
                  <input type="text" id="ghWf" value="${esc(gh.workflow)}" placeholder="kariyer_tara.yml">
                </div>
              </div>
              <div class="adm-form-satir">
                <div>
                  <label>Branch</label>
                  <input type="text" id="ghBranch" value="${esc(gh.branch)}" placeholder="main">
                </div>
                <div>
                  <label>GitHub Fine-Grained Token (PAT)</label>
                  <input type="password" id="ghToken" value="${esc(gh.token)}" placeholder="github_pat_...">
                </div>
              </div>
              <button type="button" class="adm-btn adm-btn-ana" id="ghKaydetBtn">💾 Tarayıcıya Kaydet</button>
              <span id="ghKayitBilgi" class="silik" style="margin-left:10px;font-size:12px"></span>
            </div>
          </details>
        </section>

        <section class="kart">
          <h2 style="margin:0 0 4px;font-size:17px">🚀 Hızlı İşlemler & Otomasyon</h2>
          <p class="silik" style="margin:0;font-size:13px">GitHub Actions üzerinden botları çalıştırabilir, tüm üyelere uygun ilan maili atabilir veya Telegram'ı test edebilirsin.</p>
          <div class="adm-eylemler">
            <button type="button" class="adm-btn" data-adm-islem="tara_kk">🔄 Kariyer Kapısı Tara</button>
            <button type="button" class="adm-btn" data-adm-islem="tara_csb">🏛️ ÇŞB Yerel Yönetimler Tara</button>
            <button type="button" class="adm-btn adm-btn-ana" data-adm-islem="uygun_mail_hepsi" data-onay="Bildirimi açık TÜM üyelere şu an açık uygun ilanların maili gönderilsin mi?">📧 Tüm Üyelere Uygun İlan Maili At</button>
            <button type="button" class="adm-btn" data-adm-islem="telegram_test">💬 Telegram Test Mesajı</button>
          </div>
          <div id="admGenelSonuc" class="adm-sonuc"></div>
        </section>

        <section class="kart">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">
            <div>
              <h2 style="margin:0 0 2px;font-size:17px">👥 Kayıtlı Kullanıcılar (${sayi(uyeler.length)})</h2>
              <p class="silik" style="margin:0;font-size:13px">Her üyenin profiline uyan güncel açık ilan sayısı canlı hesaplanır.</p>
            </div>
            <input type="search" id="uyeAra" placeholder="İsim, e-posta, düzey veya bölüm ara..." style="padding:8px 12px;border-radius:10px;border:1px solid var(--cizgi);background:var(--arka);color:var(--yazi);min-width:250px;font-size:13px">
          </div>
          <div class="tablo-sar">
            <table class="tablo" id="uyeTablo">
              <thead>
                <tr>
                  <th>Kullanıcı</th>
                  <th>Düzey & KPSS</th>
                  <th>Kişisel</th>
                  <th>Bölüm & Belgeler</th>
                  <th>Mail</th>
                  <th>Uygun Açık İlan</th>
                  <th>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                ${uyeler.length === 0 ? `<tr><td colspan="7" class="silik" style="text-align:center;padding:22px">Kayıtlı kullanıcı bulunamadı.</td></tr>` : uyeler.map(u => {
                  const adSoyad = ((u.ad || '') + ' ' + (u.soyad || '')).trim();
                  const email = String(u.email || '');
                  const D = DUZEYLER[u.duzey] || { ad: u.duzey, puan: '' };
                  const yas = Hesap.yasHesapla(u.dogum_tarihi);
                  const bolumEtiket = (u.bolumler || []).map(bk => {
                    const yil = u.bolum_tecrube?.[bk] || 0;
                    return bk + ' ' + (bolumAd[bk] || '') + (yil > 0 ? ` (${yil}y)` : '');
                  });
                  const belgeSay = (u.ehliyetler?.length || 0) + (u.srcler?.length || 0) + (u.sertifikalar?.length || 0) + (u.guvenlik !== 'yok' ? 1 : 0);
                  const ara = (adSoyad + ' ' + email + ' ' + D.ad + ' ' + bolumEtiket.join(' ')).toLowerCase();
                  return `<tr data-ara="${esc(ara)}">
                    <td>
                      <div style="font-weight:700">${esc(adSoyad || '—')}${email.toLowerCase() === Hesap.ADMIN_EMAIL ? ' <span class="rozet rozet-ok" style="font-size:10px">Admin</span>' : ''}</div>
                      <div class="silik" style="font-size:12px">${esc(email)}</div>
                    </td>
                    <td>
                      <div><b>${esc(D.ad)}</b> <span class="silik" style="font-size:12px">(${esc(D.puan)})</span></div>
                      <div style="font-family:'JetBrains Mono',monospace;font-size:13px;color:var(--ana)">${u.kpss_puan != null ? Number(u.kpss_puan).toFixed(2).replace('.', ',') : '—'}</div>
                    </td>
                    <td style="font-size:12px">
                      <div>${u.cinsiyet === 'kadin' ? '👩 Kadın' : '👨 Erkek'}${yas != null ? ` · ${yas} yaş` : ''}</div>
                      <div class="silik">Genel tecrübe: ${u.tecrube_yil || 0} yıl</div>
                    </td>
                    <td style="font-size:12px;max-width:260px">
                      <div>${bolumEtiket.length ? esc(bolumEtiket.slice(0, 2).join(', ')) + (bolumEtiket.length > 2 ? ' +' + (bolumEtiket.length - 2) : '') : '<span class="silik">Bölüm seçilmedi</span>'}</div>
                      <div class="silik">${belgeSay} belge/sertifika${u.guvenlik !== 'yok' ? ' · ÖGG (' + esc(u.guvenlik) + ')' : ''}</div>
                    </td>
                    <td><span class="adm-durum-${u.mail_bildirim ? 'on' : 'off'}">${u.mail_bildirim ? 'Açık' : 'Kapalı'}</span></td>
                    <td>
                      <div style="font-weight:800;font-size:15px;color:${u._uygunIlan > 0 ? '#10b981' : 'var(--silik)'}">${sayi(u._uygunIlan)} ilan</div>
                      <div class="silik" style="font-size:11px">${sayi(u._uygunKont)} kişi</div>
                    </td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button type="button" class="adm-btn adm-btn-kucuk" data-uygun-tek="${esc(email)}">🎯 Uygun İlan Maili</button>
                        <button type="button" class="adm-btn adm-btn-kucuk" data-ozel-sec="${esc(email)}">✉️ Özel Mail</button>
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="kart" id="ozelMailKarti">
          <h2 style="margin:0 0 4px;font-size:17px">✉️ Özel / Toplu E-posta Gönder</h2>
          <p class="silik" style="margin:0 0 14px;font-size:13px">Seçtiğiniz tek bir kullanıcıya veya bildirimi açık tüm üyelere AtamaLab HTML şablonuyla özel duyuru gönderin.</p>
          <form class="adm-form" id="admOzelForm">
            <div class="adm-form-satir">
              <div>
                <label for="ozelAlici">Alıcı</label>
                <select id="ozelAlici">
                  <option value="HEPSI">📢 Tüm Üyeler (Bildirimi Açık · ${mailAcikUye} kişi)</option>
                  ${uyeler.map(u => `<option value="${esc(u.email)}">${esc(((u.ad || '') + ' ' + (u.soyad || '')).trim() + ' <' + u.email + '>')}</option>`).join('')}
                  <option value="__DIGER__">✏️ Başka bir e-posta adresi gir...</option>
                </select>
                <input type="email" id="ozelAliciManuel" placeholder="ornek@gmail.com" style="display:none;margin-top:8px">
              </div>
              <div>
                <label for="ozelKonu">E-posta Konusu</label>
                <input type="text" id="ozelKonu" required placeholder="Örn: 🎯 AtamaLab Yeni İlanlar Yayında!">
              </div>
            </div>
            <div style="margin-bottom:12px">
              <label for="ozelMesaj">Mesaj İçeriği</label>
              <textarea id="ozelMesaj" required placeholder="Merhaba,&#10;&#10;AtamaLab sisteminde profilinize uygun yeni ilanlar yayınlandı..."></textarea>
            </div>
            <button type="submit" id="ozelGonderBtn" class="adm-btn adm-btn-ana">📨 E-postayı Gönder</button>
            <div id="admOzelSonuc" class="adm-sonuc"></div>
          </form>
        </section>
      </div>
    `;

    // Olay bağlamaları
    kok.querySelector('#ghKaydetBtn')?.addEventListener('click', () => {
      ghAyarYaz({
        repo: kok.querySelector('#ghRepo').value.trim() || 'waifstorm/waifstorm.github.io',
        workflow: kok.querySelector('#ghWf').value.trim() || 'kariyer_tara.yml',
        branch: kok.querySelector('#ghBranch').value.trim() || 'main',
        token: kok.querySelector('#ghToken').value.trim(),
      });
      const b = kok.querySelector('#ghKayitBilgi');
      if (b) b.textContent = '✅ Kaydedildi! Artık tüm butonlar aktif.';
    });

    kok.querySelector('#uyeAra')?.addEventListener('input', (e) => {
      const q = (e.target.value || '').toLowerCase().trim();
      kok.querySelectorAll('#uyeTablo tbody tr[data-ara]').forEach(tr => {
        tr.style.display = (!q || tr.dataset.ara.includes(q)) ? '' : 'none';
      });
    });

    kok.querySelectorAll('[data-adm-islem]').forEach(btn => {
      btn.addEventListener('click', () => {
        const onay = btn.dataset.onay;
        if (onay && !confirm(onay)) return;
        ghTetikle(btn.dataset.admIslem, {}, btn, 'admGenelSonuc');
      });
    });

    kok.querySelectorAll('[data-uygun-tek]').forEach(btn => {
      btn.addEventListener('click', () => {
        ghTetikle('uygun_mail_tek', { alici: btn.dataset.uygunTek }, btn, 'admGenelSonuc');
      });
    });

    const aliciSel = kok.querySelector('#ozelAlici');
    const aliciMan = kok.querySelector('#ozelAliciManuel');
    aliciSel?.addEventListener('change', () => {
      aliciMan.style.display = aliciSel.value === '__DIGER__' ? 'block' : 'none';
      if (aliciSel.value === '__DIGER__') aliciMan.focus();
    });

    kok.querySelectorAll('[data-ozel-sec]').forEach(btn => {
      btn.addEventListener('click', () => {
        const em = btn.dataset.ozelSec;
        aliciSel.value = em;
        aliciMan.style.display = 'none';
        const konu = kok.querySelector('#ozelKonu');
        if (!konu.value.trim()) konu.value = 'AtamaLab Bilgilendirme';
        kok.querySelector('#ozelMailKarti')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => kok.querySelector('#ozelMesaj')?.focus(), 300);
      });
    });

    kok.querySelector('#admOzelForm')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      let alici = aliciSel.value;
      if (alici === '__DIGER__') alici = aliciMan.value.trim();
      const konu = kok.querySelector('#ozelKonu').value.trim();
      const mesaj = kok.querySelector('#ozelMesaj').value.trim();
      if (!alici || !konu || !mesaj) return;
      if (alici === 'HEPSI' && !confirm('Bu özel e-posta bildirimi açık TÜM üyelere gönderilecek. Onaylıyor musunuz?')) return;
      ghTetikle('ozel_mail', { alici, konu, mesaj }, kok.querySelector('#ozelGonderBtn'), 'admOzelSonuc');
    });
  }

  return { render, bind };
})();
