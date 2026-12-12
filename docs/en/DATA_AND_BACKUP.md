[Documentation](README.md) · [Čeština](../cz/DATA_A_ZALOHY.md)

# Data, permissions and backup

| Data | Storage and access |
| --- | --- |
| Location mode, own location, saved places, widget preferences, last tab, layers, viewport and floating panels | Nextcloud per-user configuration. Users edit their own preferences. |
| Default location and About visibility | Application configuration. Writes require administrator privileges. |
| Map providers and credentials | Managed by HC Shared App Core. |
| Retrieved forecasts, radar and model grids | Temporary cache. |

Weather has no dedicated database tables. Back up the Nextcloud database, configuration and data using your normal backup procedure. Temporary provider results are downloaded again as needed.

Open-Meteo receives coordinates for forecasts and place names for geocoding. RainViewer supplies radar frames. Optional reverse geocoding sends the selected coordinates to the provider configured by the administrator. Base map tiles are handled by providers configured in Core. Device location depends on browser permissions.

Weather uses the public Open-Meteo API for non-commercial use and the public RainViewer radar API for personal and educational use. See the [Open-Meteo terms](https://open-meteo.com/en/terms) and [RainViewer API terms](https://www.rainviewer.com/api.html).
