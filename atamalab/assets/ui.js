/* Yardımcı fonksiyonlar, SVG grafikler, otomatik tamamlama, çipler, tema ve ipucu balonları */

function temaSenk() {
  const t = document.documentElement.dataset.tema || 'acik';
  const p = document.documentElement.dataset.palet || 'kizil';
  document.querySelectorAll('[data-palet-sec]').forEach(b => b.classList.toggle('aktif', b.dataset.paletSec === p));
  document.querySelectorAll('[data-tema-sec]').forEach(b => b.classList.toggle('aktif', b.dataset.temaSec === t));
}
function temaDegistir() {
  temaSec(document.documentElement.dataset.tema === 'koyu' ? 'acik' : 'koyu');
}
function temaSec(t) {
  document.documentElement.dataset.tema = t;
  try { localStorage.setItem('tema', t); } catch (e) {}
  temaSenk();
}
function paletSec(p) {
  document.documentElement.dataset.palet = p;
  try { localStorage.setItem('palet', p); } catch (e) {}
  temaSenk();
}
function paletAcKapat(e) {
  if (e) e.stopPropagation();
  const panel = document.getElementById('paletPanel');
  if (!panel) return;
  temaSenk();
  panel.classList.toggle('acik');
}
document.addEventListener('click', e => {
  const panel = document.getElementById('paletPanel');
  if (panel && panel.classList.contains('acik') && !e.target.closest('.tema-arac')) panel.classList.remove('acik');
});

function trFold(s) {
  const m = {
    'İ': 'i', 'I': 'i', 'ı': 'i', 'Ş': 's', 'ş': 's', 'Ğ': 'g', 'ğ': 'g',
    'Ü': 'u', 'ü': 'u', 'Ö': 'o', 'ö': 'o', 'Ç': 'c', 'ç': 'c',
    'Â': 'a', 'â': 'a', 'Î': 'i', 'î': 'i', 'Û': 'u', 'û': 'u',
  };
  return String(s || '').replace(/[İIıŞşĞğÜüÖöÇçÂâÎîÛû]/g, c => m[c]).toLowerCase();
}

