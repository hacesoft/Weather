[Documentation](README.md) · [Čeština](../cz/POUZITI.md)

# Using Weather

The chevron tab at the left below the Weather header opens a drawer with Overview, Map, Warnings, Location and Settings. On the Map tab, the drawer also contains layer switches. Timelines remain on the map. **Home** in the left drawer recenters the map on the active location at the current zoom. Zoom with the wheel, a two-finger pinch, or the + and − keys when the map has focus.

On the Map tab, the live map extends behind the translucent header with the app icon, name, version and location.

An enabled Wind, Storm, ALADIN or Synoptic panel opens when its layer is switched on and closes when the layer is switched off. Click the title to expand or collapse the legend. Drag the ✥ handle or focus it and use the arrow keys to move the whole legend in either state. Each position is saved to your account and scales to the map area. Under **Settings → Map**, choose which panels to show, including the selected-point panel. On a small map, only the frontmost panel is visible.

## Overview and locations

The overview shows current conditions, hourly and daily forecasts and sunrise and sunset. Select a location from the location menu or **Settings → Location**. Use the administrator default, search for a place, or grant browser location access to use your device. Name a favourite location and save your settings to keep it.

On the Map tab, **Home** is first in the drawer. The drawer also contains the basemap, **My location**, the Mapy.com link and options for enabled layers. Nextcloud stores the last tab, layers, basemap, manually adjusted viewport and layer options on your account and restores them in a new browser session. Timelines use the freshly loaded forecast; **My location** starts live tracking.

## Map layers

| Layer | Contents |
| --- | --- |
| Radar | Available observed RainViewer precipitation frames |
| Wind | Modelled flow at selected heights above ground |
| Storms | Estimated storm potential based on forecast variables |
| ALADIN | Hourly precipitation and temperature sampled from the CHMI model |
| Synoptic | Isotherms every 2 °C, isobars every 4 hPa, and estimated cold and warm boundaries |

Layers have their own timelines. Select a point on the map to request a forecast for that location. In Synoptic, blue triangles indicate estimated progression of cold air and red semicircles indicate warm air. Boundary locations are approximate and use temperature and wind at 850 hPa. Consult the responsible meteorological agency for official warnings.

## Widget and administration

Add Weather from the Nextcloud Dashboard widget picker. **Settings → Widget** controls which optional details are shown. An administrator can set the default location and restrict the full About card under **Settings → Administration**.
