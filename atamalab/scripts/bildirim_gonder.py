#!/usr/bin/env python3
"""
AtamaLab — Kişiye Özel Yeni İlan E-Posta Bildirim Motoru
Yeni eklenen Kariyer Kapısı ve ÇŞB Yerel Yönetimler ilanlarını Supabase'deki
kullanıcı profilleriyle (düzey, bölüm, bölüm bazlı SGK tecrübe, cinsiyet, yaş,
doğum tarihi, puan, ehliyet, özel güvenlik, sertifika) birebir eşleştirir ve
yalnızca ilgili kullanıcıya tek bir şık HTML özet e-posta gönderir.

Kullanım:
  python bildirim_gonder.py --ids 1401,1402
  python bildirim_gonder.py --gz-yol atamalab/data/kpss.sqlite.gz --ids 1401,1402
  python bildirim_gonder.py --test-email ornek@gmail.com   # Mevcut açık ilanlarla test maili
"""
import argparse
import gzip
import json
import os
import re
import shutil
import smtplib
import sqlite3
import sys
import tempfile
from datetime import date, datetime
from email.header import Header
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

import requests

sys.stdout.reconfigure(encoding="utf-8")

KOK = Path(__file__).resolve().parent
DB_YOL = KOK / "site" / "data" / "kpss.sqlite"
AYAR_YOL = KOK / "bot_ayar.json"

SUPABASE_URL = "https://vxscmtijzmipoafevdsm.supabase.co"
SITE_URL = "https://waifstorm.github.io/atamalab/"

DUZEY_HERHANGI = {"lisans": "4001", "onlisans": "3001", "ortaogretim": "2001"}
GUVENLIK_KODLAR = {
    "yok": [],
    "silahsiz": ["6551", "7303"],
    "silahli": ["6551", "7303", "7304"],
}

sys.path.insert(0, str(KOK))
from kariyer_ekle import fold


def ayar_oku():
    ayar = {}
    if AYAR_YOL.is_file():
        ayar = json.loads(AYAR_YOL.read_text(encoding="utf-8"))
    for env_k, cfg_k in [
        ("SUPABASE_SECRET_KEY", "supabase_secret_key"),
        ("SMTP_EMAIL", "smtp_email"),
        ("SMTP_APP_PASSWORD", "smtp_app_password"),
    ]:
        if os.environ.get(env_k):
            ayar[cfg_k] = os.environ[env_k].strip()
    return ayar


def tarih_tr(iso_str):
    s = str(iso_str or "")
    return f"{s[8:10]}.{s[5:7]}.{s[0:4]}" if len(s) >= 10 else "—"


def yas_hesapla(dogum):
    if not dogum or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(dogum)):
        return None
    try:
        y, m, d = map(int, str(dogum).split("-"))
        bugun = date.today()
        yas = bugun.year - y - ((bugun.month, bugun.day) < (m, d))
        return yas if 0 <= yas < 120 else None
    except Exception:
        return None


def kullanici_tum_kodlar(u):
    duzey = u.get("duzey") or "onlisans"
    herhangi = DUZEY_HERHANGI.get(duzey, "3001")
    bolumler = [str(x) for x in (u.get("bolumler") or [])]
    egitim = sorted(set(bolumler + [herhangi]))

    ozel = set()
    ozel.add("1103" if u.get("cinsiyet") == "kadin" else "1101")

    eh = [str(x) for x in (u.get("ehliyetler") or [])]
    ozel.update(eh)
    if any(k in eh for k in ("6507", "6508", "6510", "6511", "6512", "6514", "6517")):
        ozel.add("6506")
    if any(k in eh for k in ("6510", "6511")):
        ozel.add("6508")
    if any(k in eh for k in ("6514", "6517")):
        ozel.add("6512")
    if "6504" in eh:
        ozel.add("6503")

    ozel.update(GUVENLIK_KODLAR.get(u.get("guvenlik") or "yok", []))

    sert = [str(x) for x in (u.get("sertifikalar") or [])]
    ozel.update(sert)
    yds = ["7107", "7109", "7111", "7113", "7115"]
    for idx, yk in enumerate(yds):
        if yk in sert:
            ozel.update(yds[idx:])
            break
    if "7165" in sert:
        ozel.add("7163")

    ozel.update(str(x) for x in (u.get("ozel_kodlar") or []))
    return set(egitim), ozel