/** Veritabanındaki "ara" sütunuyla aynı normalizasyon */
function fold(s) {
  return trFold(s).replace(/[^a-z0-9]+/g, ' ').trim();
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function strimwidth(s, max) {
  const str = String(s || '');
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

function fmtNum(val, decimals = 0) {
  if (val == null || Number.isNaN(Number(val))) return '—';
  return Number(val).toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function puan(p) {
  return p == null || p === '' ? '—' : fmtNum(p, 3);
}

function sayi(n) {
  return n == null || n === '' ? '—' : fmtNum(Math.round(Number(n)), 0);
}

const KAYNAKLAR = {
  hepsi:   'Tümü (ÖSYM + Açıktan)',
  osym:    'ÖSYM (Merkezi)',
  aciktan: 'Açıktan (Kariyer Kapısı)',
};

function kaynakAl(params, vars = 'hepsi') {
  const k = (params.get('kaynak') || vars).trim();
  return KAYNAKLAR[k] ? k : vars;
}

function kaynakSql(kaynak, alias = 'y') {
  if (kaynak === 'osym') return `${alias}.kaynak = 'osym'`;
  if (kaynak === 'aciktan') return `${alias}.kaynak = 'aciktan'`;
  return '1=1';
}

function kaynakSecici(kaynak, auto = true) {
  const attr = auto ? ' data-auto-submit' : '';
  return '<div class="sekmeler kaynak-sekmeler">' + Object.entries(KAYNAKLAR).map(([k, ad]) => {
    const cls = k === 'aciktan' ? ' class="kaynak-aciktan"' : '';
    return `<label${cls}><input type="radio" name="kaynak" value="${k}"${k === kaynak ? ' checked' : ''}${attr}><span>${esc(ad)}</span></label>`;
  }).join('') + '</div>';
}

function yerlestirmeAdi(r) {
  if ((r.kaynak || 'osym') === 'aciktan') {
    const t = r.tarih ? `${String(r.tarih).slice(8, 10)}.${String(r.tarih).slice(5, 7)}.${String(r.tarih).slice(0, 4)}` : String(r.yil);
    return `AÇIKTAN · ${t}`;
  }
  return `KPSS-${r.yil}/${r.no}`;
}

function yerlestirmeEtiket(r) {
  const cls = (r.kaynak || 'osym') === 'aciktan' ? 'etiket etiket-aciktan' : 'etiket';
  return `<span class="${cls}">${esc(yerlestirmeAdi(r))}</span>`;
}

function tarihTrKisa(iso) {
  const s = String(iso || '');
  return s.length >= 10 ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '—';
}

function basvuruDurumRozet(r) {
  let out = '';
  const bitis = r.bitis_tarih ? String(r.bitis_tarih).slice(0, 10) : '';
  if (bitis) {
    const bugun = new Date().toISOString().slice(0, 10);
    if (bitis >= bugun) {
      out += ` <span class="durum-rozet durum-acik">● Başvuru Açık · Son: ${esc(tarihTrKisa(bitis))}</span>`;
    } else {
      out += ` <span class="durum-rozet durum-bitti">⏹ Başvuru Bitti (${esc(tarihTrKisa(bitis))})</span>`;
    }
  } else if ((r.kaynak || 'osym') === 'osym') {
    const sonucVar = Number(r.yerlesen || 0) > 0 || r.taban != null || r.min != null;
    if (sonucVar) {
      out += ' <span class="durum-rozet durum-bitti">⏹ Başvuru Bitti · Sonuçlandı</span>';
    } else {
      out += ' <span class="durum-rozet durum-acik">⏳ Kılavuz Yayında · Sonuç Bekleniyor</span>';
    }
  }
  if ((r.ekleyen || 'manuel') === 'bot') {
    out += ' <span class="durum-rozet durum-bot" data-tip="Otomatik Kariyer Kapısı tarama botu tarafından eklendi">Bot</span>';
  } else if ((r.ekleyen || 'manuel') === 'csb') {
    out += ' <span class="durum-rozet durum-csb" data-tip="ÇŞB Yerel Yönetimler (yerelyonetimler.csb.gov.tr) belediye ilanından eklendi">Yerel Yönetimler ÇŞB</span>';
  }
  return out;
}

function aciktanBilgiNotu(kaynak, puanSayfasi = false) {
  if (kaynak === 'osym') return '';
  let metin;
  if (kaynak === 'aciktan') {
    metin = 'Kariyer Kapısı (<b>açıktan</b>) alımlarının yerleşen ve taban/tavan puan sonuçları merkezi olarak yayımlanmadığı için puan ve yerleşen sütunları boş (<b>—</b>) görünür; yalnızca <b>kontenjan, kadro, kurum, il ve nitelik</b> verileri gösterilir.';
  } else if (puanSayfasi) {
    metin = 'Taban/tavan puanlar ve yerleşen sayıları yalnızca <b>ÖSYM merkezi yerleştirmelerine</b> aittir. Kariyer Kapısı (<b>açıktan</b>) alımlarının taban puan sonuçları bilinmediği için puana göre elenmeden nitelik eşleşmesiyle listelenir.';
  } else {
    metin = 'Taban/tavan puanlar, grafikler ve yerleşen sayıları yalnızca <b>ÖSYM merkezi yerleştirmelerine</b> aittir. Kariyer Kapısı (<b>açıktan</b>) alımlarının sonuçları bilinmediği için puan ortalamalarına dahil edilmez; <b>kontenjan ve kadro</b> sayılarına dahildir.';
  }
  return `<div class="bilgi-notu"><span class="bilgi-ikon" aria-hidden="true">i</span><div>${metin}</div></div>`;
}

function kisaBolum(a) {
  return String(a || '')
    .replace(/\s*(?:önlisans|lisans)\s+program(?:ı|ları)(?:nın birinden|ndan)\s+mezun\s+olmak\.?$/iu, '')
    .replace(/^[\s.]+|[\s.]+$/g, '');
}

function kodlarAl(str) {
  const m = String(str || '').match(/\d{4}/g) || [];
  return [...new Set(m)];
}

function hashUrl(route, params = {}, anchor = '') {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== '' && v != null && !(Array.isArray(v) && !v.length)) {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return '#/' + route + (qs ? '?' + qs : '') + (anchor ? '#' + anchor : '');
}

function kodRozetleri(kodlarStr, aciklama = {}, vurgula = []) {
  const vSet = new Set(vurgula);
  return String(kodlarStr || '').trim().split(/\s+/).filter(Boolean).map(k => {
    const c = vSet.has(k) ? ' rozet-ok' : '';
    const ack = aciklama[k] || 'Açıklama bulunamadı';
    return `<span class="rozet${c}" data-tip="${esc(k + ' — ' + ack)}">${esc(k)}</span>`;
  }).join('');
}

function ort(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
}

function medyan(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[Math.floor(n / 2)] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** Yıllara göre SVG çizgi grafiği */
function svgGrafik(serilerObj, birim = '', ondalik = 3) {
  const seriler = Array.isArray(serilerObj) ? serilerObj : Object.values(serilerObj);
  const yilSet = new Set();
  const tum = [];
  for (const s of seriler) {
    for (const [y, v] of Object.entries(s.veri || {})) {
      if (v == null) continue;
      yilSet.add(Number(y));
      tum.push(Number(v));
    }
  }
  if (!tum.length) return '';
  const yillar = [...yilSet].sort((a, b) => a - b);
  let min = Math.min(...tum), max = Math.max(...tum);
  if (max - min < 1) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12;
  min = ondalik === 0 ? Math.max(0, min - pad) : min - pad;
  max += pad;

  const W = 720, H = 260, L = 56, R = 16, T = 16, B = 34;
  const n = yillar.length;
  const x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1));
  const y = v => T + (max - v) / (max - min) * (H - T - B);

  let svg = `<svg viewBox="0 0 ${W} ${H}" class="grafik" role="img">`;
  for (let k = 0; k <= 4; k++) {
    const v = min + (max - min) * k / 4;
    const yy = y(v).toFixed(1);
    svg += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="g-izgara"/>`;
    svg += `<text x="${L - 6}" y="${Number(yy) + 4}" class="g-eksen" text-anchor="end">${fmtNum(v, ondalik === 0 ? 0 : 1)}</text>`;
  }
  yillar.forEach((yl, i) => {
    svg += `<text x="${x(i).toFixed(1)}" y="${H - 10}" class="g-eksen" text-anchor="middle">${yl}</text>`;
  });
  seriler.forEach((s, si) => {
    const c = si % 6;
    const pts = [];
    yillar.forEach((yl, i) => {
      const val = s.veri[yl];
      if (val == null) return;
      pts.push([x(i).toFixed(1), y(val).toFixed(1), val, yl]);
    });
    if (!pts.length) return;
    const d = 'M' + pts.map(p => `${p[0]},${p[1]}`).join(' L');
    svg += `<path d="${d}" class="g-cizgi g-s${c}"/>`;
    for (const p of pts) {
      svg += `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" class="g-nokta g-s${c}"><title>${esc(s.ad)} ${p[3]}: ${fmtNum(p[2], ondalik)}${esc(birim)}</title></circle>`;
    }
  });
  svg += '</svg><div class="g-lejant">';
  seriler.forEach((s, si) => {
    svg += `<span><i class="g-s${si % 6}"></i>${esc(s.ad)}</span>`;
  });
  return svg + '</div>';
}

