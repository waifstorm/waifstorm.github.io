#!/usr/bin/env python3
"""
kariyerkapisi_2026.json dosyasındaki KPSS ile yapılan AÇIKTAN alımları ayrıştırır,
ÖSYM nitelik kodlarıyla yüksek doğrulukla eşleştirir ve isteğe bağlı olarak
site/data/kpss.sqlite veritabanına kaynak='aciktan' olarak ekler.

Deneme (DB'ye yazmadan rapor):  .venv\\Scripts\\python.exe kariyer_ekle.py --rapor
Veritabanına ekle:              .venv\\Scripts\\python.exe kariyer_ekle.py
"""
import argparse
import json
import re
import sqlite3
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

KOK = Path(__file__).resolve().parent
JSON_YOL = KOK / "kariyerkapisi_tumu.json"
DB = KOK / "site" / "data" / "kpss.sqlite"

_TR = str.maketrans({"İ": "i", "I": "i", "ı": "i", "Ş": "s", "ş": "s", "Ğ": "g", "ğ": "g",
                     "Ü": "u", "ü": "u", "Ö": "o", "ö": "o", "Ç": "c", "ç": "c",
                     "Â": "a", "â": "a", "Î": "i", "î": "i", "Û": "u", "û": "u"})


def fold(s):
    s = (s or "").translate(_TR).lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def bbcode_temizle(s):
    if not s:
        return ""
    s = re.sub(r"\[/?[a-zA-Z0-9]+(?:=[^\]]*)?\]", " ", s)
    s = s.replace("\xa0", " ").replace("&nbsp;", " ")
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip()


ILLER = [
    "ADANA", "ADIYAMAN", "AFYONKARAHİSAR", "AĞRI", "AKSARAY", "AMASYA", "ANKARA", "ANTALYA",
    "ARDAHAN", "ARTVİN", "AYDIN", "BALIKESİR", "BARTIN", "BATMAN", "BAYBURT", "BİLECİK",
    "BİNGÖL", "BİTLİS", "BOLU", "BURDUR", "BURSA", "ÇANAKKALE", "ÇANKIRI", "ÇORUM",
    "DENİZLİ", "DİYARBAKIR", "DÜZCE", "EDİRNE", "ELAZIĞ", "ERZİNCAN", "ERZURUM", "ESKİŞEHİR",
    "GAZİANTEP", "GİRESUN", "GÜMÜŞHANE", "HAKKARİ", "HATAY", "IĞDIR", "ISPARTA", "İSTANBUL",
    "İZMİR", "KAHRAMANMARAŞ", "KARABÜK", "KARAMAN", "KARS", "KASTAMONU", "KAYSERİ", "KIRIKKALE",
    "KIRKLARELİ", "KIRŞEHİR", "KİLİS", "KOCAELİ", "KONYA", "KÜTAHYA", "MALATYA", "MANİSA",
    "MARDİN", "MERSİN", "MUĞLA", "MUŞ", "NEVŞEHİR", "NİĞDE", "ORDU", "OSMANİYE",
    "RİZE", "SAKARYA", "SAMSUN", "SİİRT", "SİNOP", "SİVAS", "ŞANLIURFA", "ŞIRNAK",
    "TEKİRDAĞ", "TOKAT", "TRABZON", "TUNCELİ", "UŞAK", "VAN", "YALOVA", "YOZGAT", "ZONGULDAK",
]
IL_FOLD = {fold(il): il for il in ILLER}
IL_FOLD["afyon"] = "AFYONKARAHİSAR"
IL_FOLD["icel"] = "MERSİN"
IL_FOLD["maras"] = "KAHRAMANMARAŞ"
IL_FOLD["urfa"] = "ŞANLIURFA"
IL_FOLD["antep"] = "GAZİANTEP"
# Uzun isimler önce eşleşsin (örn. kahramanmaras > maras)
IL_KEYS = sorted(IL_FOLD.keys(), key=len, reverse=True)
IL_RE = re.compile(r"(?<![a-z0-9])(" + "|".join(re.escape(k) for k in IL_KEYS) + r")(?![a-z0-9])")


