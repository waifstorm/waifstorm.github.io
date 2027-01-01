/* SQLite (sql.js WebAssembly) veritabanı yöneticisi + tarayıcı önbellekleme */
const DUZEYLER = {
  lisans:      { ad: 'Lisans',      puan: 'P3',  hane: '4', herhangi: '4001' },
  onlisans:    { ad: 'Ön Lisans',   puan: 'P93', hane: '3', herhangi: '3001' },
  ortaogretim: { ad: 'Ortaöğretim', puan: 'P94', hane: '2', herhangi: '2001' },
};

const DB = (() => {
  let db = null;
  let cachedYillar = null;
  const CACHE_NAME = 'kpss-db-cache-20270101-0542';
  const DB_URL = 'data/kpss.sqlite.gz';

  async function decompressIfGzip(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    // Gzip magic bytes: 1f 8b
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('Tarayıcınız DecompressionStream API desteklemiyor. Lütfen güncel bir tarayıcı kullanın.');
      }
      const ds = new DecompressionStream('gzip');
      const stream = new Response(bytes).body.pipeThrough(ds);
      const decompressed = await new Response(stream).arrayBuffer();
      return new Uint8Array(decompressed);
    }
    return bytes;
  }

  async function fetchDbBuffer(onProgress) {
    // Önce eski önbellekleri temizle, sonra güncel Cache Storage kontrol et
    if ('caches' in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k.startsWith('kpss-db-cache-') && k !== CACHE_NAME).map(k => caches.delete(k)));
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(DB_URL);
        if (cached) {
          if (onProgress) onProgress(70, 'Önbellekten yükleniyor…');
          return await cached.arrayBuffer();
        }
      } catch (e) { /* ignore cache errors */ }
    }

    if (onProgress) onProgress(15, 'Veritabanı indiriliyor…');
    const resp = await fetch(DB_URL);
    if (!resp.ok) throw new Error('Veritabanı dosyası yüklenemedi (HTTP ' + resp.status + ')');

    const total = parseInt(resp.headers.get('Content-Length') || '0', 10);
    let buf;
    if (resp.body && total > 0 && onProgress) {
      const reader = resp.body.getReader();
      const chunks = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        const pct = Math.min(75, 15 + Math.round((loaded / total) * 60));
        onProgress(pct, `Veritabanı indiriliyor… (${(loaded / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB)`);
      }
      const merged = new Uint8Array(loaded);
      let pos = 0;
      for (const c of chunks) { merged.set(c, pos); pos += c.length; }
      buf = merged.buffer;
    } else {
      buf = await resp.arrayBuffer();
    }

    // Cache'e kaydet (sonraki açılışlar anında olsun)
    if ('caches' in window) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(DB_URL, new Response(buf.slice(0), {
          headers: { 'Content-Type': 'application/octet-stream' }
        }));
      } catch (e) { /* ignore quota errors */ }
    }
    return buf;
  }

  async function init(onProgress) {
    if (db) return db;
    if (onProgress) onProgress(8, 'SQLite motoru başlatılıyor…');
    const [SQL, rawBuf] = await Promise.all([
      initSqlJs({ locateFile: f => 'vendor/' + f }),
      fetchDbBuffer(onProgress),
    ]);
    if (onProgress) onProgress(82, 'Veritabanı açılıyor…');
    const uint8 = await decompressIfGzip(rawBuf);
    if (onProgress) onProgress(95, 'Hazırlanıyor…');
    db = new SQL.Database(uint8);
    if (onProgress) onProgress(100, 'Hazır!');
    return db;
  }

  function normParams(params) {
    return params.map(v => (v === undefined ? null : (typeof v === 'boolean' ? (v ? 1 : 0) : v)));
  }

  function q(sql, params = []) {
    const stmt = db.prepare(sql);
    try {
      if (params.length) stmt.bind(normParams(params));
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  }

  function q1(sql, params = []) {
    const stmt = db.prepare(sql);
    try {
      if (params.length) stmt.bind(normParams(params));
      if (stmt.step()) return stmt.get()[0];
      return null;
    } finally {
      stmt.free();
    }
  }

  function getYillar() {
    if (!cachedYillar) {
      cachedYillar = q('SELECT DISTINCT yil FROM yerlestirme ORDER BY yil DESC').map(r => Number(r.yil));
    }
    return cachedYillar;
  }

  function nitelikAciklamalari(kodlar) {
    const uniq = [...new Set(kodlar.filter(Boolean))];
    if (!uniq.length) return {};
    const out = {};
    // SQLite max variable limit güvenliği için 500'erli parçalar
    for (let i = 0; i < uniq.length; i += 500) {
      const slice = uniq.slice(i, i + 500);
      const placeholders = slice.map(() => '?').join(',');
      for (const r of q(`SELECT kod, aciklama FROM nitelik_genel WHERE kod IN (${placeholders})`, slice)) {
        out[r.kod] = r.aciklama;
      }
    }
    return out;
  }

  /** api.php karşılığı — tarayıcı içinde anlık arama */
  function apiSearch({ tur = 'hepsi', duzey = '', q: ham = '' }) {
    const f = fold(ham);
    if (!f) return [];
    const sonuc = [];
    const kelimeler = f.split(' ').filter(Boolean);
    const makeLike = (kol) => ({
      w: kelimeler.map(() => `${kol} LIKE ?`).join(' AND '),
      p: kelimeler.map(k => `%${k}%`),
    });

    if (tur === 'program' || tur === 'hepsi') {
      const { w, p } = makeLike('ara');
      let sql = `SELECT duzey, kod, MIN(ad) AS ad FROM program WHERE ${w}`;
      if (DUZEYLER[duzey]) { sql += ' AND duzey = ?'; p.push(duzey); }
      sql += ' GROUP BY duzey, kod ORDER BY (kod = ?) DESC, (ara LIKE ?) DESC, LENGTH(ad) LIMIT 15';
      p.push(ham, f + '%');
      for (const r of q(sql, p)) {
        sonuc.push({
          tur: 'program', kod: r.kod, ad: r.ad, duzey: r.duzey,
          duzey_ad: DUZEYLER[r.duzey] ? DUZEYLER[r.duzey].ad : r.duzey,
        });
      }
    }

    if (tur === 'nitelik' || tur === 'hepsi') {
      const { w, p } = makeLike('ara');
      let sql = `SELECT kod, duzey, aciklama FROM nitelik_genel WHERE ${w}`;
      if (DUZEYLER[duzey]) { sql += " AND (duzey = ? OR duzey = 'ozel')"; p.push(duzey); }
      sql += " ORDER BY (kod = ?) DESC, (duzey = 'ozel'), (ara LIKE ?) DESC, kod LIMIT 20";
      p.push(ham, f + '%');
      for (const r of q(sql, p)) {
        sonuc.push({
          tur: 'nitelik', kod: r.kod, ad: r.aciklama, duzey: r.duzey,
          duzey_ad: DUZEYLER[r.duzey] ? DUZEYLER[r.duzey].ad : 'Özel koşul',
        });
      }
    }

    if (tur === 'bolum_nitelik') {
      const hane = DUZEYLER[duzey] ? DUZEYLER[duzey].hane : '';
      const rows = q(
        `SELECT na.nitelik_kod AS kod, COUNT(DISTINCT na.yerlestirme_id) AS n, ng.aciklama
         FROM nitelik_alan na LEFT JOIN nitelik_genel ng ON ng.kod = na.nitelik_kod
         WHERE na.alan_kod = ? AND substr(na.nitelik_kod,1,1) = ?
         GROUP BY na.nitelik_kod ORDER BY n DESC, na.nitelik_kod`,
        [ham, hane]
      );
      for (const r of rows) sonuc.push({ kod: r.kod, ad: r.aciklama, n: Number(r.n) });
    }

    return sonuc;
  }

  return { init, q, q1, getYillar, nitelikAciklamalari, apiSearch };
})();
