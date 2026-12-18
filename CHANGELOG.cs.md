# Přehled změn

## 1.2.8 (2026-12-17)

- Digitální přiblížení se přesunulo do Nastavení počasí → Mapa. Typ mapy zůstává nahoře v levé nabídce.

## 1.2.7 (2026-12-16)

- Typ mapy a digitální přiblížení jsou nahoře v levé nabídce na všech kartách.

## 1.2.6 (2026-12-16)

- Přímý výběr podkladu na mapě, letecká mapa s popisky a volitelné digitální přiblížení do úrovně 22.

## 1.2.5 (2026-12-14)

- Při výpadku spojení s Open-Meteo server na minutu pozastaví nové dotazy na předpověď. Vítr, bouřky, synoptika a ALADIN mohou pro stejný výřez zobrazit označenou starší předpověď uloženou před méně než hodinou. Aktivní vrstvy se po prodlevě znovu načtou. Pro výřezy zcela mimo širší oblast Evropy aplikace neodesílá dotaz na ALADIN.

## 1.2.4 (2026-12-12)

- Zobrazení původní barevné ikony aplikace v záhlaví widgetu Dashboardu a výběru widgetů bez změny ikon předpovědi.

## 1.2.3 (2026-12-12)

- Vítr, bouřkový potenciál a synoptika při posunu nebo zoomu znovu použijí čerstvá data, která pokrývají zobrazený výřez.

## 1.2.2 (2026-12-12)

- Do metadat aplikace přibyl odkaz na snímek pro Nextcloud App Store uložený na GitHubu.

## 1.2.1 (2026-12-12)

- Při nedostupnosti Open-Meteo (HTTP 503) sdílejí předpovědní trasy dobu čekání. Platná cache zůstává dostupná a očekávaná odpověď nezapisuje varování pro každý výřez.

## 1.2.0 (2026-12-12)

- Legendy vrstev lze sbalit klepnutím na název a přesunout za úchyt v obou stavech.

## 1.1.9 (2026-12-11)

- Přehled počasí používá kompaktní záhlaví a samostatné skupiny aktuálních údajů a slunce. Rozložení se přizpůsobuje dostupné šířce.
- Předpověď, Vítr, Bouřkový potenciál, Synoptika a ALADIN sdílejí prodlevu po odpovědi 429 z předpovědního API Open-Meteo.
- Kontrola úplnosti mapové mřížky, shody časů a odkazy na zdroje dat přímo v rozhraní. Dokumentace vysvětluje ukládání mapových nastavení a podmínky výchozích poskytovatelů. Pojmenování bodu na mapě je volitelné a používá poskytovatele nastaveného správcem.

## 1.1.8 (2026-12-11)

- Karta O aplikaci v nastavení má čistě textový název.

## 1.1.7 (2026-12-11)

- ALADIN opakovaně využívá čerstvé pole pro pokrytý výřez. Při odpovědi 429 čeká podle poskytovatele, společně pro všechny uživatele instance.
- Tlačítka vrstev mají jednotnou šířku ve sloupci a jejich obrys nezpůsobuje vodorovný posuv.

## 1.1.6 (2026-12-11)

- Domů je první položkou levé nabídky mapy. Podklad, aktuální poloha, odkaz na Mapy.com a nastavení vrstev se ovládají v nabídce.
- Účet v Nextcloudu si pamatuje otevřenou kartu, viditelnost a výběr vrstev, podklad, ručně změněný výřez, hladinu větru, veličinu ALADINu a volby synoptiky.

## 1.1.5 (2026-12-11)

- Mapu lze přiblížit kolečkem, dvěma prsty nebo klávesnicí. Tlačítko Domů v levé nabídce vrací mapu na aktivní polohu při stejném přiblížení. Dotykové ouško nabídky má šířku 44 px.

## 1.1.4 (2026-12-11)

- Mapové paletky mají výchozí pozice v různých částech mapy. Na malé ploše je vpředu vždy jen jedna.
- Poloha každé paletky se ukládá k uživatelskému účtu. Vypnutí vrstvy zavře její paletku. Jednotlivé paletky lze skrýt v osobním nastavení mapy.

## 1.1.3 (2026-12-11)

- Nabídka se vysouvá zleva pod hlavičkou Počasí. Ovládá se ouškem se šipkou na hraně panelu.
- Živá mapa pokračuje pod průsvitnou hlavičkou. Logo, název a verze mají plnou viditelnost.
- Detaily větru, bouřek, ALADINu, synoptiky a vybraného bodu se otevírají v poloprůhledných oknech nad mapou. Okna lze přesouvat a zavírají se křížkem.

## 1.1.2 (2026-12-11)

- Vývojový instalátor vypisuje živě 19 kroků. Při chybě zobrazí detail, ověřuje kontrolní součty stagingu i nasazených souborů ve webovém a cron kontejneru.
- Nabídka aplikace a mapové vrstvy se vysouvají zprava. Izolinie mají zaoblené spoje a čitelnější popisky teploty a tlaku.

## 1.1.1 (2026-12-11)

- Sjednocena typová notace, česká dokumentace funkcí a rozcestníky CZ/EN. Widget čte stejné požadavky na Core jako hlavní aplikace. Vývojový instalátor řeší jen kopie Počasí.

## 1.1.0 (2026-12-11)

- Hlavička, Dashboard a společné About používají verzi evidovanou Nextcloudem.
- Přidána mapa Synoptika s izotermami, izobarami a modelovým odhadem teplých a studených rozhraní.
- Omezeny síťové odpovědi a četnost požadavků, vstupy se ověřují před zápisem a klient nedostává interní síťové chyby.

## 1.0.2 (2026-12-03)

- Nastavení je rozdělené do přehledných responzivních skupin; stávající klíče a uložené hodnoty zůstávají.
- Vlastní administrátorská volba viditelnosti About této aplikace přes HC Shared App Core 0.20.9 nebo novější. Výchozí režim je plný.
- Stálé názvy runtime CSS/JS, invalidace cache prostředky Nextcloudu. Beze změny aplikačního databázového schématu.


## 1.0.1 — 2026-10-20

### Kompatibilita
- Nextcloud 35 a PHP 8.3+.
- Minimální požadovaná verze Hacesoft Shared App Core 0.18.8.
- Beze změny způsobu ukládání uživatelských dat.