def kadro_uygun_mu(u, kadro, egitim_set, ozel_set):
    if (kadro.get("duzey") or "") != (u.get("duzey") or "onlisans"):
        return False
    nits = set(str(kadro.get("nitelikler") or "").split())
    if not (nits & egitim_set):
        return False

    # Yaş / doğum tarihi
    dogum = str(u.get("dogum_tarihi") or "").strip()
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", dogum):
        if kadro.get("dogum_min") and dogum < str(kadro["dogum_min"]):
            return False
        if kadro.get("dogum_max") and dogum > str(kadro["dogum_max"]):
            return False
        if kadro.get("yas_max"):
            yas = yas_hesapla(dogum)
            if yas is not None and yas >= int(kadro["yas_max"]):
                return False

    # Min KPSS puanı
    if kadro.get("min_puan") is not None and u.get("kpss_puan") is not None:
        if float(u["kpss_puan"]) < float(kadro["min_puan"]):
            return False

    # Bölüm bazlı SGK tecrübe
    if kadro.get("tecrube_yil"):
        gereken = int(kadro["tecrube_yil"])
        bt = u.get("bolum_tecrube") or {}
        bolumler = [str(x) for x in (u.get("bolumler") or [])]
        eslesen_bol = [b for b in bolumler if b in nits]
        if eslesen_bol:
            sahip = max(int(bt.get(b, 0) or 0) for b in eslesen_bol)
        else:
            sahip = int(u.get("tecrube_yil") or 0)
        if sahip < gereken:
            return False

    # Cinsiyet
    if u.get("cinsiyet") == "erkek" and "1103" in nits:
        return False
    if u.get("cinsiyet") == "kadin" and "1101" in nits:
        return False

    # Ehliyet
    eh_istenen = [c for c in nits if c.isdigit() and 6501 <= int(c) <= 6517]
    if eh_istenen and not any(c in ozel_set for c in eh_istenen):
        return False
    if "6519" in nits and "6519" not in ozel_set:
        return False

    # Güvenlik
    unvan_f = fold(kadro.get("unvan") or "")
    if "7304" in nits and "7304" not in ozel_set:
        return False
    if ("6551" in nits or "7303" in nits or "guvenlik gorevlisi" in unvan_f) and "6551" not in ozel_set:
        return False

    # Sertifikalar & YDS
    for ck in ("6225", "6297", "6251", "6205", "6233", "6257", "6253", "7163", "7165", "7205", "7107", "7109", "7111", "7113", "7115"):
        if ck in nits and ck not in ozel_set:
            return False

    return True


def supabase_profilleri_cek(secret_key, sadece_email=None):
    headers = {
        "apikey": secret_key,
        "Authorization": f"Bearer {secret_key}",
        "Accept": "application/json",
    }
    url = f"{SUPABASE_URL}/rest/v1/profiller?select=*"
    if sadece_email:
        url += f"&email=eq.{requests.utils.quote(sadece_email.lower().strip())}"
    r = requests.get(url, headers=headers, timeout=20)
    r.raise_for_status()
    rows = r.json()
    # mail_bildirim sütunu yoksa varsayılan True kabul et
    return [u for u in rows if u.get("email") and u.get("mail_bildirim", True) is not False]


