[Dokumentace](README.md) · [English](../en/INSTALLER_RECOVERY.md)

# Obnova po přerušené vývojové instalaci

Vývojový instalátor ukládá zálohu předchozího kódu mimo `custom_apps`. Při chybě se pokusí obnovit původní kód, evidovanou verzi a stav zapnutí. Při oddělených svazcích webu a cronu obnovuje obě kopie, pokud už byly nahrazeny. Uložené volby Počasí spravuje Nextcloud. Aplikace nemá vlastní databázové tabulky.

Pokud výpis ohlásí selhání obnovy, uchovejte zaznamenanou cestu k záloze a zkontrolujte kód i verzi podle [návodu](CORE_AND_UPDATES.md). Další postup závisí na stavu obou kopií a evidence Nextcloudu. Viz [instalace a aktualizace](INSTALACE.md).