def il_bul(yer, kurum=""):
    """Kontenjan yer bilgisinden (il, ilce) döndürür."""
    yer = (yer or "").strip()
    ilce = None
    if "/" in yer:
        parca = [p.strip() for p in yer.split("/") if p.strip()]
        if len(parca) >= 2:
            m0 = IL_RE.search(fold(parca[0]))
            if m0:
                il = IL_FOLD[m0.group(1)]
                ilce_ham = parca[1]
                if fold(ilce_ham) != fold(il) and "teskilat" not in fold(ilce_ham):
                    ilce = ilce_ham[:60]
                return il, ilce
    for kaynak in (yer, kurum):
        f = fold(kaynak)
        m = IL_RE.search(f)
        if m:
            return IL_FOLD[m.group(1)], ilce
    if "bakanlik merkez" in fold(yer) or "merkez teskilat" in fold(yer):
        return "ANKARA", "MERKEZ"
    return None, None


ATLA_TUR = ("merkezi yerlestirme", "gorevde yukselme", "unvan degisikligi", "yurt disi egitim", "yeterlik sinavi", "akademik")
ATLA_UNVAN = ("arastirma gorevlisi", "ogretim uyesi", "ogretim gorevlisi", "doktor ogretim", "profesor", "docent", "okutman")


def duzey_bul(metin):
    f = fold(metin)
    # 0. Önce açık mezuniyet cümlesi (genel metinde P3/P93/P94 hepsi geçebiliyor)
    m_onl = bool(re.search(r"on\s?lisans program\w* (?:nin )?(?:birinden )?mezun|meslek yuksek\s?okul\w*.*mezun", f))
    m_orta = bool(re.search(r"ortaogretim kurumlar\w*.*mezun|lise ve dengi.*mezun|lise veya dengi.*mezun|ortaogretim mezunu", f))
    f_no_onl = re.sub(r"\bon\s?lisans\b", " ", f)
    m_lis = bool(re.search(r"\blisans program\w* (?:nin )?(?:birinden )?mezun|\blisans mezunu|fakultelerin.*mezun", f_no_onl))
    if m_onl and not m_lis and not m_orta:
        return "onlisans"
    if m_orta and not m_onl and not m_lis:
        return "ortaogretim"
    if m_lis and not m_onl and not m_orta:
        return "lisans"

    # 1. KPSS puan türü
    has_94 = bool(re.search(r"\b(?:kpss\s*)?p\s*94\b", f))
    has_93 = bool(re.search(r"\b(?:kpss\s*)?p\s*93\b", f))
    has_p3 = bool(re.search(r"\b(?:kpss\s*)?p\s*(?:[1-9]|[1-4][0-9])\b", f))
    if has_94 and not has_93 and not has_p3:
        return "ortaogretim"
    if has_93 and not has_94 and not has_p3:
        return "onlisans"
    if has_p3 and not has_93 and not has_94:
        return "lisans"

    # 2. Genel metin ipuçları
    has_orta = bool(re.search(r"\b(?:ortaogretim|lise ve dengi|lise mezunu|meslek lisesi|teknik lise|lise veya dengi)\b", f))
    has_onl = bool(re.search(r"\b(?:on\s?lisans|meslek yuksek\s?okul|myo)\b", f))
    has_lis = bool(re.search(r"\b(?:lisans|dort yillik|4 yillik|fakultelerin|yuksekogretim kurumlarinin.*bolum)\b", f_no_onl))
    if has_94:
        return "ortaogretim"
    if has_93:
        return "onlisans"
    if has_p3:
        return "lisans"
    if has_onl and not has_lis:
        return "onlisans"
    if has_orta and not has_onl and not has_lis:
        return "ortaogretim"
    if has_lis:
        return "lisans"
    if has_onl:
        return "onlisans"
    if has_orta:
        return "ortaogretim"
    return None