def mail_html_olustur(u, ilan_gruplari):
    ad = (u.get("ad") or "Aday").strip()
    toplam_ilan = len(ilan_gruplari)
    toplam_kont = sum(g["kont"] for g in ilan_gruplari)

    kartlar = []
    for g in ilan_gruplari[:20]:
        b = g["bilgi"]
        kaynak_etiket = "🏛️ Yerel Yönetimler ÇŞB" if b["ekleyen"] == "csb" else "📌 Kariyer Kapısı"
        unvanlar = ", ".join(sorted({k["unvan"] for k in g["kadrolar"] if k.get("unvan")})[:4])
        iller = ", ".join(sorted({k["il"] for k in g["kadrolar"] if k.get("il")})[:4]) or "Türkiye Geneli"
        ilan_url = b.get("url") or SITE_URL
        kartlar.append(
            f"""
            <div style="background:#151b2b;border:1px solid #263046;border-radius:12px;padding:16px 18px;margin-bottom:12px;">
              <div style="font-size:12px;color:#fb7185;font-weight:700;margin-bottom:4px;">{kaynak_etiket} · Son Başvuru: {tarih_tr(b.get('bitis_tarih'))}</div>
              <div style="font-size:15px;font-weight:700;color:#ffffff;margin-bottom:6px;">{b['yad']}</div>
              <div style="font-size:13px;color:#cbd5e1;line-height:1.5;">
                <b>Ünvan:</b> {unvanlar}<br>
                <b>İl:</b> {iller} · <b>Kontenjan:</b> {g['kont']} kişi ({len(g['kadrolar'])} kadro)
              </div>
              <div style="margin-top:10px;">
                <a href="{ilan_url}" style="display:inline-block;background:#e11d48;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:8px 14px;border-radius:8px;">İlanı İncele ↗</a>
              </div>
            </div>
            """
        )

    return f"""<!doctype html>
<html lang="tr">
<body style="margin:0;padding:20px;background:#0b1120;font-family:Inter,Segoe UI,Arial,sans-serif;color:#f1f5f9;">
  <div style="max-width:620px;margin:0 auto;background:#111827;border:1px solid #1e293b;border-radius:16px;padding:24px;">
    <div style="font-size:20px;font-weight:800;color:#ffffff;margin-bottom:6px;">
      🧪 Atama<span style="color:#fb7185;">Lab</span> · Yeni İlan Bildirimi
    </div>
    <p style="color:#cbd5e1;font-size:14px;line-height:1.6;margin:0 0 18px;">
      Merhaba <b>{ad}</b>, profilindeki KPSS düzeyi, bölüm, yaş, ehliyet ve belgelerine uyan
      <b>{toplam_ilan} yeni ilan</b> (toplam <b>{toplam_kont} kontenjan</b>) yayınlandı!
    </p>
    {''.join(kartlar)}
    <div style="text-align:center;margin-top:20px;">
      <a href="{SITE_URL}#/bana-uygun" style="display:inline-block;background:#1e293b;color:#f8fafc;border:1px solid #334155;text-decoration:none;font-weight:700;font-size:13px;padding:10px 18px;border-radius:10px;">AtamaLab'da Tüm Uygun İlanları Gör →</a>
    </div>
    <p style="color:#64748b;font-size:11.5px;text-align:center;margin:20px 0 0;">
      Bu bildirim AtamaLab hesabında e-posta uyarıları açık olduğu için gönderildi. Profil ayarlarından istediğin zaman kapatabilirsin.
    </p>
  </div>
</body>
</html>"""


def ozel_mail_html(ad, konu, mesaj):
    paragraflar = "".join(
        f'<p style="color:#cbd5e1;font-size:14px;line-height:1.65;margin:0 0 12px;">{html_kacis(satir)}</p>'
        for satir in (mesaj or "").splitlines()
        if satir.strip()
    )
    return f"""<!doctype html>
<html lang="tr">
<body style="margin:0;padding:20px;background:#0b1120;font-family:Inter,Segoe UI,Arial,sans-serif;color:#f1f5f9;">
  <div style="max-width:620px;margin:0 auto;background:#111827;border:1px solid #1e293b;border-radius:16px;padding:24px;">
    <div style="font-size:20px;font-weight:800;color:#ffffff;margin-bottom:10px;">
      🧪 Atama<span style="color:#fb7185;">Lab</span>
    </div>
    <p style="color:#f8fafc;font-size:15px;font-weight:600;margin:0 0 12px;">Merhaba {html_kacis(ad or 'Aday')},</p>
    {paragraflar}
    <div style="text-align:center;margin-top:20px;">
      <a href="{SITE_URL}#/bana-uygun" style="display:inline-block;background:#e11d48;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 18px;border-radius:10px;">AtamaLab'a Git →</a>
    </div>
    <p style="color:#64748b;font-size:11.5px;text-align:center;margin:20px 0 0;">
      AtamaLab Yönetim Ekibi · Bu mesaj bilgilendirme amacıyla gönderilmiştir.
    </p>
  </div>
</body>
</html>"""


