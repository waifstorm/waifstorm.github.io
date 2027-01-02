#!/usr/bin/env python3
"""
AtamaLab — Kariyer Kapısı Güncel İlan Tarama Botu
https://kariyerkapisi.gov.tr/isealim public API üzerinden aktif KPSS açıktan alım
ilanlarını tarar, veritabanına ekleyen='bot' etiketiyle izole şekilde ekler,
son başvuru tarihlerini kaydeder, atamalab/data/kpss.sqlite.gz dosyasını günceller
ve Telegram üzerinden özet rapor gönderir.

Kullanım:
  python kariyer_guncel_bot.py              # Tara + DB'ye ekle + Telegram gönder
  python kariyer_guncel_bot.py --rapor      # Sadece önizleme (DB ve Telegram yok)
  python kariyer_guncel_bot.py --json       # Manuel buton için JSON çıktı üret
  python kariyer_guncel_bot.py --sessiz     # Telegram göndermeden tara ve ekle
  python kariyer_guncel_bot.py --temizle    # Sadece ekleyen='bot' kayıtlarını sil
"""
import argparse
import gzip
import json
import os
import random
import re
import shutil
import sqlite3
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import requests

sys.stdout.reconfigure(encoding="utf-8")

KOK = Path(__file__).resolve().parent
DB_YOL = KOK / "site" / "data" / "kpss.sqlite"
GZ_YOL = KOK / "atamalab" / "data" / "kpss.sqlite.gz"
AYAR_YOL = KOK / "bot_ayar.json"
LOG_YOL = KOK / "bot_son_tarama.json"
PROXY_YOL = KOK / "tr_proxies.txt"

PROXY_KAYNAKLARI = [
    "https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=10000&country=TR&ssl=all&anonymity=all",
    "https://www.proxy-list.download/api/v1/get?type=https&country=TR",
    "https://www.proxy-list.download/api/v1/get?type=http&country=TR",
]
GEONODE_TR_URL = "https://proxylist.geonode.com/api/proxy-list?country=TR&limit=100&page=1&sort_by=lastChecked&sort_type=desc"

# Mevcut yüksek doğruluklu ayrıştırıcıyı kariyer_ekle.py'den al
sys.path.insert(0, str(KOK))
from kariyer_ekle import (
    UNVAN_YEDEK,
    bbcode_temizle,
    duzey_bul,
    fold,
    il_bul,
    nitelik_eslestir,
    nitelik_sozlugu_kur,
)

API_LISTE = "https://api.kariyerkapisi.gov.tr/api/ilan/SearchIlanPublic"
API_DETAY = "https://api.kariyerkapisi.gov.tr/api/altilan/GetAltIlanInfoByIlanIdPublic"

# Gereksiz / akademik / kariyer meslek sınavı ilanlarını ele
ATLA_TUR_BOT = (
    "merkezi yerlestirme",
    "gorevde yukselme",
    "unvan degisikligi",
    "yurt disi egitim",
    "yeterlik sinavi",
    "akademik",
    "isci",
    "staj",
)

ATLA_BASLIK_BOT = (
    "arastirma gorevlisi",
    "ogretim uyesi",
    "ogretim gorevlisi",
    "doktor ogretim",
    "profesor",
    "docent",
    "okutman",
    "mufettis yardimci",
    "mufettisligi",
    "mufettis",
    "giris sinavi",
    "yarisma sinavi",
    "yeterlik sinavi",
    "hakim",
    "savci",
    "kaymakam",
)

ATLA_UNVAN_BOT = (
    "arastirma gorevlisi",
    "ogretim uyesi",
    "ogretim gorevlisi",
    "doktor ogretim",
    "profesor",
    "docent",
    "okutman",
    "mufettis yardimci",
    "mufettis",
)


