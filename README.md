[Česky](README_CZ.md) | **English**


# Weather for Nextcloud

Version **1.2.8** · Nextcloud **35** · PHP **8.3 or newer**

Current conditions, hourly and weekly forecasts, sunrise and sunset, saved locations and a map with radar, wind, storm potential and CHMI ALADIN precipitation/temperature forecasts. Layers can be combined and animated. Mobile controls open in compact floating panels. The Nextcloud Dashboard widget provides a compact overview and opens the application when selected.

Part of the Hacesoft application family. **[Hacesoft Shared App Core](https://github.com/hacesoft/core) 0.20.9 or newer is a required dependency.** Install and enable Core before this application. Core provides the shared layout, map providers, cache and location services.

## Map backgrounds and zoom

Use the layers icon at the bottom right to see the zoom level and select a background, or choose **Map type** at the top of the left menu on any tab. OpenStreetMap comes in standard, light and dark styles. When Mapy.com is configured in Shared App Core, available options include basic, hiking and cycling, winter and aerial imagery with or without labels. Switching backgrounds preserves the view and weather layers.

Use the mouse wheel, pinch or press + and − with the map focused. Digital zoom levels 20 through 22 magnify level 19 tiles by 2×, 4× and 8×. Weather data retains its original resolution. The background and digital zoom preference are saved per account. Under **Weather settings → Map → Map style**, turn off **Digital zoom (20–22)** and select **Save settings** to limit the view to level 19.

## Synoptic map

Open **Map → Synoptic** to combine isotherms (2 m air temperature, every 2 °C), isobars (sea-level pressure, every 4 hPa), and model-estimated fronts. The timeline provides 30 hourly forecasts. A blue triangle shows cold air advancing and a red semicircle shows warm air advancing. Symbols point across the boundary in the direction suggested by the 850 hPa wind. Below-ground samples are excluded. This is a coarse estimate from the Open-Meteo grid with no fronts shown when the signal is weak or data is missing. For official analysis and warnings consult your meteorological service.

## Installation

Install or update Weather through the [Nextcloud App Store](https://apps.nextcloud.com/apps/hc_weather). Enable HC Shared App Core 0.20.9 or newer first. For development on a test NAS, run `sudo sh ./install.sh` from the extracted source tree. The script checks the reported version in both Nextcloud and the deployed files.

[Installation guide](docs/en/INSTALLATION.md) · [Core and version checks](docs/en/CORE_AND_UPDATES.md)

[Documentation](docs/en/README.md)

## Languages

Czech (`cs`), English (`en`), German (`de`), Spanish (`es`), French (`fr`), Italian (`it`), Dutch (`nl`), Polish (`pl`), Portuguese (`pt`), Slovak (`sk`) and Ukrainian (`uk`). The interface follows the Nextcloud user's language. Unsupported languages and missing translations fall back to English. Documentation is maintained only in Czech and English.

## Repository and packaging

[Source repository](https://github.com/hacesoft/Weather) · [Issues](https://github.com/hacesoft/Weather/issues) · [Shared App Core](https://github.com/hacesoft/core)

The release version is defined in `src/appinfo/info.xml`. For a local developer build, run `sh build-release.sh` with Python 3, Node.js, zip and standard shell tools. 

Licensed under **AGPL-3.0-or-later**; see [LICENSE](LICENSE).

[ALADIN](docs/en/ALADIN.md) · [Dashboard and Android widget](docs/en/ANDROID_WIDGET.md) · [Mobile layout](docs/en/MOBILE_LAYOUT.md)

Storm potential is a model estimate. The warnings view is prepared for a separate provider and does not constitute an operational warning service.

### Application settings

Preferences are arranged in related groups and retain their existing saved values. A Nextcloud administrator can restrict the full About card for this application alone; the default is available to everyone. This setting requires HC Shared App Core 0.20.9 or newer.
