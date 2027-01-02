#!/usr/bin/env python3
"""
AtamaLab — ÇŞB Yerel Yönetimler (Belediye Zabıta / İtfaiye / Memur) İlan Botu
https://yerelyonetimler.csb.gov.tr/duyurular/1..N sayfalarını tarar,
her duyurunun DOCX/PDF ilan metnindeki kadro tablosunu ve şartlarını yüksek
doğrulukla ayrıştırır, veritabanına ekleyen='csb' etiketiyle izole şekilde ekler.

Kullanım:
  python csb_yerel_bot.py              # Tara + DB'ye ekle + Telegram gönder
  python csb_yerel_bot.py --rapor      # Önizleme (DB ve Telegram yok)
  python csb_yerel_bot.py --sessiz     # Telegram göndermeden tara ve ekle
  python csb_yerel_bot.py --json       # Manuel buton için JSON çıktı
  python csb_yerel_bot.py --temizle    # Sadece ekleyen='csb' kayıtlarını sil
"""
import argparse
import io
import json
import re
import sqlite3
import sys
import tempfile
import time
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path

import requests
import urllib3
from bs4 import BeautifulSoup

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

sys.stdout.reconfigure(encoding="utf-8")

KOK = Path(__file__).resolve().parent
DB_YOL = KOK / "site" / "data" / "kpss.sqlite"
GZ_YOL = KOK / "atamalab" / "data" / "kpss.sqlite.gz"
LOG_YOL = KOK / "csb_son_tarama.json"

sys.path.insert(0, str(KOK))
from kariyer_ekle import (
    UNVAN_YEDEK,
    duzey_bul,
    fold,
    il_bul,
    nitelik_eslestir,
    nitelik_sozlugu_kur,
)
from kariyer_guncel_bot import (
    TRProxyYoneticisi,
    ayar_oku,
    dbjs_cache_guncelle,
    gz_ac,
    gz_guncelle,
    html_kacis,
    sart_cikar,
    sema_hazirla,
    tarih_tr,
    telegram_gonder,
)

BASE_URL = "https://yerelyonetimler.csb.gov.tr"
AYLAR_TR = {
    "ocak": 1, "subat": 2, "mart": 3, "nisan": 4, "mayis": 5, "haziran": 6,
    "temmuz": 7, "agustos": 8, "eylul": 9, "ekim": 10, "kasim": 11, "aralik": 12,
}

EH_KOD_MAP = {
    "m": "6501", "a1": "6502", "a2": "6503", "a": "6504", "b1": "6505",
    "b": "6506", "be": "6507", "c1": "6508", "c1e": "6509", "c": "6510",
    "ce": "6511", "d1": "6512", "d1e": "6513", "d": "6514", "f": "6515",
    "g": "6516", "de": "6517",
}


class CSBProxyYoneticisi(TRProxyYoneticisi):
    """TRProxyYoneticisi üzerine ÇŞB GET istekleri için destek ekler."""

    def get(self, session, url, timeout=20, verify=True):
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
                    resp = session.get(url, proxies=p_dict, timeout=timeout, verify=verify)
                    if resp.status_code in (200, 404):
                        self.aktif_proxy = proxy
                        return resp
                    self._log(f"{proxy} HTTP {resp.status_code} döndü, değiştiriliyor...")
                except requests.RequestException as e:
                    self._log(f"{proxy} hata ({type(e).__name__}), değiştiriliyor...")

                if self.aktif_proxy == proxy:
                    self.aktif_proxy = None
                if proxy in self.havuz:
                    self.havuz.remove(proxy)

        raise requests.RequestException("Çalışan TR proxy ile ÇŞB bağlantısı kurulamadı.")


def tr_tarih_bul(metin):
    """'31 Aralık 2026' veya '31.12.2026' -> 'YYYY-MM-DD'."""
    m = re.search(r"(\d{1,2})[./](\d{1,2})[./](20\d\d)", metin or "")
    if m:
        return f"{int(m.group(3)):04d}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    f = fold(metin)
    m2 = re.search(r"\b(\d{1,2})\s+(" + "|".join(AYLAR_TR.keys()) + r")\s+(20\d\d)\b", f)
    if m2:
        return f"{int(m2.group(3)):04d}-{AYLAR_TR[m2.group(2)]:02d}-{int(m2.group(1)):02d}"
    return None