/** Halka (donut) pasta grafiği */
function svgPasta(dilimler, boyut = 180, altEtiket = 'kadro') {
  const toplam = dilimler.reduce((a, d) => a + d.deger, 0);
  if (toplam <= 0) return '<div class="silik" style="padding:20px 0;text-align:center;">Veri yok</div>';
  const r = 40, c = 2 * Math.PI * r;
  let ofset = 0;
  let svg = `<svg viewBox="0 0 110 110" width="${boyut}" height="${boyut}" class="pasta-svg" role="img">`;
  for (const d of dilimler) {
    if (d.deger <= 0) continue;
    const oran = d.deger / toplam;
    const uz = oran * c;
    const yuzde = fmtNum(oran * 100, 1);
    svg += `<circle cx="55" cy="55" r="${r}" fill="none" stroke="${esc(d.renk)}" stroke-width="18"`
      + ` stroke-dasharray="${uz.toFixed(2)} ${(c - uz).toFixed(2)}"`
      + ` stroke-dashoffset="${(-ofset).toFixed(2)}" transform="rotate(-90 55 55)">`
      + `<title>${esc(d.ad)}: ${sayi(d.deger)} ${esc(altEtiket)} (%${yuzde})</title></circle>`;
    ofset += uz;
  }
  svg += `<text x="55" y="53" text-anchor="middle" class="pasta-sayi">${sayi(toplam)}</text>`;
  svg += `<text x="55" y="66" text-anchor="middle" class="pasta-alt">${esc(altEtiket)}</text></svg>`;
  return svg;
}

