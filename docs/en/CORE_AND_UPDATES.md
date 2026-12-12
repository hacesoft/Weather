[Česky](../cz/CORE_AND_UPDATES.md) | **English**

# Core and version checks

**[Shared App Core 0.20.9 or newer](https://github.com/hacesoft/core) is required.** The manifest `src/appinfo/hc_shared_app_core.json` declares this dependency. Install Core first. A missing or incompatible Core is reported at startup; updating this application does not update Core automatically.

About, the application header and the mobile Dashboard use the installed version recorded by Nextcloud. The release version is defined in `src/appinfo/info.xml`. If files were copied manually, compare `occ config:app:get hc_weather installed_version` with `<version>` from the deployed `appinfo/info.xml` and complete the normal application update if they differ.

Check for public releases in Nextcloud's Apps administration. Full About is available by default. An administrator can restrict the full card for Weather under **Settings → Administration**. Other users then see the restricted card with its notice and credits.

## Interface languages

Czech (`cs`), English (`en`), German (`de`), Spanish (`es`), French (`fr`), Italian (`it`), Dutch (`nl`), Polish (`pl`), Portuguese (`pt`), Slovak (`sk`) and Ukrainian (`uk`). English source strings provide the fallback for unsupported languages or missing entries. `src/l10n/` contains matching JSON and JavaScript catalogs. `python3 scripts/check-languages.py` checks their key coverage, placeholders and Nextcloud registration. Documentation is CZ/EN only. Shared service dialogs belong to Core and use Core's own translations.