def basvuru_tarihleri_cikar(paragraflar):
    """İlan metnindeki başvuru tarih aralığını (bas_tarih, bit_tarih) döndürür."""
    # 1. Önce 'BAŞVURU YERİ/TARİHİ' bölümündeki veya doğrudan başvuru anlatan paragrafları tara
    aday_metinler = []
    icinde = False
    for p in paragraflar:
        pf = fold(p)
        if ("basvuru yeri" in pf or "basvuru tarihi" in pf or "basvuru suresi" in pf or "basvuru sekli" in pf) and len(p) < 140:
            icinde = True
            aday_metinler.append(p)
            continue
        if icinde:
            if "sozlu sinav" in pf or "uygulamali sinav" in pf or "sinav sonuclar" in pf:
                icinde = False
                continue
            aday_metinler.append(p)
            if len(aday_metinler) >= 10:
                icinde = False

    # Ek olarak içinde 'basvur' veya 'tarihleri aras' geçen (sınav tarihi olmayan) paragrafları ekle
    for p in paragraflar:
        pf = fold(p)
        if ("sozlu sinav" in pf or "uygulamali sinav" in pf or "sinav yeri" in pf) and "basvur" not in pf:
            continue
        if "basvur" in pf or "mesai bitimine" in pf or "tarihleri aras" in pf:
            aday_metinler.append(p)

    for metin in aday_metinler:
        # 15/03/2027 - 19/03/2027 veya 09/02/2027-11/02/2027
        m = re.search(
            r"(\d{1,2})[./](\d{1,2})[./](20\d\d)\s*(?:tarih\w*\s*)?[-–—]\s*(\d{1,2})[./](\d{1,2})[./](20\d\d)",
            metin,
        )
        if m:
            t1 = f"{int(m.group(3)):04d}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
            t2 = f"{int(m.group(6)):04d}-{int(m.group(5)):02d}-{int(m.group(4)):02d}"
            return (t1, t2) if t1 <= t2 else (t2, t1)

        # 25/01/2027 tarihinden 29/01/2027 tarihi mesai bitimine kadar
        m2 = re.search(
            r"(\d{1,2})[./](\d{1,2})[./](20\d\d)[^.\n]{0,45}?(\d{1,2})[./](\d{1,2})[./](20\d\d)",
            metin,
        )
        if m2:
            t1 = f"{int(m2.group(3)):04d}-{int(m2.group(2)):02d}-{int(m2.group(1)):02d}"
            t2 = f"{int(m2.group(6)):04d}-{int(m2.group(5)):02d}-{int(m2.group(4)):02d}"
            return (t1, t2) if t1 <= t2 else (t2, t1)

    return None, None


def docx_oku(icerik_bytes):
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with zipfile.ZipFile(io.BytesIO(icerik_bytes)) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    tablolar = []
    for tbl in root.findall(".//w:tbl", ns):
        satirlar = []
        for tr in tbl.findall("./w:tr", ns):
            hucreler = []
            for tc in tr.findall("./w:tc", ns):
                txt = " ".join("".join(p.itertext()).strip() for p in tc.findall(".//w:p", ns))
                hucreler.append(" ".join(txt.split()))
            if any(hucreler):
                satirlar.append(hucreler)
        if satirlar:
            tablolar.append(satirlar)
    paragraflar = [" ".join("".join(p.itertext()).split()) for p in root.findall("./w:body/w:p", ns)]
    paragraflar = [p for p in paragraflar if p]
    return tablolar, paragraflar


def pdf_oku(icerik_bytes):
    try:
        import pdfplumber
    except ImportError:
        return [], []
    tablolar = []
    paragraflar = []
    with pdfplumber.open(io.BytesIO(icerik_bytes)) as pdf:
        for page in pdf.pages:
            for t in (page.extract_tables() or []):
                satirlar = [[" ".join(str(c or "").split()) for c in r] for r in t if r and any(r)]
                if satirlar:
                    tablolar.append(satirlar)
            txt = page.extract_text() or ""
            for line in txt.splitlines():
                line = " ".join(line.split())
                if line:
                    paragraflar.append(line)
    return tablolar, paragraflar