def html_kacis(s):
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def smtp_gonder(smtp_email, app_password, alici, konu, html_govde):
    msg = MIMEMultipart("alternative")
    msg["Subject"] = str(Header(konu, "utf-8"))
    msg["From"] = f"AtamaLab <{smtp_email}>"
    msg["To"] = alici
    msg.attach(MIMEText(html_govde, "html", "utf-8"))

    temiz_sifre = re.sub(r"\s+", "", app_password)
    try:
        with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as srv:
            srv.ehlo()
            srv.starttls()
            srv.ehlo()
            srv.login(smtp_email, temiz_sifre)
            srv.sendmail(smtp_email, [alici], msg.as_string())
    except Exception:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as srv:
            srv.login(smtp_email, temiz_sifre)
            srv.sendmail(smtp_email, [alici], msg.as_string())


def main():
    ap = argparse.ArgumentParser(description="AtamaLab Kişiye Özel E-Posta Bildirim Motoru")
    ap.add_argument("--ids", default="", help="Virgülle ayrılmış yeni yerlestirme ID listesi")
    ap.add_argument("--gz-yol", default="", help="Doğrudan kpss.sqlite.gz üzerinden oku")
    ap.add_argument("--test-email", default="", help="Sadece bu e-postaya mevcut açık ilanlarla test maili at")
    ap.add_argument("--rapor", action="store_true", help="Mail atmadan eşleşme sayısını göster")
    ap.add_argument("--json", action="store_true", help="Sonucu JSON olarak bas")
    ap.add_argument("--ozel-alici", default="", help="Özel mail alıcısı ('HEPSI' veya tek e-posta)")
    ap.add_argument("--ozel-konu", default="", help="Özel mail konusu")
    ap.add_argument("--ozel-mesaj", default="", help="Özel mail gövdesi")
    args = ap.parse_args()

    ayar = ayar_oku()
    secret_key = ayar.get("supabase_secret_key")
    smtp_email = ayar.get("smtp_email")
    smtp_pass = ayar.get("smtp_app_password")

    if not secret_key:
        msg = "SUPABASE_SECRET_KEY tanımlı değil, e-posta bildirimi atlandı."
        print(json.dumps({"ok": False, "hata": msg}, ensure_ascii=False) if args.json else msg)
        return
    if not args.rapor and (not smtp_email or not smtp_pass):
        msg = "SMTP_EMAIL veya SMTP_APP_PASSWORD tanımlı değil, e-posta bildirimi atlandı."
        print(json.dumps({"ok": False, "hata": msg}, ensure_ascii=False) if args.json else msg)
        return

    # Özel / Toplu duyuru maili modu
    if args.ozel_alici:
        if args.ozel_alici.upper() == "HEPSI":
            hedefler = supabase_profilleri_cek(secret_key)
        else:
            hedefler = supabase_profilleri_cek(secret_key, sadece_email=args.ozel_alici)
            if not hedefler:
                hedefler = [{"email": args.ozel_alici.strip(), "ad": "Aday"}]
        gond, hta = 0, 0
        hatalar = []
        for u in hedefler:
            try:
                html = ozel_mail_html(u.get("ad"), args.ozel_konu, args.ozel_mesaj)
                smtp_gonder(smtp_email, smtp_pass, u["email"], args.ozel_konu, html)
                gond += 1
            except Exception as e:
                hta += 1
                hatalar.append(f"{u['email']}: {e}")
        out = {"ok": hta == 0, "gonderilen": gond, "hata": hta, "hatalar": hatalar}
        print(json.dumps(out, ensure_ascii=False) if args.json else f"Özel mail: gönderilen={gond}, hata={hta}")
        return

    tmp_dir = None
    db_yol = DB_YOL
    try:
        if args.gz_yol:
            tmp_dir = tempfile.TemporaryDirectory()
            db_yol = Path(tmp_dir.name) / "kpss.sqlite"
            with gzip.open(args.gz_yol, "rb") as fi, open(db_yol, "wb") as fo:
                shutil.copyfileobj(fi, fo)

        db = sqlite3.connect(db_yol)
        db.row_factory = sqlite3.Row
        bugun = date.today().isoformat()

        if args.ids.strip():
            id_list = [int(x) for x in re.findall(r"\d+", args.ids)]
            if not id_list:
                print("Geçerli ilan ID yok, e-posta atlandı.")
                return
            ph = ",".join("?" * len(id_list))
            kadrolar = [
                dict(r)
                for r in db.execute(
                    f"""SELECT k.*, y.ad AS yad, y.tarih, y.bitis_tarih, y.url, y.ekleyen, y.kaynak
                        FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
                        WHERE y.id IN ({ph})""",
                    id_list,
                )
            ]
        else:
            # Test veya genel mod: başvurusu açık tüm bot/csb ilanları
            kadrolar = [
                dict(r)
                for r in db.execute(
                    """SELECT k.*, y.ad AS yad, y.tarih, y.bitis_tarih, y.url, y.ekleyen, y.kaynak
                       FROM kadro k JOIN yerlestirme y ON y.id = k.yerlestirme_id
                       WHERE y.ekleyen IN ('bot', 'csb') AND y.bitis_tarih IS NOT NULL AND y.bitis_tarih >= ?
                       ORDER BY y.bitis_tarih ASC""",
                    (bugun,),
                )
            ]
        db.close()

        if not kadrolar:
            if args.json:
                print(json.dumps({"ok": True, "gonderilen": 0, "hata": 0, "kullanici": 0, "mesaj": "Kontrol edilecek açık kadro bulunamadı."}, ensure_ascii=False))
            else:
                print("Kontrol edilecek kadro bulunamadı.")
            return

        profiller = supabase_profilleri_cek(secret_key, sadece_email=args.test_email or None)
        if not args.json:
            print(f"Kontrol edilen kullanıcı: {len(profiller)} | Aday kadro: {len(kadrolar)}")

        gonderilen = 0
        hata = 0
        hatalar = []
        detay = []
        for u in profiller:
            egitim_set, ozel_set = kullanici_tum_kodlar(u)
            gruplar = {}
            for k in kadrolar:
                if not kadro_uygun_mu(u, k, egitim_set, ozel_set):
                    continue
                yid = k["yerlestirme_id"]
                if yid not in gruplar:
                    gruplar[yid] = {"bilgi": k, "kadrolar": [], "kont": 0}
                gruplar[yid]["kadrolar"].append(k)
                gruplar[yid]["kont"] += int(k.get("kontenjan") or k.get("adet") or 0)

            if not gruplar:
                continue

            liste = list(gruplar.values())
            konu = f"🎯 AtamaLab: Sana Uygun {len(liste)} Yeni İlan Yayınlandı!"
            if args.rapor:
                if not args.json:
                    print(f"  [RAPOR] {u['email']} -> {len(liste)} ilan ({sum(x['kont'] for x in liste)} kişi)")
                continue

            try:
                html = mail_html_olustur(u, liste)
                smtp_gonder(smtp_email, smtp_pass, u["email"], konu, html)
                gonderilen += 1
                detay.append({"email": u["email"], "ilan": len(liste)})
                if not args.json:
                    print(f"  [OK] {u['email']} -> {len(liste)} ilan gönderildi.")
            except Exception as e:
                hata += 1
                hatalar.append(f"{u['email']}: {e}")
                if not args.json:
                    print(f"  [HATA] {u['email']}: {e}")

        if args.json:
            print(json.dumps({"ok": hata == 0, "gonderilen": gonderilen, "hata": hata, "kullanici": len(profiller), "detay": detay, "hatalar": hatalar}, ensure_ascii=False))
        else:
            print(f"Özet: gönderilen={gonderilen}, hata={hata}")
    finally:
        if tmp_dir is not None:
            tmp_dir.cleanup()


if __name__ == "__main__":
    main()
