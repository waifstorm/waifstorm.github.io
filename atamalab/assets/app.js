/* SPA Hash Router & Uygulama Başlatıcı */
(() => {
  const appEl = document.getElementById('app');

  function parseHash() {
    const raw = (location.hash || '#/').replace(/^#\/?/, '');
    // Destek: #/bolum?nitelik=3047#detay-liste
    const hashIdx = raw.indexOf('#');
    const pathAndQuery = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    const anchor = hashIdx >= 0 ? raw.slice(hashIdx + 1) : '';
    const qIdx = pathAndQuery.indexOf('?');
    const route = (qIdx >= 0 ? pathAndQuery.slice(0, qIdx) : pathAndQuery).replace(/\/+$/, '');
    const params = new URLSearchParams(qIdx >= 0 ? pathAndQuery.slice(qIdx + 1) : '');
    return { route, params, anchor };
  }

  function setActiveNav(navKey) {
    document.querySelectorAll('#anaNav a[data-route]').forEach(a => {
      a.classList.toggle('aktif', a.dataset.route === navKey);
    });
    document.body.classList.remove('menu-acik');
  }

  function render() {
    const { route, params, anchor } = parseHash();
    const handler = Pages[route]
      || (route === 'hesap' ? Hesap.renderHesap
        : (route === 'bana-uygun' ? Hesap.renderBanaUygun
          : (route === 'admin' && typeof Admin !== 'undefined' ? Admin.render : Pages[''])));
    try {
      const res = handler(params);
      document.title = `${res.title} · AtamaLab`;
      setActiveNav(res.nav);
      appEl.innerHTML = res.html;
      bindPageWidgets(appEl);
      if (typeof Hesap !== 'undefined') Hesap.bindWidgets(appEl);
      if (route === 'admin' && typeof Admin !== 'undefined') Admin.bind(appEl);
      if (anchor) {
        const target = document.getElementById(anchor);
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      } else {
        window.scrollTo(0, 0);
      }
    } catch (err) {
      console.error('Sayfa hatası:', err);
      appEl.innerHTML = `<div class="uyari"><b>Bir hata oluştu:</b> ${esc(err.message || String(err))}</div>`;
    }
  }

  async function boot() {
    initGlobalTooltips();
    const baslikEl = document.getElementById('yukleniyorBaslik');
    const cubukEl = document.getElementById('yukleniyorCubuk');

    try {
      await DB.init((pct, msg) => {
        if (cubukEl) cubukEl.style.width = pct + '%';
        if (baslikEl && msg) baslikEl.textContent = msg;
      });
      if (typeof Hesap !== 'undefined') await Hesap.oturumTazele();
      window.addEventListener('hashchange', render);
      render();
    } catch (err) {
      console.error('DB başlatma hatası:', err);
      appEl.innerHTML = `<div class="uyari">
        <b>Veritabanı yüklenemedi:</b> ${esc(err.message || String(err))}<br>
        <small>Not: Tarayıcı güvenliği gereği bu siteyi doğrudan <code>file://</code> olarak değil, GitHub Pages veya yerel bir HTTP sunucusu üzerinden açmalısınız.</small>
      </div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