def ehliyet_kodlari_bul(metin):
    """'En az (B) sınıfı', '(A2) sınıfı sürücü belgesi', 'C sınıfı ehliyet' vb. yakalar."""
    f = fold(metin)
    kodlar = set()
    # Örn: "en az b sinifi surucu" veya "a2 sinifi surucu belgesi"
    for m in re.finditer(r"\b(a1|a2|b1|be|c1e|c1|ce|d1e|d1|de|[abcdefgm])\s*sinifi\s*(?:surucu|ehliyet)", f):
        k = EH_KOD_MAP.get(m.group(1))
        if k:
            kodlar.add(k)
    # Parantezli: "(B) sınıfı", "(A2) sınıfı"
    for m in re.finditer(r"\(\s*(A1|A2|B1|BE|C1E|C1|CE|D1E|D1|DE|[ABCDEFGM])\s*\)\s*s[ıi]n[ıi]f[ıi]", metin or "", re.I):
        k = EH_KOD_MAP.get(m.group(1).lower())
        if k:
            kodlar.add(k)
    return sorted(kodlar)


def belediye_bilgi_cikar(baslik):
    """Başlıktan (kurum, il, ilce) çıkarır."""
    b = " ".join((baslik or "").split())
    # Örn: "İSTANBUL İLİ KADIKÖY BELEDİYE BAŞKANLIĞINA İLK DEFA ATANMAK ÜZERE..."
    m = re.match(r"^(.*?BELEDİYE(?:Sİ)?(?:\s+BAŞKANLIĞI)?)", b, flags=re.I)
    kurum = m.group(1).strip() if m else b[:90]
    kurum = re.sub(r"\s+BAŞKANLIĞINA$", " BAŞKANLIĞI", kurum, flags=re.I)
    kurum = re.sub(r"^[A-ZÇĞİÖŞÜ\s]+\s+İLİ\s+", "", kurum, flags=re.I).strip() or kurum

    il_ad, ilce_ad = il_bul(b, kurum)
    if not ilce_ad:
        m_ilce = re.search(r"İLİ\s+([A-ZÇĞİÖŞÜ]+)\s+BELEDİYE", b, flags=re.I)
        if m_ilce and fold(m_ilce.group(1)) != fold(il_ad or ""):
            ilce_ad = m_ilce.group(1).strip()
    return kurum, il_ad, ilce_ad