/** Yazılan kelimeleri önerilerde kalın göster (Türkçe karakterlere duyarsız) */
function vurgula(metin, sorgu) {
  const kelimeler = trFold(sorgu).split(/[^a-z0-9]+/).filter(Boolean);
  if (!kelimeler.length) return esc(metin);
  const f = trFold(metin), isaret = new Array(metin.length).fill(false);
  kelimeler.forEach(k => {
    let i = f.indexOf(k);
    while (i !== -1) {
      for (let j = i; j < i + k.length; j++) isaret[j] = true;
      i = f.indexOf(k, i + k.length);
    }
  });
  let out = '', acik = false;
  for (let i = 0; i < metin.length; i++) {
    if (isaret[i] && !acik) { out += '<mark>'; acik = true; }
    if (!isaret[i] && acik) { out += '</mark>'; acik = false; }
    out += esc(metin[i]);
  }
  return out + (acik ? '</mark>' : '');
}

/** Nitelik kodu çipleri yöneticisi */
const Cip = {
  kutu: null, gizli: null,
  init(root = document) {
    this.kutu = root.querySelector('#cipKutu');
    this.gizli = root.querySelector('#kodlar');
    if (!this.kutu) return;
    this.kutu.addEventListener('click', e => {
      if (e.target.tagName === 'BUTTON' && e.target.parentNode.classList.contains('cip')) {
        e.target.parentNode.remove();
        this.senk();
      }
    });
  },
  varMi(kod) {
    return !!(this.kutu && this.kutu.querySelector(`.cip[data-kod="${kod}"]`));
  },
  ekle(kod, ad) {
    if (!this.kutu || this.varMi(kod)) return;
    const s = document.createElement('span');
    s.className = 'cip';
    s.dataset.kod = kod;
    s.title = ad || '';
    const kisa = strimwidth(ad || '', 60);
    s.innerHTML = `${esc(kod)} <small>${esc(kisa)}</small><button type="button">×</button>`;
    this.kutu.insertBefore(s, this.kutu.querySelector('.cip-giris'));
    this.senk();
  },
  senk() {
    if (!this.kutu || !this.gizli) return;
    this.gizli.value = [...this.kutu.querySelectorAll('.cip')].map(c => c.dataset.kod).join(' ');
  },
};