class TRProxyYoneticisi:
    """Sadece Kariyer Kapısı ve ÇŞB istekleri için çok kaynaklı otomatik TR HTTPS proxy yöneticisi."""

    def __init__(self, proxy_yol=PROXY_YOL, max_yenileme=8, bekleme_sn=6):
        self.proxy_yol = Path(proxy_yol)
        self.max_yenileme = max_yenileme
        self.bekleme_sn = bekleme_sn
        self.havuz = self._dosyadan_oku()
        self.aktif_proxy = None

    def _log(self, msg):
        print(f"[PROXY] {msg}", file=sys.stderr, flush=True)

    def _dosyadan_oku(self):
        if not self.proxy_yol.is_file():
            return []
        satirlar = [
            s.strip()
            for s in self.proxy_yol.read_text(encoding="utf-8").splitlines()
            if s.strip()
        ]
        random.shuffle(satirlar)
        return satirlar

    def _dosyaya_yaz(self, liste):
        self.proxy_yol.write_text("\n".join(liste) + ("\n" if liste else ""), encoding="utf-8")

    @staticmethod
    def _tek_test(proxy):
        p = {"http": f"http://{proxy}", "https": f"http://{proxy}"}
        try:
            r = requests.get("https://api.ipify.org", proxies=p, timeout=7)
            if r.status_code == 200 and r.text.strip():
                return proxy
        except requests.RequestException:
            pass
        return None

    def _kaynaklardan_topla(self):
        adaylar = set()
        for url in PROXY_KAYNAKLARI:
            try:
                r = requests.get(url, timeout=10)
                if r.status_code == 200:
                    for line in r.text.splitlines():
                        line = line.strip()
                        if re.match(r"^\d{1,3}(?:\.\d{1,3}){3}:\d{2,5}$", line):
                            adaylar.add(line)
            except requests.RequestException:
                pass

        # GeoNode JSON kaynağı
        try:
            r = requests.get(GEONODE_TR_URL, timeout=10)
            if r.status_code == 200:
                for item in r.json().get("data", []):
                    ip = item.get("ip")
                    port = item.get("port")
                    protos = [p.lower() for p in (item.get("protocols") or [])]
                    if ip and port and any(p in ("http", "https") for p in protos):
                        adaylar.add(f"{ip}:{port}")
        except Exception:
            pass

        return list(adaylar)

    def yenile(self):
        self._log("Çoklu kaynaktan yeni TR HTTPS proxyleri aranıyor...")
        ham = self._kaynaklardan_topla()
        if not ham:
            self._log("Hiçbir kaynaktan TR proxy dönmedi.")
            return []

        self._log(f"{len(ham)} aday TR proxy bulundu, test ediliyor...")
        calisan = []
        with ThreadPoolExecutor(max_workers=30) as ex:
            for sonuc in ex.map(self._tek_test, ham):
                if sonuc:
                    calisan.append(sonuc)

        random.shuffle(calisan)
        self.havuz = calisan
        self.aktif_proxy = None
        if calisan:
            self._dosyaya_yaz(calisan)
            self._log(f"{len(calisan)} çalışan TR proxy bulundu ve kaydedildi.")
        else:
            self._log("Test edilen proxylerden çalışan çıkmadı.")
        return calisan

    def post(self, session, url, json_data=None, timeout=25):
        """Verilen session ile isteği sadece TR proxy üzerinden atar; koparsa yeniler."""
        for yenileme in range(self.max_yenileme + 1):
            if not self.havuz and not self.aktif_proxy:
                if yenileme == self.max_yenileme:
                    break
                if yenileme > 0:
                    time.sleep(self.bekleme_sn)
                self.yenile()

            adaylar = []
            if self.aktif_proxy:
                adaylar.append(self.aktif_proxy)
            adaylar.extend([p for p in self.havuz if p != self.aktif_proxy])

            for proxy in adaylar:
                p_dict = {"http": f"http://{proxy}", "https": f"http://{proxy}"}
                try:
                    resp = session.post(url, json=json_data, proxies=p_dict, timeout=timeout)
                    if resp.status_code == 200:
                        self.aktif_proxy = proxy
                        return resp
                    self._log(f"{proxy} HTTP {resp.status_code} döndü, değiştiriliyor...")
                except requests.RequestException as e:
                    self._log(f"{proxy} hata ({type(e).__name__}), değiştiriliyor...")

                if self.aktif_proxy == proxy:
                    self.aktif_proxy = None
                if proxy in self.havuz:
                    self.havuz.remove(proxy)

        raise requests.RequestException("Çalışan TR proxy ile Kariyer Kapısı bağlantısı kurulamadı.")


def ayar_oku():
    ayar = {}
    if AYAR_YOL.is_file():
        ayar = json.loads(AYAR_YOL.read_text(encoding="utf-8"))
    if os.environ.get("TELEGRAM_BOT_TOKEN"):
        ayar["telegram_bot_token"] = os.environ["TELEGRAM_BOT_TOKEN"].strip()
    if os.environ.get("TELEGRAM_CHAT_ID"):
        ayar["telegram_chat_id"] = os.environ["TELEGRAM_CHAT_ID"].strip()
    return ayar


def dbjs_cache_guncelle(dbjs_yol):
    p = Path(dbjs_yol)
    if not p.is_file():
        return False
    icerik = p.read_text(encoding="utf-8")
    yeni_tag = "kpss-db-cache-" + datetime.now().strftime("%Y%m%d-%H%M")
    yeni, n = re.subn(
        r"const\s+CACHE_NAME\s*=\s*'[^']+';",
        f"const CACHE_NAME = '{yeni_tag}';",
        icerik,
        count=1,
    )
    if n > 0 and yeni != icerik:
        p.write_text(yeni, encoding="utf-8")
        return True
    return False


def gz_ac(gz_yol, hedef_sqlite):
    with gzip.open(gz_yol, "rb") as f_in, open(hedef_sqlite, "wb") as f_out:
        shutil.copyfileobj(f_in, f_out)