def tablo_ayristir(tablolar, paragraflar, duyuru, sirali, gecerli_kodlar):
    """DOCX/PDF tablolarından kadro satırları listesi döndürür."""
    tum_metin = " ".join(paragraflar)
    genel_sart = sart_cikar(tum_metin)
    kurum, il_ad, ilce_ad = belediye_bilgi_cikar(duyuru["baslik"])

    kadro_satirlari = []
    idx_global = 0

    for tbl in tablolar:
        if len(tbl) < 2:
            continue
        # Başlık satırını bul (ilk 3 satır içinde)
        hdr_idx = None
        col = {}
        for ri in range(min(3, len(tbl))):
            rf = [fold(c) for c in tbl[ri]]
            if any("unvan" in x for x in rf) and any(k in " ".join(rf) for k in ("aded", "sayi", "nitelik", "kpss", "derece")):
                hdr_idx = ri
                for ci, cell_f in enumerate(rf):
                    if "unvan" in cell_f and "unvan" not in col:
                        col["unvan"] = ci
                    elif "sinif" in cell_f and "sinif" not in col:
                        col["sinif"] = ci
                    elif "derece" in cell_f and "derece" not in col:
                        col["derece"] = ci
                    elif ("aded" in cell_f or "sayi" in cell_f or "kontenjan" in cell_f) and "adet" not in col:
                        col["adet"] = ci
                    elif ("nitelik" in cell_f or "nitelig" in cell_f or "ogrenim" in cell_f or "mezun" in cell_f) and "nitelik" not in col:
                        col["nitelik"] = ci
                    elif "cinsiyet" in cell_f and "cinsiyet" not in col:
                        col["cinsiyet"] = ci
                    elif "puan tur" in cell_f or ("kpss" in cell_f and "tur" in cell_f):
                        col["puan_turu"] = ci
                    elif "taban" in cell_f or ("kpss" in cell_f and "puan" in cell_f and "tur" not in cell_f):
                        col["taban"] = ci
                break

        if hdr_idx is None or "unvan" not in col:
            continue

        for r in tbl[hdr_idx + 1:]:
            if len(r) <= col["unvan"]:
                continue
            unvan = r[col["unvan"]].strip()
            if not unvan or fold(unvan) in ("toplam", "genel toplam", "kadro unvani", "unvani"):
                continue

            sinif = r[col["sinif"]].strip() if "sinif" in col and col["sinif"] < len(r) else None
            derece_s = r[col["derece"]].strip() if "derece" in col and col["derece"] < len(r) else ""
            derece = int(re.search(r"\d+", derece_s).group(0)) if re.search(r"\d+", derece_s) else None

            adet_s = r[col["adet"]].strip() if "adet" in col and col["adet"] < len(r) else "1"
            m_adet = re.search(r"\d+", adet_s)
            adet = int(m_adet.group(0)) if m_adet else 0
            if adet <= 0 or adet > 5000:
                continue

            nit_metin = r[col["nitelik"]].strip() if "nitelik" in col and col["nitelik"] < len(r) else ""
            cins_metin = fold(r[col["cinsiyet"]] if "cinsiyet" in col and col["cinsiyet"] < len(r) else "")
            pt_metin = fold(r[col["puan_turu"]] if "puan_turu" in col and col["puan_turu"] < len(r) else "")
            tab_metin = r[col["taban"]].strip() if "taban" in col and col["taban"] < len(r) else ""

            # Düzey belirle (önce KPSS Puan Türü sütunu, sonra nitelik metni)
            duzey = None
            if "p94" in pt_metin:
                duzey = "ortaogretim"
            elif "p93" in pt_metin:
                duzey = "onlisans"
            elif re.search(r"\bp\s*([1-9]|[1-4][0-9])\b", pt_metin):
                duzey = "lisans"
            if not duzey:
                duzey = duzey_bul(nit_metin + " " + pt_metin + " " + unvan)

            # Bölüm nitelik kodlarını eşleştir
            nitler = set(nitelik_eslestir(nit_metin, duzey, sirali, gecerli_kodlar))
            if not nitler and duzey:
                nitler.update(UNVAN_YEDEK.get((duzey, fold(unvan)), []))

            # Cinsiyet kodu
            if cins_metin == "erkek" or ("erkek" in cins_metin and "kadin" not in cins_metin):
                nitler.add("1101")
            elif cins_metin == "kadin" or ("kadin" in cins_metin and "erkek" not in cins_metin):
                nitler.add("1103")

            # Ehliyet & satır içi özel şartlar
            nitler.update(ehliyet_kodlari_bul(nit_metin))
            satir_sart = sart_cikar(nit_metin + " " + unvan)
            nitler.update(satir_sart["ek_kodlar"])

            # Taban puan (min_puan)
            m_tab = re.search(r"(\d{2,3})", tab_metin)
            min_puan = float(m_tab.group(1)) if m_tab and 40 <= int(m_tab.group(1)) <= 100 else (satir_sart["min_puan"] or genel_sart["min_puan"])

            # Yaş / doğum / tecrübe (satır öncelikli, yoksa genel ilan metni)
            yas_max = satir_sart["yas_max"] or genel_sart["yas_max"]
            if not yas_max and any(w in fold(unvan) for w in ("zabita", "itfaiye")):
                yas_max = 30
            dogum_min = satir_sart["dogum_min"] or genel_sart["dogum_min"]
            dogum_max = satir_sart["dogum_max"] or genel_sart["dogum_max"]
            tecrube_yil = satir_sart["tecrube_yil"] or genel_sart["tecrube_yil"]

            idx_global += 1
            kod = f"CSB-{duyuru['id']}-{idx_global}"
            kadro_satirlari.append({
                "kod": kod,
                "duzey": duzey,
                "kurum": kurum,
                "unvan": unvan,
                "sinif": sinif[:20] if sinif else None,
                "derece": derece,
                "istihdam": "YEREL YÖNETİMLER (ÇŞB)",
                "il": il_ad,
                "ilce": ilce_ad,
                "adet": adet,
                "nitelikler": sorted(nitler),
                "min_puan": min_puan,
                "yas_max": yas_max,
                "dogum_min": dogum_min,
                "dogum_max": dogum_max,
                "tecrube_yil": tecrube_yil,
            })

    return kadro_satirlari