def nitelik_sozlugu_kur(db):
    """(duzey -> [(folded_phrase, set(nitelik_kod))]) uzunluktan kısaya sıralı sözlük üretir."""
    harita = defaultdict(lambda: defaultdict(set))
    gecerli_kodlar = defaultdict(set)

    # 1. nitelik_genel açıklamalarından
    for kod, duzey, ack in db.execute("SELECT kod, duzey, aciklama FROM nitelik_genel WHERE duzey IN ('ortaogretim','onlisans','lisans')"):
        gecerli_kodlar[duzey].add(kod)
        if kod in ("2001", "3001", "4001"):
            continue
        s = re.sub(r"\s*(?:önlisans|lisans)\s+program(?:ı|ları)(?:nın birinden|ndan)\s+mezun\s+olmak\.?$", "", ack or "", flags=re.I)
        s = re.sub(r"^Ortaöğretim\s+Kurumlarının\s+", "", s, flags=re.I)
        s = re.sub(r"\s+(?:Alanı\s+ve\s+Dalları|Dalından|Alanından)\s*(?:ndan)?\s*mezun\s+olmak\.?$", "", s, flags=re.I)
        for parca in re.split(r",|\bveya\b", s, flags=re.I):
            p = re.sub(r"\s+(?:alanı ve dalları|alanı|dalı|bölümü|programı)$", "", parca.strip(), flags=re.I)
            fp = fold(p)
            if len(fp) >= 4 and fp not in ("alan", "dali", "bolum", "program", "mezun", "olmak", "diger", "genel"):
                harita[duzey][fp].add(kod)

    # 2. program -> nitelik_alan eşleşmelerinden
    alan_nit = defaultdict(set)
    for nkod, akod in db.execute("SELECT DISTINCT nitelik_kod, alan_kod FROM nitelik_alan"):
        alan_nit[akod].add(nkod)
    for duzey, akod, ad in db.execute("SELECT duzey, kod, ad FROM program WHERE duzey IN ('ortaogretim','onlisans','lisans')"):
        hane = {"ortaogretim": "2", "onlisans": "3", "lisans": "4"}[duzey]
        fp = fold(ad)
        if len(fp) < 4:
            continue
        for nkod in alan_nit.get(akod, ()):
            if nkod.startswith(hane) and nkod not in ("2001", "3001", "4001"):
                harita[duzey][fp].add(nkod)

    # Uzunluktan kısaya sıralı (uzun ifade önce eşleşip maskelenir -> yanlış alt eşleşme olmaz)
    sirali = {}
    for duzey, d in harita.items():
        sirali[duzey] = sorted(d.items(), key=lambda x: len(x[0]), reverse=True)
    return sirali, gecerli_kodlar