def gz_paketle(kaynak_sqlite, gz_yol):
    gz_p = Path(gz_yol)
    if not gz_p.parent.is_dir():
        return False
    tmp = gz_p.with_suffix(".gz.tmp")
    with open(kaynak_sqlite, "rb") as f_in, gzip.open(tmp, "wb", compresslevel=6) as f_out:
        shutil.copyfileobj(f_in, f_out)
    tmp.replace(gz_p)
    return True


def sema_hazirla(db):
    cols = {r[1] for r in db.execute("PRAGMA table_info(yerlestirme)")}
    if "kaynak" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN kaynak TEXT NOT NULL DEFAULT 'osym'")
    if "tarih" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN tarih TEXT")
    if "bitis_tarih" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN bitis_tarih TEXT")
    if "url" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN url TEXT")
    if "ekleyen" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN ekleyen TEXT NOT NULL DEFAULT 'manuel'")
    if "kaynak_guid" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN kaynak_guid TEXT")
    db.execute("CREATE INDEX IF NOT EXISTS ix_yerl_kaynak ON yerlestirme(kaynak, yil)")
    db.execute("CREATE INDEX IF NOT EXISTS ix_yerl_ekleyen ON yerlestirme(ekleyen)")
    db.execute("CREATE INDEX IF NOT EXISTS ix_yerl_guid ON yerlestirme(kaynak_guid)")

    kcols = {r[1] for r in db.execute("PRAGMA table_info(kadro)")}
    if "min_puan" not in kcols:
        db.execute("ALTER TABLE kadro ADD COLUMN min_puan REAL")
    if "yas_max" not in kcols:
        db.execute("ALTER TABLE kadro ADD COLUMN yas_max INTEGER")
    if "dogum_min" not in kcols:
        db.execute("ALTER TABLE kadro ADD COLUMN dogum_min TEXT")
    if "dogum_max" not in kcols:
        db.execute("ALTER TABLE kadro ADD COLUMN dogum_max TEXT")
    if "tecrube_yil" not in kcols:
        db.execute("ALTER TABLE kadro ADD COLUMN tecrube_yil INTEGER")
    db.commit()


def _tarih_iso(g, a, y):
    try:
        gg, aa, yy = int(g), int(a), int(y)
        if 1940 <= yy <= 2025 and 1 <= aa <= 12 and 1 <= gg <= 31:
            return f"{yy:04d}-{aa:02d}-{gg:02d}"
    except Exception:
        pass
    return None