def duyurulari_listele(session, proxy_mgr, max_sayfa=8):
    duyurular = []
    gorulen = set()
    for pno in range(1, max_sayfa + 1):
        r = proxy_mgr.get(session, f"{BASE_URL}/duyurular/{pno}", timeout=20)
        if r.status_code != 200:
            break
        soup = BeautifulSoup(r.text, "html.parser")
        yeni_bu_sayfa = 0
        for a in soup.select('a[href*="-duyuru-"]'):
            href = a.get("href") or ""
            m_id = re.search(r"-duyuru-(\d+)", href)
            if not m_id:
                continue
            did = m_id.group(1)
            if did in gorulen:
                continue
            gorulen.add(did)
            yeni_bu_sayfa += 1
            ham_txt = " ".join(a.get_text(" ").split())
            yayin_tarih = tr_tarih_bul(ham_txt)
            # Başlıktan baştaki tarih + gün adını temizle
            baslik = re.sub(
                r"^\d{1,2}\s+\S+\s+20\d\d\s+(?:Pazartesi|Salı|Çarşamba|Perşembe|Cuma|Cumartesi|Pazar)?\s*",
                "",
                ham_txt,
                flags=re.I,
            ).strip()
            duyurular.append({
                "id": did,
                "url": href if href.startswith("http") else BASE_URL + href,
                "baslik": baslik,
                "yayin_tarih": yayin_tarih,
            })
        if yeni_bu_sayfa == 0:
            break
    return duyurular


def ilan_dokumani_bul(session, proxy_mgr, detay_url):
    try:
        r = proxy_mgr.get(session, detay_url, timeout=20)
    except requests.RequestException:
        return None
    if r.status_code != 200:
        return None
    soup = BeautifulSoup(r.text, "html.parser")
    adaylar = []
    for a in soup.select("a[href]"):
        h = a.get("href") or ""
        if "webdosya.csb.gov.tr" not in h:
            continue
        if not re.search(r"\.(?:docx?|pdf)$", h, re.I):
            continue
        # Menüdeki sabit genel belgeleri atla
        if any(x in h.lower() for x in ("pusula-rne-i", "belediye-meclisi", "strateji", "rehber")):
            continue
        adaylar.append(h)
    # .docx öncelikli, yoksa .pdf
    for h in adaylar:
        if h.lower().endswith(".docx"):
            return h
    for h in adaylar:
        if h.lower().endswith(".pdf"):
            return h
    return None


def csb_temizle(db_yol=DB_YOL, gz_yol=GZ_YOL, dbjs_yol=None):
    db = sqlite3.connect(db_yol)
    sema_hazirla(db)
    ids = [r[0] for r in db.execute("SELECT id FROM yerlestirme WHERE ekleyen = 'csb'")]
    silinen_kadro = 0
    if ids:
        ph = ",".join("?" * len(ids))
        silinen_kadro = db.execute(f"SELECT COUNT(*) FROM kadro WHERE yerlestirme_id IN ({ph})", ids).fetchone()[0]
        db.execute(f"DELETE FROM kadro_nitelik WHERE kadro_id IN (SELECT id FROM kadro WHERE yerlestirme_id IN ({ph}))", ids)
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
        "islem": "csb_temizle",
        "silinen_ilan": len(ids),
        "silinen_kadro": silinen_kadro,
        "zaman": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