def nitelik_eslestir(metin, duzey, sirali, gecerli_kodlar):
    if not duzey:
        return []
    f = fold(metin)
    bulunan = set()

    # 1. Metinde açıkça geçen geçerli 4 haneli ÖSYM nitelik kodları (yıl olan 2020-2029 hariç)
    for m in re.findall(r"(?<!\d)(\d{4})(?!\d)", metin):
        if m in gecerli_kodlar[duzey] and not (2000 <= int(m) <= 2035 and m != "2001"):
            bulunan.add(m)

    # 2. "Herhangi bir ..." genel kodları
    if duzey == "ortaogretim" and re.search(r"herhangi bir ortaogretim|ortaogretim kurumlarinin herhangi|ortaogretim.*lise.*mezun|lise veya dengi|lise ve dengi|en az lise|ortaogretim mezunu|lise mezunu", f):
        bulunan.add("2001")
    if duzey == "onlisans" and re.search(r"herhangi bir on\s?lisans|on\s?lisans programlarinin herhangi|en az on\s?lisans|on\s?lisans mezunu|on\s?lisans duzeyinde.*mezun", f):
        bulunan.add("3001")
    if duzey == "lisans" and re.search(r"herhangi bir lisans|lisans programlarinin herhangi|dort yillik.*herhangi bir|en az lisans|lisans mezunu", f):
        bulunan.add("4001")

    # 3. Bölüm / program adı eşleştirme (en uzun ifade önce, eşleşen maskelenir)
    # Çok genel veya başka kelimelerle karışabilecek tek kelimelik jenerik terimleri atla
    YASAK_TEK = {"tarih", "fizik", "kimya", "sanat", "muzik", "resim", "spor", "saglik", "egitim", "ticaret", "turizm", "iletisim", "hizmet", "teknik", "yonetim", "isletme", "maliye", "iktisat", "hukuk", "adalet", "biyoloji", "istatistik", "matematik", "cografya", "felsefe", "sosyoloji", "psikoloji", "hemsirelik", "ebelik", "diyaliz", "anestezi", "radyoloji", "ascilik", "lojistik", "ilahiyat", "mimarlik"}
    # Not: yukarıdaki tek kelimelik gerçek bölüm adları (hukuk, işletme, maliye, iktisat, hemşirelik, diyaliz vb.)
    # sadece "bölümü / programı / mezunu / fakültesi / önlisans / lisans" bağlamında geçiyorsa kabul edilsin,
    # "tarih" ("başvuru tarihi"), "sağlık" ("sağlık raporu"), "hizmet" ("hizmet süresi") gibi yanlış eşleşmeleri engellemek için:
    SAHTE_KELIME = {"tarih", "saglik", "hizmet", "egitim", "iletisim", "yonetim", "teknik", "sanat", "spor", "ticaret", "turizm"}

    calisma = " " + f + " "
    for phrase, kodlar in sirali.get(duzey, ()):
        if phrase in SAHTE_KELIME:
            # Sadece "tarih lisans programından" / "tarih bölümünden" gibi açık eğitim bağlamında eşleştir
            pat = r" " + re.escape(phrase) + r" (?:lisans|on\s?lisans|bolum|program|fakulte|yuksekokul)"
            if re.search(pat, calisma):
                bulunan.update(kodlar)
            continue
        hedef = " " + phrase + " "
        if hedef in calisma:
            bulunan.update(kodlar)
            calisma = calisma.replace(hedef, " ### ")

    # Spesifik bölüm eşleştiyse ve metinde açıkça "herhangi bir" demiyorsa genel kodu çıkar
    if len(bulunan) > 1:
        if "2001" in bulunan and "herhangi bir" not in f:
            bulunan.discard("2001")
        if "3001" in bulunan and "herhangi bir" not in f:
            bulunan.discard("3001")
        if "4001" in bulunan and "herhangi bir" not in f:
            bulunan.discard("4001")

    return sorted(bulunan)


