# Halo

Program za Windows in Linux za https://recihalo.web.app: zvočni klici prek povezave, brez prijave in brez slike.
Prenos za tvojo napravo: **https://recihalo.web.app/prenesi** (English: https://recihalo.web.app/download)

Program je okvir (Electron) okoli strani. Stran je vedno zadnja različica s spleta, program pa doda svoje okno, ikono,
zagon ob prijavi in zvonjenje, ko je okno zaprto. Nameščen je samo za trenutnega uporabnika (Windows) in nima digitalnega podpisa,
zato Windows ob prvem zagonu opozori.

```bash
npm install
npx electron .                      # zagon iz mape
npm run linux                       # Halo-Linux.deb in .rpm v mapi izdelek
python3 preizkus/program.py /opt/Halo/recihalo   # pravi klic med programom in Chromom, zvonjenje iz ozadja
```

Nova različica: povečaj `version` v `package.json`, potisni oznako `v<različica>`. GitHub Actions zgradi obe datoteki,
ju namesti in preizkusi na pravem Windowsu in Ubuntuju, in šele nato objavi.

## Pravice

Vse pravice pridržane. Koda je javna samo zato, da se program lahko zgradi in prenese; za uporabo kode v drugih izdelkih je potrebno dovoljenje.
Deli drugih avtorjev (Electron, electron-updater) imajo svoje licence.