def sart_cikar(metin):
    """İlan metninden yaş sınırı, doğum tarihi aralığı, min KPSS puanı ve özel nitelik kodlarını çıkarır."""
    f = fold(metin)
    ham = metin or ""
    dogum_min = None
    dogum_max = None
    yas_max = None
    min_puan = None
    tecrube_yil = None
    ek_kod = set()

    # 1. Doğum tarihi aralığı (örn: 01.01.1992-01.01.2002 tarihleri arasında doğmuş olmak)
    m = re.search(
        r"(\d{1,2})[./](\d{1,2})[./](19\d\d|20\d\d)\s*[-–]\s*(\d{1,2})[./](\d{1,2})[./](19\d\d|20\d\d)\s*tarih\w*\s*aras\w*\s*do[gğ]mu[sş]",
        ham,
        flags=re.I,
    )
    if m:
        t1 = _tarih_iso(m.group(1), m.group(2), m.group(3))
        t2 = _tarih_iso(m.group(4), m.group(5), m.group(6))
        if t1 and t2:
            dogum_min, dogum_max = (t1, t2) if t1 <= t2 else (t2, t1)

    # Tek yönlü doğum tarihi (örn: 01.01.1996 ve sonrası doğmuş olmak)
    if not dogum_min:
        m2 = re.search(
            r"(\d{1,2})[./](\d{1,2})[./](19\d\d|20\d\d)\s*(?:tarih\w*\s*)?(?:ve\s*)?sonra\w*\s*do[gğ]mu[sş]",
            ham,
            flags=re.I,
        )
        if m2:
            dogum_min = _tarih_iso(m2.group(1), m2.group(2), m2.group(3))

    # 2. Yaş üst sınırı (örn: 30 yaşını doldurmamış, 35 yaşından gün almamış, 35 yaşını geçmemiş)
    ym = re.search(
        r"\b(2[0-9]|3[0-9]|4[0-5])\s*yas(?:ini|indan)\s*(?:doldurmamis|gecmemis|bitirmemis|asmamis|gun almamis)",
        f,
    )
    if not ym:
        ym = re.search(r"en fazla\s*(2[0-9]|3[0-9]|4[0-5])\s*yas", f)
    if ym:
        yas_max = int(ym.group(1))

    # 3. Minimum KPSS puanı (örn: KPSS/P93 puan türünden en az 60 puan / 70 ve üzeri puan)
    pm = re.search(
        r"kpss[^.\n]{0,80}?(?:en az\s*(\d{2,3})|(\d{2,3})\s*(?:ve uzeri|puan ve uzeri|taban puan))",
        f,
    )
    if pm:
        val = int(pm.group(1) or pm.group(2))
        if 40 <= val <= 100:
            min_puan = float(val)

    # 3b. Mesleki tecrübe / SGK deneyim yılı (örn: alanında 2 (iki) yıl tecrübeye sahip olmak, en az 1 yıl çalışmış olmak)
    tm = re.search(
        r"(?:en az\s*)?(\d{1,2})\s*(?:bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on)?\s*(?:yil|sene)\s*(?:ve uzeri\s*)?(?:mesleki\s*)?(?:is\s*)?(?:tecrube|deneyim|calismis|hizmet)",
        f,
    )
    if not tm:
        tm = re.search(
            r"(?:alaninda|mesleginde|mezuniyet sonrasi|sgk)[^.\n]{0,55}?(\d{1,2})\s*(?:bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on)?\s*(?:yil|sene)\s*(?:tecrube|deneyim|calis)",
            f,
        )
    if tm:
        ty = int(tm.group(1))
        if 1 <= ty <= 15:
            tecrube_yil = ty
    elif re.search(r"(?:en az\s*)?(?:90|180|6)\s*(?:gun|ay)\s*(?:mesleki\s*)?(?:tecrube|deneyim|calismis|sgk)", f):
        tecrube_yil = 1

    # 4. Metindeki özel şartları ÖSYM özel nitelik kodlarına dönüştür
    if "ozel guvenlik" in f or "5188 sayili" in f:
        ek_kod.add("6551")
        ek_kod.add("7303")
        if "silahli" in f and "silahsiz" not in f:
            ek_kod.add("7304")
    if re.search(r"\berkek\s+(?:aday|olmak|personel)\b|\bcinsiyeti\s+erkek\b", f) and "kadin" not in f:
        ek_kod.add("1101")
    if re.search(r"\bkadin\s+(?:aday|olmak|personel)\b|\bcinsiyeti\s+kadin\b", f) and "erkek" not in f:
        ek_kod.add("1103")

    eh_harita = [
        (r"\bb\s*sinifi\s*(?:surucu|ehliyet)", "6506"),
        (r"\bbe\s*sinifi\s*(?:surucu|ehliyet)", "6507"),
        (r"\bc1\s*sinifi\s*(?:surucu|ehliyet)", "6508"),
        (r"\bc\s*sinifi\s*(?:surucu|ehliyet)", "6510"),
        (r"\bce\s*sinifi\s*(?:surucu|ehliyet)", "6511"),
        (r"\bd1\s*sinifi\s*(?:surucu|ehliyet)", "6512"),
        (r"\bd\s*sinifi\s*(?:surucu|ehliyet)", "6514"),
        (r"\bde\s*sinifi\s*(?:surucu|ehliyet)", "6517"),
        (r"\bg\s*sinifi\s*(?:surucu|ehliyet)", "6516"),
    ]
    for pat, kod in eh_harita:
        if re.search(pat, f):
            ek_kod.add(kod)

    if "bilgisayar isletmenligi sertifika" in f:
        ek_kod.add("6225")
    if "dogalgaz kalorifer" in f:
        ek_kod.add("6251")
    elif "kalorifer atesciligi" in f or "kalorifer yakma" in f:
        ek_kod.add("6297")
    if "ascilik sertifika" in f:
        ek_kod.add("6205")

    return {
        "min_puan": min_puan,
        "yas_max": yas_max,
        "dogum_min": dogum_min,
        "dogum_max": dogum_max,
        "tecrube_yil": tecrube_yil,
        "ek_kodlar": sorted(ek_kod),
    }


def gz_guncelle(db_yol=DB_YOL, gz_yol=GZ_YOL):
    return gz_paketle(db_yol, gz_yol)


def tarih_tr(iso_str):
    if not iso_str or len(iso_str) < 10:
        return "—"
    return f"{iso_str[8:10]}.{iso_str[5:7]}.{iso_str[0:4]}"