UNVAN_YEDEK = {
    ("lisans", "hemsire"): ["4605"],
    ("lisans", "ebe"): ["4603"],
    ("lisans", "diyetisyen"): ["4797"],
    ("lisans", "psikolog"): ["4131"],
    ("lisans", "avukat"): ["4419"],
    ("lisans", "fizyoterapist"): ["4587"],
    ("lisans", "eczaci"): ["4597"],
    ("lisans", "veteriner hekim"): ["4609"],
    ("lisans", "mimar"): ["4747"],
    ("lisans", "biyolog"): ["4571"],
    ("lisans", "kimyager"): ["4561"],
    ("lisans", "sosyal calismaci"): ["4148"],
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rapor", action="store_true", help="DB'ye yazmadan eşleştirme raporu göster")
    args = ap.parse_args()

    veri = json.load(open(JSON_YOL, encoding="utf-8"))
    db = sqlite3.connect(DB)
    sirali, gecerli_kodlar = nitelik_sozlugu_kur(db)

    eklenecek_ilanlar = []
    atlanan_sebep = Counter()
    toplam_kadro = 0
    toplam_kont = 0
    eslesen_kadro = 0
    duzey_dagilim = Counter()
    ornekler = []
    eslesmeyen_ornek = []

    for item in veri["ilanlar"]:
        il = item["ilan"]
        if il.get("ilanTipi") != 1:
            atlanan_sebep["ilanTipi!=1 (dış bağlantı/ÖSYM/İŞKUR)"] += 1
            continue
        tur_f = fold(il.get("ilanTuru") or "")
        if any(a in tur_f for a in ATLA_TUR):
            atlanan_sebep["ilanTuru hariç"] += 1
            continue
        baslik_f = fold(il.get("ilanBaslik") or "")
        if any(a in baslik_f for a in ATLA_UNVAN):
            atlanan_sebep["akademik ilan"] += 1
            continue

        pozlar = item.get("pozisyonlar") or []
        kadro_satirlari = []
        for idx_p, p in enumerate(pozlar, 1):
            unvan = (p.get("unvan") or p.get("ilanBaslik") or "").strip().replace("\xa0", " ")
            if any(a in fold(unvan) for a in ATLA_UNVAN):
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
                nitler = UNVAN_YEDEK.get((duzey, fold(unvan)), [])

            for idx_k, k in enumerate(kont_list, 1):
                adet = int(k.get("kontenjan") or 0)
                if adet <= 0:
                    continue
                yer = (k.get("il") or "").strip()
                il_ad, ilce_ad = il_bul(yer, il.get("kurumAdi") or "")
                kurum_ad = (il.get("kurumAdi") or "").strip()
                # Eğer yer bilgisi spesifik bir birim/müdürlükse (örn. AĞRI İL TARIM VE ORMAN MÜDÜRLÜĞÜ), kurum olarak daha açıklayıcı
                if yer and "/" not in yer and len(yer) > 15 and fold(yer) != fold(il_ad or ""):
                    kurum_goster = f"{kurum_ad} — {yer}" if fold(kurum_ad) not in fold(yer) else yer
                else:
                    kurum_goster = kurum_ad

                kod = f"KK{str(il.get('basTarih') or '2026')[2:4]}-{str(il.get('guid') or '')[:8]}-{idx_p}-{idx_k}"
                kadro_satirlari.append({
                    "kod": kod, "duzey": duzey, "kurum": kurum_goster, "unvan": unvan,
                    "istihdam": (il.get("ilanTuru") or "AÇIKTAN ALIM").strip(" ,"),
                    "il": il_ad, "ilce": ilce_ad, "adet": adet, "nitelikler": nitler,
                    "metin_ozet": metin[:180],
                })
                toplam_kadro += 1
                toplam_kont += adet
                duzey_dagilim[duzey or "belirsiz"] += 1
                if nitler:
                    eslesen_kadro += 1
                    if len(ornekler) < 12:
                        ornekler.append((il.get("kurumAdi"), unvan, duzey, il_ad, adet, nitler, metin[:110]))
                else:
                    if len(eslesmeyen_ornek) < 12:
                        eslesmeyen_ornek.append((il.get("kurumAdi"), unvan, duzey, metin[:130]))

        if kadro_satirlari:
            tarih = str(il.get("basTarih") or il.get("bitTarih") or "")[:10]
            m_yil = re.match(r"^(20\d\d)", tarih)
            yil_val = int(m_yil.group(1)) if m_yil else 2026
            eklenecek_ilanlar.append({
                "guid": il.get("guid"),
                "yil": yil_val,
                "kurum": (il.get("kurumAdi") or "").strip(),
                "baslik": (il.get("ilanBaslik") or "").strip(),
                "tarih": tarih,
                "url": f"https://kariyerkapisi.gov.tr/Ilanlar/UyeIlanDetay?i={il.get('guid')}",
                "kadrolar": kadro_satirlari,
            })

    yil_ozet = defaultdict(lambda: [0, 0, 0])
    for iln in eklenecek_ilanlar:
        yil_ozet[iln["yil"]][0] += 1
        yil_ozet[iln["yil"]][1] += len(iln["kadrolar"])
        yil_ozet[iln["yil"]][2] += sum(k["adet"] for k in iln["kadrolar"])

    print(f"=== KARİYER KAPISI TÜM ARŞİV (2021–2026) KPSS AÇIKTAN ALIM RAPORU ===")
    print(f"JSON hataları: {len(veri.get('hatalar', []))}")
    print(f"Atlanan ilanlar: {dict(atlanan_sebep)}")
    print(f"Eklenecek KPSS açıktan ilan: {len(eklenecek_ilanlar)}")
    print(f"Toplam kadro satırı: {toplam_kadro} | Toplam kontenjan: {toplam_kont}")
    print(f"Nitelik kodu eşleşen kadro: {eslesen_kadro}/{toplam_kadro} (%{eslesen_kadro*100/max(1,toplam_kadro):.1f})")
    print(f"Düzey dağılımı: {dict(duzey_dagilim)}")
    print("Yıl yıl dağılım:")
    for y in sorted(yil_ozet.keys(), reverse=True):
        a, b, c = yil_ozet[y]
        print(f"  {y}: {a:>4} ilan · {b:>5} kadro · {c:>6} kontenjan")
    print("\nÖrnek eşleşmeler:")
    for o in ornekler:
        print(f"  [{o[2]}] {o[1]} | {o[3]} ({o[4]} kişi) -> {o[5][:6]} | {o[6]}")
    print("\nEşleşmeyen örnekler:")
    for o in eslesmeyen_ornek:
        print(f"  [{o[2]}] {o[1]} ({o[0]}) | {o[3]}")

    if args.rapor:
        db.close()
        return

    # Schema güncelle (kaynak, tarih, url sütunları yoksa ekle)
    cols = {r[1] for r in db.execute("PRAGMA table_info(yerlestirme)")}
    if "kaynak" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN kaynak TEXT NOT NULL DEFAULT 'osym'")
    if "tarih" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN tarih TEXT")
    if "url" not in cols:
        db.execute("ALTER TABLE yerlestirme ADD COLUMN url TEXT")
    db.execute("CREATE INDEX IF NOT EXISTS ix_yerl_kaynak ON yerlestirme(kaynak, yil)")

    # Eski tüm açıktan kayıtlarını temizle (tekrar çalıştırılabilir olsun)
    eski_ids = [r[0] for r in db.execute("SELECT id FROM yerlestirme WHERE kaynak='aciktan'")]
    if eski_ids:
        ph = ",".join("?" * len(eski_ids))
        db.execute(f"DELETE FROM kadro_nitelik WHERE kadro_id IN (SELECT id FROM kadro WHERE yerlestirme_id IN ({ph}))", eski_ids)
        db.execute(f"DELETE FROM kadro WHERE yerlestirme_id IN ({ph})", eski_ids)
        db.execute(f"DELETE FROM yerlestirme WHERE id IN ({ph})", eski_ids)

    # Yeni kayıtları ekle (yıl içinde tarihe göre eskiden yeniye numaralandır)
    eklenecek_ilanlar.sort(key=lambda x: (x["yil"], x["tarih"]))
    yil_sayac = Counter()
    for ilan in eklenecek_ilanlar:
        yil_sayac[ilan["yil"]] += 1
        no = yil_sayac[ilan["yil"]]
        cur = db.execute(
            "INSERT INTO yerlestirme(yil, no, ad, kaynak, tarih, url) VALUES(?, ?, ?, 'aciktan', ?, ?)",
            (ilan["yil"], no, ilan["baslik"], ilan["tarih"], ilan["url"])
        )
        yid = cur.lastrowid
        for r in ilan["kadrolar"]:
            ck = db.execute(
                """INSERT INTO kadro(yerlestirme_id, kod, duzey, kurum, unvan, istihdam, il, ilce, teskilat,
                   sinif, derece, adet, nitelikler, kontenjan, yerlesen, bos, taban, tavan, ara)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (yid, r["kod"], r["duzey"], r["kurum"], r["unvan"], r["istihdam"],
                 r["il"], r["ilce"], None, None, None,
                 r["adet"], " ".join(r["nitelikler"]), r["adet"], None, None, None, None,
                 fold(f"{r['kurum']} {r['unvan']} {r['il'] or ''} {r['ilce'] or ''}"))
            )
            kid = ck.lastrowid
            if r["nitelikler"]:
                db.executemany("INSERT OR IGNORE INTO kadro_nitelik(kadro_id, kod) VALUES(?,?)",
                               [(kid, nk) for nk in r["nitelikler"]])

    db.commit()
    db.execute("ANALYZE")
    db.close()
    print(f"\nVeritabanına eklendi: {len(eklenecek_ilanlar)} açıktan ilan, {toplam_kadro} kadro, {toplam_kont} kontenjan.")


if __name__ == "__main__":
    main()
