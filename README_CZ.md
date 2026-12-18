**Česky** | [English](README.md)


# Počasí pro Nextcloud

Verze **1.2.8** · Nextcloud **35** · PHP **8.3 nebo novější**

Aktuální počasí, hodinová a týdenní předpověď, východ a západ slunce, uložené polohy a mapa s radarem, větrem, bouřkovým potenciálem a předpovědí srážek/teploty CHMI ALADIN. Vrstvy lze kombinovat a přehrávat. Na mobilu se ovládání otevírá v malých plovoucích panelech. Widget přehledu Nextcloudu nabízí stručné informace a po kliknutí otevře aplikaci.

Součást rodiny aplikací Hacesoft. **[Hacesoft Shared App Core](https://github.com/hacesoft/core) 0.20.9 nebo novější je povinná závislost.** Nejprve nainstalujte a zapněte Core. Poskytuje společný layout, mapové poskytovatele, mezipaměť a služby polohy.

## Mapové podklady a přiblížení

Ikona vrstev vpravo dole ukazuje úroveň přiblížení a otevírá výběr podkladu. Na všech kartách najdete **Typ mapy** hned pod nadpisem **Menu** v levém panelu. K dispozici je standardní, světlá a tmavá OpenStreetMap. Pokud správce nastavil Mapy.com v Shared App Core, můžete podle dostupnosti zvolit základní, turistickou a cyklistickou, zimní nebo leteckou mapu s popisky či bez nich. Přepnutí zachová polohu i meteorologické vrstvy.

Přibližujte kolečkem, dvěma prsty nebo klávesami + a − po zaměření mapy. Při zapnutém digitálním přiblížení zobrazí úrovně 20 až 22 dlaždice úrovně 19 zvětšené 2×, 4× a 8×. Rozlišení meteorologických dat zůstává stejné. Volbu podkladu i digitálního přiblížení si aplikace pamatuje pro každý účet. V části **Nastavení počasí → Mapa → Vzhled mapy** můžete vypnout **Digitální přiblížení (20–22)** a potvrdit změnu tlačítkem **Uložit nastavení**. Tím omezíte přiblížení na 19.

## Synoptická mapa

V **Mapě → Synoptika** lze kombinovat izotermy (teplota vzduchu ve 2 m, po 2 °C), izobary (tlak přepočtený na hladinu moře, po 4 hPa) a modelový odhad front. Časová osa má 30 hodinových kroků. Modrý trojúhelník značí postup studeného vzduchu, červený půlkruh postup teplého. Symboly ukazují odhadovaný směr proudění napříč rozhraním v hladině 850 hPa. Body pod terénem se vynechávají. Jde o orientační odhad ze vzorků Open-Meteo. Při slabém signálu nebo nedostupných datech se fronty nekreslí. Oficiální analýzy a výstrahy poskytuje meteorologická služba.

## Instalace

Doporučená instalace a aktualizace probíhá přes [Nextcloud App Store](https://apps.nextcloud.com/apps/hc_weather). Předem zapněte HC Shared App Core 0.20.9 nebo novější. Vývojáři mohou na testovacím NASu z rozbaleného zdrojového archivu použít `sudo sh ./install.sh`. Tento skript ověří instalovanou verzi v Nextcloudu i v souborech. Postup odinstalace je popsán v návodu.

[Návod k instalaci](docs/cz/INSTALLATION.md) · [Core a kontrola verzí](docs/cz/CORE_AND_UPDATES.md)

[Kompletní dokumentace](docs/cz/README.md)

## Jazyky

čeština (`cs`), angličtina (`en`), němčina (`de`), španělština (`es`), francouzština (`fr`), italština (`it`), nizozemština (`nl`), polština (`pl`), portugalština (`pt`), slovenština (`sk`) a ukrajinština (`uk`). Rozhraní se řídí jazykem uživatele Nextcloudu. Pro nepodporovaný jazyk nebo chybějící překlad se použije angličtina. Dokumentace je pouze v češtině a angličtině.

## Repozitář a balíčky

[Zdrojový repozitář](https://github.com/hacesoft/Weather) · [Hlášení chyb](https://github.com/hacesoft/Weather/issues) · [Shared App Core](https://github.com/hacesoft/core)

Verzi vydání určuje `src/appinfo/info.xml`. Pro místní vývojářské sestavení použijte `sh build-release.sh`. Potřebujete Python 3, Node.js, zip a běžné shellové nástroje. 

Licence **AGPL-3.0-or-later**; viz [LICENSE](LICENSE).

[ALADIN](docs/cz/ALADIN.md) · [Widget přehledu a Androidu](docs/cz/ANDROID_WIDGET.md) · [Mobilní rozložení](docs/cz/MOBILNI_LAYOUT.md)

Bouřkový potenciál je odhad modelu. Zobrazení výstrah je připravené pro samostatného poskytovatele, zatím nejde o funkční výstražnou službu.

### Nastavení aplikace

Volby jsou rozdělené do tematických skupin. Nastavení konkrétní aplikace si zachovává dosavadní hodnoty. Správce Nextcloudu může samostatně omezit plnou kartu O aplikaci; výchozí režim je přístupný všem. Toto ovládání vyžaduje HC Shared App Core 0.20.9 nebo novější.
