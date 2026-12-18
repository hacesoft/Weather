# Changelog

## 1.2.8 (2026-12-17)

- Digital zoom is now under Weather settings → Map. Map type stays at the top of the left menu.

## 1.2.7 (2026-12-16)

- Map type and digital zoom now appear at the top of the left menu on every tab.

## 1.2.6 (2026-12-16)

- Switch backgrounds directly on the map, use aerial imagery with labels and optionally zoom digitally up to level 22.

## 1.2.5 (2026-12-14)

- If the connection to Open-Meteo fails, the server pauses new forecast requests for one minute. Wind, storms, synoptic charts and ALADIN can show a labelled older forecast saved less than an hour ago for the same area. Active layers retry automatically after the pause. The app skips ALADIN requests for areas entirely outside the wider European region.

## 1.2.4 (2026-12-12)

- Show the original full-color application icon in the Dashboard widget header and widget selector, without changing forecast icons.

## 1.2.3 (2026-12-12)

- Wind, storm potential and synoptic layers reuse fresh data that covers the viewport when panning or zooming.

## 1.2.2 (2026-12-12)

- Added a GitHub-hosted Nextcloud App Store screenshot to the application metadata.

## 1.2.1 (2026-12-12)

- Share a retry interval when the Open-Meteo forecast endpoint returns HTTP 503. Fresh cached fields remain available and expected outages no longer produce per-viewport warnings.

## 1.2.0 (2026-12-12)

- Layer legends can be collapsed by their title and repositioned using the handle in either state.

## 1.1.9 (2026-12-11)

- Overview uses a compact summary and separate responsive groups for current conditions and sun data.
- Point forecasts, wind, storm potential, synoptic charts and ALADIN share the Open-Meteo forecast backoff after HTTP 429.
- Validate grid size and matching time steps, and link data sources directly in the interface. Document saved map preferences and default provider terms. Map point names are optional and use a reverse-geocoding provider configured by the administrator.

## 1.1.8 (2026-12-11)

- Use a text-only label for the About tab in settings.

## 1.1.7 (2026-12-11)

- Reuse fresh ALADIN fields for covered viewports. On HTTP 429, the provider’s retry interval is shared across the instance.
- Keep layer buttons and their outlines within the drawer column.

## 1.1.6 (2026-12-11)

- Put Home at the top of the map drawer and move the basemap, location, Mapy.com link and layer options into that drawer.
- Restore the last tab, selected and visible layers, basemap, manually adjusted viewport, wind altitude, ALADIN variable and synoptic options from the Nextcloud account.

## 1.1.5 (2026-12-11)

- Zoom by wheel, pinch or keyboard. The Home button in the left drawer recenters the map on the active location at the current zoom. The drawer tab is 44 px wide on touch devices.

## 1.1.4 (2026-12-11)

- Give floating panels separate default positions. Small maps show one panel at a time.
- Save each panel position to the current account, close panels when their layer is switched off, and add personal visibility settings.

## 1.1.3 (2026-12-11)

- Move the navigation drawer to the left below the Weather header, with a chevron tab on the panel edge.
- Extend the live map underneath the translucent application header. The logo, name and version retain full opacity.
- Wind, storm, ALADIN, synoptic and selected-point details appear in movable translucent windows over the map, with a close button.

## 1.1.2 (2026-12-11)

- Restore live 19-step developer installation progress, with failure diagnostics, staged file checksums and final web/cron verification.
- Move navigation and map layers into a right-side drawer and round labelled synoptic contours.

## 1.1.1 (2026-12-11)

- Unified source conventions and the Czech and English guides. The Dashboard reads the same Core requirements as the Weather workspace. The development installer validates its own application directory and preserves other apps.

## 1.1.0 (2026-12-11)

- Use the Nextcloud installation version in the header, Dashboard and shared About.
- Add a synoptic map with isotherms, sea-level isobars, and model-estimated warm/cold air boundaries.
- Bound provider responses and request rates, validate location settings before writing, and avoid returning internal network errors to clients.

## 1.0.2 (2026-12-03)

- Grouped settings into responsive, clearly aligned sections; existing preference keys and saved values are unchanged.
- Added application-specific administrator control of About using HC Shared App Core 0.20.9 or newer. The default is full About.
- Runtime CSS and JavaScript use stable file names and Nextcloud cache invalidation. No application database schema change.


## 1.0.1 — 2026-10-20

### Compatibility
- Nextcloud 35, PHP 8.3+.
- Requires HC Shared App Core 0.18.8 or newer.
- No change to stored user data format.