def telegram_gonder(ayar, metin):
    token = ayar.get("telegram_bot_token")
    chat_id = ayar.get("telegram_chat_id")
    if not token or not chat_id:
        return {"ok": False, "hata": "Telegram ayarları eksik"}
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    # Telegram mesaj limiti 4096 karakter — gerekirse böl
    parcalar = []
    kalan = metin
    while len(kalan) > 3900:
        kes = kalan.rfind("\n", 0, 3900)
        if kes < 500:
            kes = 3900
        parcalar.append(kalan[:kes])
        kalan = kalan[kes:].lstrip("\n")
    if kalan:
        parcalar.append(kalan)

    sonuc = {"ok": True, "gonderilen": 0}
    for p in parcalar:
        try:
            r = requests.post(
                url,
                data={
                    "chat_id": chat_id,
                    "text": p,
                    "parse_mode": "HTML",
                    "disable_web_page_preview": "true",
                },
                timeout=15,
            )
            if r.status_code == 200 and r.json().get("ok"):
                sonuc["gonderilen"] += 1
            else:
                sonuc["ok"] = False
                sonuc["hata"] = f"HTTP {r.status_code}: {r.text[:200]}"
        except Exception as e:
            sonuc["ok"] = False
            sonuc["hata"] = str(e)
    return sonuc