/** Otomatik tamamlama bileşeni */
function initOtomatik(kap) {
  const input = kap.querySelector('input');
  const liste = kap.querySelector('.oneriler');
  const tur = kap.dataset.tur || 'nitelik';
  const hedef = kap.dataset.hedef || 'bolum';
  let zaman = null, secili = -1, veri = [], sonSorgu = '';

  function kapat() { liste.classList.remove('acik'); secili = -1; }
  function ciz() {
    if (!veri.length) {
      liste.innerHTML = '<li class="bos">Sonuç bulunamadı</li>';
      liste.classList.add('acik');
      return;
    }
    liste.innerHTML = veri.map((r, i) => {
      const turAd = r.tur === 'program'
        ? 'Bölüm · ' + r.duzey_ad
        : (r.duzey_ad === 'Özel koşul' ? 'Özel koşul' : 'Nitelik · ' + r.duzey_ad);
      return `<li data-i="${i}" class="${i === secili ? 'secili' : ''}">`
        + `<span class="kod">${vurgula(r.kod, sonSorgu)}</span>`
        + `<span class="ad">${vurgula(r.ad || '', sonSorgu)}</span>`
        + `<span class="tur">${esc(turAd)}</span></li>`;
    }).join('');
    liste.classList.add('acik');
  }
  function sec(r) {
    if (hedef === 'bolum') {
      location.hash = r.tur === 'program'
        ? hashUrl('bolum', { duzey: r.duzey, program: r.kod })
        : hashUrl('bolum', { nitelik: r.kod });
      return;
    }
    if (hedef === 'cip') {
      if (r.tur === 'program') {
        const kodlar = DB.apiSearch({ tur: 'bolum_nitelik', duzey: r.duzey, q: r.kod });
        if (!kodlar.length) {
          alert('Bu bölüm için nitelik kodu bulunamadı. Kodları elle ekleyebilirsin.');
          return;
        }
        kodlar.forEach(k => Cip.ekle(k.kod, k.ad));
      } else {
        Cip.ekle(r.kod, r.ad);
      }
      input.value = '';
      kapat();
      input.focus();
    }
  }
  function ara() {
    const q = input.value.trim();
    if (q.length < 2 && !/^\d/.test(q)) { kapat(); return; }
    sonSorgu = q;
    const d = DB.apiSearch({ tur, duzey: kap.dataset.duzey || '', q });
    veri = d;
    secili = d.length ? 0 : -1;
    ciz();
  }
  input.addEventListener('input', () => { clearTimeout(zaman); zaman = setTimeout(ara, 90); });
  input.addEventListener('focus', () => { if (veri.length && input.value.trim()) ciz(); });
  input.addEventListener('keydown', e => {
    if (!liste.classList.contains('acik')) return;
    if (e.key === 'ArrowDown') { secili = Math.min(veri.length - 1, secili + 1); ciz(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { secili = Math.max(0, secili - 1); ciz(); e.preventDefault(); }
    else if (e.key === 'Enter') { if (secili >= 0 && veri[secili]) { sec(veri[secili]); e.preventDefault(); } }
    else if (e.key === 'Escape') { kapat(); }
  });
  liste.addEventListener('mousedown', e => {
    const li = e.target.closest('li[data-i]');
    if (li) { e.preventDefault(); sec(veri[+li.dataset.i]); }
  });
  input.addEventListener('blur', () => setTimeout(kapat, 150));
  kap._ara = metin => { input.value = metin; input.focus(); ara(); };
}

/** Her sayfa render sonrası dinamik bileşenleri bağla */
function bindPageWidgets(root) {
  Cip.init(root);
  root.querySelectorAll('.otomatik').forEach(initOtomatik);

  // Ana sayfadaki popüler bağlantılar
  root.querySelectorAll('[data-ara]').forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      const kap = a.closest('.kart').querySelector('.otomatik');
      if (kap && kap._ara) kap._ara(a.dataset.ara);
    });
  });

  // Sayfa içi tablo filtresi
  root.querySelectorAll('.tablo-filtre').forEach(inp => {
    inp.addEventListener('input', () => {
      const kel = trFold(inp.value).split(/\s+/).filter(Boolean);
      root.querySelectorAll(inp.dataset.hedef).forEach(blok => {
        if (blok.tagName === 'TR') {
          const t = trFold(blok.textContent);
          blok.style.display = kel.every(k => t.includes(k)) ? '' : 'none';
          return;
        }
        let goster = 0;
        blok.querySelectorAll('tbody tr').forEach(tr => {
          const t = trFold(tr.textContent);
          const ok = kel.every(k => t.includes(k));
          tr.style.display = ok ? '' : 'none';
          if (ok) goster++;
        });
        blok.style.display = goster ? '' : 'none';
        if (kel.length && goster) blok.open = true;
      });
    });
  });

  // Tıklanabilir tablo satırları (rozet / link tıklamalarını engellemeden)
  root.querySelectorAll('tr[data-href]').forEach(tr => {
    tr.addEventListener('click', e => {
      if (e.target.closest('a, button')) return;
      location.hash = tr.dataset.href;
    });
  });

  // Form submit -> hash navigation
  root.querySelectorAll('form[data-route]').forEach(form => {
    const go = () => {
      Cip.senk();
      const fd = new FormData(form);
      const params = {};
      // Checkbox + hidden input çiftleri için FormData sırası: son değer kazanır (PHP gibi)
      for (const [k, v] of fd.entries()) {
        params[k] = typeof v === 'string' ? v.trim() : v;
      }
      location.hash = hashUrl(form.dataset.route, params);
    };
    form.addEventListener('submit', e => {
      e.preventDefault();
      go();
    });
    form.querySelectorAll('[data-auto-submit]').forEach(el => {
      el.addEventListener('change', go);
    });
  });
}

/** Global ipucu (tooltip) yöneticisi — tek sefer bağlanır */
function initGlobalTooltips() {
  const ipucu = document.createElement('div');
  ipucu.className = 'ipucu';
  document.body.appendChild(ipucu);
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-tip]');
    if (!el) return;
    ipucu.textContent = el.dataset.tip;
    ipucu.style.display = 'block';
    const r = el.getBoundingClientRect(), w = ipucu.offsetWidth, h = ipucu.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let top = r.top - h - 8;
    if (top < 8) top = r.bottom + 8;
    ipucu.style.left = left + 'px';
    ipucu.style.top = top + 'px';
  });
  document.addEventListener('mouseout', e => {
    if (e.target.closest('[data-tip]')) ipucu.style.display = 'none';
  });
}