def tara_ve_ekle(rapor_only=False, sessiz=False, tetikleyen="otomatik", db_yol=DB_YOL, gz_yol=GZ_YOL, dbjs_yol=None):
    basla = time.time()
    ayar = ayar_oku()
    bugun = datetime.now().strftime("%Y-%m-%d")

    s = requests.Session()
    s.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"})

    # Sadece ÇŞB site ve doküman indirme istekleri TR proxy üzerinden gider
    proxy_mgr = CSBProxyYoneticisi()

    tum_duyurular = duyurulari_listele(s, proxy_mgr)
    db = sqlite3.connect(db_yol)
    sema_hazirla(db)
    sirali, gecerli_kodlar = nitelik_sozlugu_kur(db)

    mevcut = {
        r[0]
        for r in db.execute("SELECT kaynak_guid FROM yerlestirme WHERE ekleyen = 'csb' AND kaynak_guid IS NOT NULL")
    }

    yeni_eklenenler = []
    atlanan = {"alim_degil": 0, "iptal": 0, "zaten_var": 0, "dokuman_yok": 0, "tablo_yok": 0}

    for d in tum_duyurular:
        bf = fold(d["baslik"])
        if "iptal" in bf:
            atlanan["iptal"] += 1
            continue
        if not any(k in bf for k in ("alim ilani", "alimi ilani", "memur", "zabita", "itfaiye", "sozlesmeli personel")):
            atlanan["alim_degil"] += 1
            continue

        guid = f"csb-{d['id']}"
        if guid in mevcut:
            atlanan["zaten_var"] += 1
            continue

        doc_url = ilan_dokumani_bul(s, proxy_mgr, d["url"])
        if not doc_url:
            atlanan["dokuman_yok"] += 1
            continue

        try:
            dr = proxy_mgr.get(s, doc_url, timeout=25, verify=False)
            if dr.status_code != 200:
                atlanan["dokuman_yok"] += 1
                continue
            if doc_url.lower().endswith(".docx"):
                tablolar, paragraflar = docx_oku(dr.content)
            else:
                tablolar, paragraflar = pdf_oku(dr.content)
        except Exception:
            atlanan["dokuman_yok"] += 1
            continue

        kadrolar = tablo_ayristir(tablolar, paragraflar, d, sirali, gecerli_kodlar)
        if not kadrolar:
            atlanan["tablo_yok"] += 1
            continue

        bas_t, bit_t = basvuru_tarihleri_cikar(paragraflar)
        tarih = bas_t or d["yayin_tarih"] or bugun
        bitis_tarih = bit_t or d["yayin_tarih"] or tarih
        m_yil = re.match(r"^(20\d\d)", tarih)
        yil_val = int(m_yil.group(1)) if m_yil else datetime.now().year
        kont_top = sum(k["adet"] for k in kadrolar)
        eslesen = sum(1 for k in kadrolar if k["nitelikler"])

        yerl_id = None
        if not rapor_only:
            son_no = db.execute(
                "SELECT COALESCE(MAX(no), 0) FROM yerlestirme WHERE yil = ? AND kaynak = 'aciktan'",
                (yil_val,),
            ).fetchone()[0]
            cur = db.execute(
                """INSERT INTO yerlestirme(yil, no, ad, kaynak, tarih, bitis_tarih, url, ekleyen, kaynak_guid)
                   VALUES(?, ?, ?, 'aciktan', ?, ?, ?, 'csb', ?)""",
                (yil_val, son_no + 1, d["baslik"], tarih, bitis_tarih, d["url"], guid),
            )
            yerl_id = cur.lastrowid
            for k in kadrolar:
                nit_str = " ".join(k["nitelikler"])
                ara = fold(" ".join(filter(None, [k["kod"], k["kurum"], k["unvan"], k["il"], k["ilce"], nit_str])))
                kc = db.execute(
                    """INSERT INTO kadro(yerlestirme_id, kod, duzey, kurum, unvan, teskilat, istihdam, il, ilce,
                                         sinif, derece, adet, kontenjan, yerlesen, bos, taban, tavan, nitelikler, ara,
                                         min_puan, yas_max, dogum_min, dogum_max, tecrube_yil)
                       VALUES(?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        yerl_id, k["kod"], k["duzey"], k["kurum"], k["unvan"],
                        k["istihdam"], k["il"], k["ilce"], k["sinif"], k["derece"],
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
            "kurum": kadrolar[0]["kurum"],
            "ad": d["baslik"],
            "tarih": tarih,
            "bitis_tarih": bitis_tarih,
            "url": d["url"],
            "kadro": len(kadrolar),
            "kontenjan": kont_top,
            "eslesen": eslesen,
            "unvanlar": sorted({k["unvan"] for k in kadrolar})[:5],
        })

    if not rapor_only:
        db.commit()

    csb_toplam = db.execute("SELECT COUNT(*) FROM yerlestirme WHERE ekleyen = 'csb'").fetchone()[0]
    csb_acik = db.execute(
        "SELECT COUNT(*) FROM yerlestirme WHERE ekleyen = 'csb' AND (bitis_tarih IS NULL OR bitis_tarih >= ?)",
        (bugun,),
    ).fetchone()[0]
    csb_bitti = csb_toplam - csb_acik
    db.close()

    gz_ok = False
    if not rapor_only and yeni_eklenenler and gz_yol and ayar.get("atamalab_gz_guncelle", True):
        gz_ok = gz_guncelle(db_yol, gz_yol)
        if gz_ok and dbjs_yol:
            dbjs_cache_guncelle(dbjs_yol)

    tg_sonuc = {"ok": None, "atlandi": True}
    if not rapor_only and not sessiz:
        zaman_str = datetime.now().strftime("%d.%m.%Y %H:%M")
        satirlar = [
            f"🏛️ <b>AtamaLab · Yerel Yönetimler (ÇŞB) Taraması</b>",
            f"🕒 {zaman_str} ({'Manuel' if tetikleyen == 'manuel' else 'Otomatik'})",
            f"🔎 İncelenen duyuru: <b>{len(tum_duyurular)}</b>",
        ]
        if yeni_eklenenler:
            top_kont = sum(x["kontenjan"] for x in yeni_eklenenler)
            top_kadro = sum(x["kadro"] for x in yeni_eklenenler)
            satirlar.append(
                f"🆕 Yeni eklenen belediye ilanı: <b>{len(yeni_eklenenler)}</b> ({top_kadro} kadro · <b>{top_kont} kontenjan</b>)\n"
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
            satirlar.append("✅ Yeni belediye alım ilanı bulunamadı (tüm uygun ilanlar sistemde güncel).")
        satirlar.append(f"\n📊 ÇŞB Yerel arşivi: <b>{csb_toplam}</b> ilan (🟢 {csb_acik} başvuru açık · ⏹ {csb_bitti} süresi bitti)")
        tg_sonuc = telegram_gonder(ayar, "\n".join(satirlar))

    rapor = {
        "ok": True,
        "islem": "csb_rapor" if rapor_only else "csb_tara",
        "zaman": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "sure_sn": round(time.time() - basla, 2),
        "incelenen_duyuru": len(tum_duyurular),
        "yeni_ilan": len(yeni_eklenenler),
        "yeni_kadro": sum(x["kadro"] for x in yeni_eklenenler),
        "yeni_kontenjan": sum(x["kontenjan"] for x in yeni_eklenenler),
        "atlanan": atlanan,
        "csb_toplam": csb_toplam,
        "csb_acik": csb_acik,
        "csb_bitti": csb_bitti,
        "gz_guncellendi": gz_ok,
        "telegram": tg_sonuc,
        "eklenen_ozet": yeni_eklenenler,
    }
    if not rapor_only:
        LOG_YOL.write_text(json.dumps(rapor, ensure_ascii=False, indent=2), encoding="utf-8")
    return rapor


def main():
    ap = argparse.ArgumentParser(description="AtamaLab ÇŞB Yerel Yönetimler İlan Botu")
    ap.add_argument("--rapor", action="store_true")
    ap.add_argument("--sessiz", action="store_true")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--manuel", action="store_true")
    ap.add_argument("--temizle", action="store_true")
    ap.add_argument("--gz-yol", default="")
    ap.add_argument("--dbjs-yol", default="")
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
            sonuc = csb_temizle(db_yol=db_yol, gz_yol=gz_yol, dbjs_yol=dbjs_yol)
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
        if sonuc["islem"] == "csb_temizle":
            print(f"Temizlendi: {sonuc['silinen_ilan']} ÇŞB ilanı, {sonuc['silinen_kadro']} kadro silindi.")
        else:
            print(f"=== ATAMALAB ÇŞB YEREL YÖNETİMLER ({sonuc['islem'].upper()}) ===")
            print(f"Süre: {sonuc['sure_sn']} sn | İncelenen duyuru: {sonuc['incelenen_duyuru']}")
            print(f"Yeni ilan: {sonuc['yeni_ilan']} | Kadro: {sonuc['yeni_kadro']} | Kontenjan: {sonuc['yeni_kontenjan']}")
            print(f"Atlanan: {sonuc['atlanan']}")
            print(f"ÇŞB toplam: {sonuc['csb_toplam']} (Açık: {sonuc['csb_acik']}, Bitti: {sonuc['csb_bitti']})")
            for y in sonuc["eklenen_ozet"][:20]:
                print(f"  + [{tarih_tr(y['tarih'])} -> {tarih_tr(y['bitis_tarih'])}] {y['kurum'][:36]} | {y['kadro']} kadro · {y['kontenjan']} kişi (eşleşen: {y['eslesen']}/{y['kadro']})")


if __name__ == "__main__":
    main()