def html_kacis(s):
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def bot_kayitlarini_temizle(db_yol=DB_YOL, gz_yol=GZ_YOL, dbjs_yol=None):
    db = sqlite3.connect(db_yol)
    sema_hazirla(db)
    ids = [r[0] for r in db.execute("SELECT id FROM yerlestirme WHERE ekleyen = 'bot'")]
    silinen_kadro = 0
    if ids:
        ph = ",".join("?" * len(ids))
        silinen_kadro = db.execute(
            f"SELECT COUNT(*) FROM kadro WHERE yerlestirme_id IN ({ph})", ids
        ).fetchone()[0]
        db.execute(
            f"DELETE FROM kadro_nitelik WHERE kadro_id IN (SELECT id FROM kadro WHERE yerlestirme_id IN ({ph}))",
            ids,
        )
        db.execute(f"DELETE FROM kadro WHERE yerlestirme_id IN ({ph})", ids)
        db.execute(f"DELETE FROM yerlestirme WHERE id IN ({ph})", ids)
        db.commit()
    db.close()

    ayar = ayar_oku()
    if ids and gz_yol and ayar.get("atamalab_gz_guncelle", True):
        gz_guncelle(db_yol, gz_yol)
        if dbjs_yol:
            dbjs_cache_guncelle(dbjs_yol)

    return {
        "ok": True,
        "islem": "temizle",
        "silinen_ilan": len(ids),
        "silinen_kadro": silinen_kadro,
        "zaman": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


def tara_ve_ekle(rapor_only=False, sessiz=False, tetikleyen="otomatik", db_yol=DB_YOL, gz_yol=GZ_YOL, dbjs_yol=None):
    basla = time.time()
    ayar = ayar_oku()
    bugun = datetime.now().strftime("%Y-%m-%d")

    s = requests.Session()
    s.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Origin": "https://kariyerkapisi.gov.tr",
        "Referer": "https://kariyerkapisi.gov.tr/isealim",
    })

    # Sadece Kariyer Kapısı API istekleri TR proxy üzerinden gider
    proxy_mgr = TRProxyYoneticisi()

    r = proxy_mgr.post(
        s,
        API_LISTE,
        json_data={"krM_ID": 0, "searchText": "", "il": "0", "ilanTuru": "0"},
        timeout=25,
    )
    r.raise_for_status()
    tum_ilanlar = r.json()

    db = sqlite3.connect(db_yol)
    sema_hazirla(db)
    sirali, gecerli_kodlar = nitelik_sozlugu_kur(db)

    # Mevcut ilanların guid haritası (hem manuel arşiv hem bot)
    mevcut_guid = {}
    for yid, guid, url, ekleyen, bitis in db.execute(
        "SELECT id, kaynak_guid, url, ekleyen, bitis_tarih FROM yerlestirme WHERE kaynak = 'aciktan'"
    ):
        g = guid
        if not g and url:
            m = re.search(r"[?&]i=([0-9a-fA-F-]{36})", url)
            if m:
                g = m.group(1)
        if g:
            mevcut_guid[g.lower()] = {
                "id": yid,
                "ekleyen": ekleyen,
                "bitis_tarih": bitis,
            }

    yeni_eklenenler = []
    guncellenenler = []
    atlanan_sayac = {
        "dis_link": 0,
        "haric_tur_baslik": 0,
        "kpss_yok": 0,
        "zaten_var": 0,
        "detay_hata": 0,
    }

    for il in tum_ilanlar:
        guid = str(il.get("guid") or "").strip()
        if not guid:
            continue
        if il.get("ilanTipi") != 1:
            atlanan_sayac["dis_link"] += 1
            continue

        tur_f = fold(il.get("ilanTuru") or "")
        baslik_f = fold(il.get("ilanBaslik") or "")
        if any(a in tur_f for a in ATLA_TUR_BOT) or any(a in baslik_f for a in ATLA_BASLIK_BOT):
            atlanan_sayac["haric_tur_baslik"] += 1
            continue

        bas_tarih = str(il.get("basTarih") or "")[:10] or bugun
        bit_tarih = str(il.get("bitTarih") or "")[:10] or None

        # Zaten veritabanında varsa son başvuru tarihini güncelle (yeni ekleme yapma)
        if guid.lower() in mevcut_guid:
            atlanan_sayac["zaten_var"] += 1
            mev = mevcut_guid[guid.lower()]
            if bit_tarih and mev["bitis_tarih"] != bit_tarih and not rapor_only:
                db.execute(
                    "UPDATE yerlestirme SET bitis_tarih = ?, kaynak_guid = COALESCE(kaynak_guid, ?) WHERE id = ?",
                    (bit_tarih, guid, mev["id"]),
                )
                guncellenenler.append({
                    "id": mev["id"],
                    "ad": (il.get("ilanBaslik") or "").strip(),
                    "bitis_tarih": bit_tarih,
                })
            continue

        # Alt pozisyonları çek (TR proxy üzerinden)
        try:
            dr = proxy_mgr.post(s, API_DETAY, json_data={"ilanGuid": guid}, timeout=20)
            if dr.status_code != 200:
                atlanan_sayac["detay_hata"] += 1
                continue
            pozlar = dr.json() if dr.text.strip() else []
        except Exception:
            atlanan_sayac["detay_hata"] += 1
            continue

        kadro_satirlari = []
        for idx_p, p in enumerate(pozlar, 1):
            unvan = (p.get("unvan") or p.get("ilanBaslik") or "").strip().replace("\xa0", " ")
            unvan_f = fold(unvan)
            if any(a in unvan_f for a in ATLA_UNVAN_BOT):
                continue

            asama = p.get("degerlemeAsamaList") or []
            metin = bbcode_temizle(p.get("ilanMetni") or "")
            asama_metin = " ".join(str(a.get("asamaAdi") or "") for a in asama)
            if "KPSS" not in (metin + " " + asama_metin).upper():
                continue

            kont_list = p.get("kontenjanList") or []
            if not kont_list:
                continue

            duzey = duzey_bul(metin + " " + unvan)
            nitler = nitelik_eslestir(metin, duzey, sirali, gecerli_kodlar)
            if not nitler and duzey:
                nitler = UNVAN_YEDEK.get((duzey, unvan_f), [])
            sartlar = sart_cikar(metin + " " + unvan)
            if sartlar["ek_kodlar"]:
                nitler = sorted(set(nitler) | set(sartlar["ek_kodlar"]))

            for idx_k, k in enumerate(kont_list, 1):
                adet = int(k.get("kontenjan") or 0)
                if adet <= 0:
                    continue
                yer = (k.get("il") or "").strip()
                il_ad, ilce_ad = il_bul(yer, il.get("kurumAdi") or "")
                kurum_ad = (il.get("kurumAdi") or "").strip()
                if yer and "/" not in yer and len(yer) > 15 and fold(yer) != fold(il_ad or ""):
                    kurum_goster = f"{kurum_ad} — {yer}" if fold(kurum_ad) not in fold(yer) else yer
                else:
                    kurum_goster = kurum_ad

                kod = f"KKB{bas_tarih[2:4]}-{guid[:8]}-{idx_p}-{idx_k}"
                kadro_satirlari.append({
                    "kod": kod,
                    "duzey": duzey,
                    "kurum": kurum_goster,
                    "unvan": unvan,
                    "istihdam": (il.get("ilanTuru") or "AÇIKTAN ALIM").strip(" ,"),
                    "il": il_ad,
                    "ilce": ilce_ad,
                    "adet": adet,
                    "nitelikler": nitler,
                    "min_puan": sartlar["min_puan"],
                    "yas_max": sartlar["yas_max"],
                    "dogum_min": sartlar["dogum_min"],
                    "dogum_max": sartlar["dogum_max"],
                    "tecrube_yil": sartlar["tecrube_yil"],
                })

        if not kadro_satirlari:
            atlanan_sayac["kpss_yok"] += 1
            continue

        m_yil = re.match(r"^(20\d\d)", bas_tarih)
        yil_val = int(m_yil.group(1)) if m_yil else datetime.now().year
        kurum = (il.get("kurumAdi") or "").strip()
        baslik = (il.get("ilanBaslik") or "").strip()
        ad = baslik if fold(kurum) in fold(baslik) else f"{kurum} — {baslik}"
        ilan_url = f"https://kariyerkapisi.gov.tr/IlanDetay?i={guid}"
        kont_top = sum(k["adet"] for k in kadro_satirlari)
        eslesen = sum(1 for k in kadro_satirlari if k["nitelikler"])

        yerl_id = None
        if not rapor_only:
            son_no = db.execute(
                "SELECT COALESCE(MAX(no), 0) FROM yerlestirme WHERE yil = ? AND kaynak = 'aciktan'",
                (yil_val,),
            ).fetchone()[0]
            cur = db.execute(
                """INSERT INTO yerlestirme(yil, no, ad, kaynak, tarih, bitis_tarih, url, ekleyen, kaynak_guid)
                   VALUES(?, ?, ?, 'aciktan', ?, ?, ?, 'bot', ?)""",
                (yil_val, son_no + 1, ad, bas_tarih, bit_tarih, ilan_url, guid),
            )
            yerl_id = cur.lastrowid
            for k in kadro_satirlari:
                nit_str = " ".join(k["nitelikler"])
                ara = fold(" ".join(filter(None, [k["kod"], k["kurum"], k["unvan"], k["il"], k["ilce"], nit_str])))
                kc = db.execute(
                    """INSERT INTO kadro(yerlestirme_id, kod, duzey, kurum, unvan, teskilat, istihdam, il, ilce,
                                         sinif, derece, adet, kontenjan, yerlesen, bos, taban, tavan, nitelikler, ara,
                                         min_puan, yas_max, dogum_min, dogum_max, tecrube_yil)
                       VALUES(?, ?, ?, ?, ?, NULL, ?, ?, ?, NULL, NULL, ?, ?, 0, 0, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        yerl_id, k["kod"], k["duzey"], k["kurum"], k["unvan"],
                        k["istihdam"], k["il"], k["ilce"],
                        k["adet"], k["adet"], nit_str, ara,
                        k["min_puan"], k["yas_max"], k["dogum_min"], k["dogum_max"], k["tecrube_yil"],
                    ),
                )
                kid = kc.lastrowid
                for nk in k["nitelikler"]:
                    db.execute("INSERT OR IGNORE INTO kadro_nitelik(kadro_id, kod) VALUES(?, ?)", (kid, nk))

        yeni_eklenenler.append({
            "id": yerl_id,
            "guid": guid,
            "kurum": kurum,
            "ad": ad,
            "tarih": bas_tarih,
            "bitis_tarih": bit_tarih,
            "url": ilan_url,
            "kadro": len(kadro_satirlari),
            "kontenjan": kont_top,
            "eslesen": eslesen,
            "unvanlar": sorted({k["unvan"] for k in kadro_satirlari})[:5],
        })

    if not rapor_only:
        db.commit()

    # İstatistikler: toplam bot ilanı, açık / süresi bitmiş
    bot_toplam = db.execute("SELECT COUNT(*) FROM yerlestirme WHERE ekleyen = 'bot'").fetchone()[0]
    bot_acik = db.execute(
        "SELECT COUNT(*) FROM yerlestirme WHERE ekleyen = 'bot' AND (bitis_tarih IS NULL OR bitis_tarih >= ?)",
        (bugun,),
    ).fetchone()[0]
    bot_bitti = bot_toplam - bot_acik
    db.close()

    gz_ok = False
    if not rapor_only and (yeni_eklenenler or guncellenenler) and gz_yol and ayar.get("atamalab_gz_guncelle", True):
        gz_ok = gz_guncelle(db_yol, gz_yol)
        if gz_ok and dbjs_yol:
            dbjs_cache_guncelle(dbjs_yol)

    # Telegram raporu hazırla ve gönder (kendi IP'nden)
    tg_sonuc = {"ok": None, "atlandi": True}
    if not rapor_only and not sessiz:
        zaman_str = datetime.now().strftime("%d.%m.%Y %H:%M")
        satirlar = [
            f"🧪 <b>AtamaLab · Kariyer Kapısı Taraması</b>",
            f"🕒 {zaman_str} ({'Manuel' if tetikleyen == 'manuel' else 'Otomatik Gece Taraması'})",
            f"🔎 İncelenen aktif ilan: <b>{len(tum_ilanlar)}</b>",
        ]
        if yeni_eklenenler:
            top_kont = sum(x["kontenjan"] for x in yeni_eklenenler)
            top_kadro = sum(x["kadro"] for x in yeni_eklenenler)
            satirlar.append(
                f"🆕 Yeni eklenen KPSS ilanı: <b>{len(yeni_eklenenler)}</b> ({top_kadro} kadro · <b>{top_kont} kontenjan</b>)\n"
            )
            for idx, y in enumerate(yeni_eklenenler[:15], 1):
                unv = ", ".join(y["unvanlar"][:3])
                satirlar.append(
                    f"{idx}. <b>{html_kacis(y['kurum'])}</b>\n"
                    f"   • {y['kadro']} kadro · <b>{y['kontenjan']} kişi</b> · Son: <b>{tarih_tr(y['bitis_tarih'])}</b>\n"
                    f"   • Ünvan: {html_kacis(unv)}\n"
                    f"   • <a href=\"{y['url']}\">İlanı Aç</a>"
                )
            if len(yeni_eklenenler) > 15:
                satirlar.append(f"\n… ve {len(yeni_eklenenler) - 15} ilan daha eklendi.")
        else:
            satirlar.append("✅ Yeni KPSS açıktan alım ilanı bulunamadı (tüm uygun ilanlar sistemde güncel).")

        satirlar.append(
            f"\n📊 Bot arşivi: <b>{bot_toplam}</b> ilan (🟢 {bot_acik} başvuru açık · ⏹ {bot_bitti} süresi bitti)"
        )
        tg_sonuc = telegram_gonder(ayar, "\n".join(satirlar))

    rapor = {
        "ok": True,
        "islem": "rapor" if rapor_only else "tara",
        "zaman": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "sure_sn": round(time.time() - basla, 2),
        "incelenen_aktif": len(tum_ilanlar),
        "yeni_ilan": len(yeni_eklenenler),
        "yeni_kadro": sum(x["kadro"] for x in yeni_eklenenler),
        "yeni_kontenjan": sum(x["kontenjan"] for x in yeni_eklenenler),
        "guncellenen": len(guncellenenler),
        "atlanan": atlanan_sayac,
        "bot_toplam": bot_toplam,
        "bot_acik": bot_acik,
        "bot_bitti": bot_bitti,
        "gz_guncellendi": gz_ok,
        "telegram": tg_sonuc,
        "eklenen_ozet": yeni_eklenenler,
    }
    if not rapor_only:
        LOG_YOL.write_text(json.dumps(rapor, ensure_ascii=False, indent=2), encoding="utf-8")
    return rapor


def main():
    ap = argparse.ArgumentParser(description="AtamaLab Kariyer Kapısı Güncel İlan Botu")
    ap.add_argument("--rapor", action="store_true", help="DB ve Telegram'a yazmadan önizleme")
    ap.add_argument("--sessiz", action="store_true", help="Telegram mesajı gönderme")
    ap.add_argument("--json", action="store_true", help="Sonucu JSON olarak bas")
    ap.add_argument("--manuel", action="store_true", help="Manuel tetikleme etiketi")
    ap.add_argument("--temizle", action="store_true", help="Sadece ekleyen='bot' kayıtlarını sil")
    ap.add_argument("--gz-yol", default="", help="Doğrudan kpss.sqlite.gz üzerinde çalış (GitHub Actions modu)")
    ap.add_argument("--dbjs-yol", default="", help="Güncellemede CACHE_NAME güncellenecek db.js yolu")
    args = ap.parse_args()

    tmp_dir = None
    db_yol = DB_YOL
    gz_yol = GZ_YOL
    dbjs_yol = args.dbjs_yol or (KOK / "atamalab" / "assets" / "db.js")

    try:
        if args.gz_yol:
            gz_yol = Path(args.gz_yol).resolve()
            tmp_dir = tempfile.TemporaryDirectory()
            db_yol = Path(tmp_dir.name) / "kpss.sqlite"
            gz_ac(gz_yol, db_yol)

        if args.temizle:
            sonuc = bot_kayitlarini_temizle(db_yol=db_yol, gz_yol=gz_yol, dbjs_yol=dbjs_yol)
        else:
            sonuc = tara_ve_ekle(
                rapor_only=args.rapor,
                sessiz=args.sessiz,
                tetikleyen="manuel" if args.manuel else "otomatik",
                db_yol=db_yol,
                gz_yol=gz_yol,
                dbjs_yol=dbjs_yol,
            )
    finally:
        if tmp_dir is not None:
            tmp_dir.cleanup()

    if args.json:
        print(json.dumps(sonuc, ensure_ascii=False))
    else:
        if sonuc["islem"] == "temizle":
            print(f"Temizlendi: {sonuc['silinen_ilan']} bot ilanı, {sonuc['silinen_kadro']} kadro silindi.")
        else:
            print(f"=== ATAMALAB KARİYER KAPISI TARAMA ({sonuc['islem'].upper()}) ===")
            print(f"Süre: {sonuc['sure_sn']} sn | İncelenen aktif ilan: {sonuc['incelenen_aktif']}")
            print(f"Yeni KPSS ilanı: {sonuc['yeni_ilan']} | Kadro: {sonuc['yeni_kadro']} | Kontenjan: {sonuc['yeni_kontenjan']}")
            print(f"Güncellenen: {sonuc['guncellenen']} | Atlanan: {sonuc['atlanan']}")
            print(f"Bot toplam: {sonuc['bot_toplam']} (Açık: {sonuc['bot_acik']}, Bitti: {sonuc['bot_bitti']})")
            print(f"Telegram: {sonuc['telegram']}")
            for y in sonuc["eklenen_ozet"]:
                print(f"  + [{tarih_tr(y['tarih'])} -> {tarih_tr(y['bitis_tarih'])}] {y['kurum']} | {y['kadro']} kadro · {y['kontenjan']} kişi (eşleşen: {y['eslesen']}/{y['kadro']})")


if __name__ == "__main__":
    main()