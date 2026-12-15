**Česky** | [English](../en/ALADIN.md)

# Vrstva ALADIN

Na mapě zapněte **ALADIN**. Časová osa ukazuje předpověď na následujících 48 hodin. Tlačítky **Srážky** a **Teplota** volíte vykreslenou veličinu; ▶ spustí animaci. Vrstvu můžete zapnout současně s radarem, větrem i bouřkovým potenciálem. Při současném zapnutí se barvy překrývají, proto si při porovnávání někdy vypněte ostatní vrstvy.

Na telefonu je přehrávání malé plovoucí tlačítko. Tlačítko ⋯ zobrazí časovou osu. Srážky a teplotu lze přepnout v levé nabídce a název legendy nad mapou ji rozbalí nebo sbalí. Předpověď srážek značí úhrn za hodinu v mm, teplota se udává ve °C. Radar zachycuje minulá měření, ALADIN odhaduje budoucí vývoj. Čas je zobrazen v místním časovém pásmu telefonu nebo prohlížeče.

Zdroj: [otevřená data modelu ALADIN ČHMÚ](https://opendata.chmi.cz/meteorology/weather/nwp_aladin/) zpracovaná přes [modelové API Open‑Meteo](https://open-meteo.com/en/docs/chmi-api). Používá se `models=chmi_aladin_seamless`: česká doména 1 km, případně středoevropská doména 2,3 km. API je vyžádáno jen pro 48 hodin, aby se do vrstvy nedostala jiná modelová předpověď za horizontem ALADINu. Úspěšné pole se na serveru drží 20 minut; oblast bez dat pět minut. Při odpovědi 429 Nextcloud vyčká podle hlavičky `Retry-After` společně pro všechny uživatele. Pokud hlavička chybí, prodleva je pět minut. Platná pole z cache zůstávají dostupná.

**Rozlišení zobrazení:** vykreslení vzniká interpolací pravidelných 99 vzorků pro aktuální výřez mapy. Popisek legendy uvádí přibližný rozestup vzorků. Není to původní raster modelu 1 km. Při změně přiblížení nebo posunu se znovu použije čerstvé pole z cache, pokud pokrývá celý výřez a má dostatečné rozlišení. Na velkém výřezu jsou detaily předpovědi zjednodušené. Pokud API pro oblast nebo čas neposkytne hodnoty, aplikace nemíchá do vrstvy údaje jiného modelu a zobrazí hlášení.

Pro kontrolu otevřete mapu nad ČR, zapněte ALADIN, posuňte čas, přepněte veličinu, přibližte, posuňte mapu a zkuste kombinaci s radarem. Při posunu mapy mimo oblast modelu se zobrazí „Model ALADIN nemá pro tuto oblast data“, aniž vznikne chybový záznam. Po návratu nad ČR se zobrazí předpověď. Jen při hlášení o dočasně nedostupné službě zkontrolujte síťový přístup serveru Nextcloud k `api.open-meteo.com` a zkuste to po minutě.

Při dočasné nedostupnosti (HTTP 503) se také respektuje `Retry-After`. Výchozí prodleva je jedna minuta a sdílí ji předpověď, Vítr, Bouřky, Synoptika i ALADIN.

Při výpadku spojení s Open-Meteo server na minutu pozastaví nové dotazy na předpověď. Vítr, bouřky, synoptika a ALADIN mohou pro stejný výřez zobrazit označenou starší předpověď uloženou před méně než hodinou. Aktivní vrstvy se po prodlevě znovu načtou. Pro výřezy zcela mimo širší oblast Evropy aplikace neodesílá dotaz na ALADIN.
