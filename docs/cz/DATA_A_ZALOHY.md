[Dokumentace](README.md) · [English](../en/DATA_AND_BACKUP.md)

# Data, oprávnění a zálohy

| Údaje | Uložení a přístup |
| --- | --- |
| Režim polohy, vlastní poloha, uložená místa, předvolby widgetu, poslední karta a nastavení vrstev, výřezu mapy a paletek | Uživatelská konfigurace Nextcloudu. Uživatel upravuje vlastní předvolby. |
| Výchozí poloha, viditelnost About | Konfigurace aplikace. Změny jsou vyhrazené správcům. |
| Mapoví poskytovatelé a klíče | Spravuje HC Shared App Core. |
| Stažená předpověď, radar a mapová pole | Dočasná cache. |

Počasí nepoužívá vlastní databázové tabulky. Zálohujte databázi, konfiguraci a data Nextcloudu podle svého zálohovacího postupu. Dočasné výsledky poskytovatelů se znovu načtou podle potřeby.

Ke zdrojům se předávají pouze údaje potřebné pro danou funkci. Open-Meteo zpracovává souřadnice předpovědi a dotazy na města. RainViewer poskytuje radarové snímky. Volitelné zjišťování názvu vybraného bodu předává souřadnice jen poskytovateli reverzního geokódování, kterého nastaví správce. Podkladové dlaždice zajišťují poskytovatelé nastavení v Core. Poloha zařízení je dostupná podle oprávnění v prohlížeči.

Počasí používá veřejné rozhraní Open-Meteo určené k nekomerčnímu použití a veřejný radar RainViewer určený k osobnímu a vzdělávacímu použití. Podrobnosti uvádějí [podmínky Open-Meteo](https://open-meteo.com/en/terms) a [podmínky API RainViewer](https://www.rainviewer.com/api.html).
