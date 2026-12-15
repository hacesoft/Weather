[Česky](../cz/ALADIN.md) | **English**

# ALADIN layer

Enable **ALADIN** on the map. The timeline shows the next 48 hours of forecast. Select **Precipitation** or **Temperature**, and use ▶ to play the animation. The layer can overlap radar, wind, and storm potential. When comparing colors, hide the other layers if they obscure ALADIN.

On a phone, playback is a small floating button. The ⋯ button opens the timeline. Choose the variable in the left drawer and expand or collapse the map legend by its title. Precipitation is the forecast hourly amount in mm; temperature is in °C. Radar describes recent observations, whereas ALADIN predicts future conditions. Times are shown in the browser or phone's local time zone.

Source: [CHMI ALADIN open data](https://opendata.chmi.cz/meteorology/weather/nwp_aladin/) accessed through the [Open-Meteo model API](https://open-meteo.com/en/docs/chmi-api). The request specifies `models=chmi_aladin_seamless`, combining the Czech 1 km domain with the Central Europe 2.3 km domain. The 48-hour request stays inside ALADIN's forecast horizon, avoiding another model's longer-range forecast. Nextcloud caches a successful field for 20 minutes and a region with no data for five minutes; the client backs off for one minute after an actual provider error.

**Display resolution:** this overlay interpolates 99 regularly spaced samples covering the current viewport. The legend shows the approximate sample spacing. It is not the model's native 1 km raster. A fresh cached field is reused when it covers the viewport at a suitable resolution. Fine forecast features are simplified at wide zoom levels. Missing model values are reported instead of silently switching weather models.

To check the layer, open the map over the Czech Republic, turn on ALADIN, move the time slider, change variable, zoom and pan, and try overlapping the radar. Outside the model domain the layer says it has no data without logging a service failure; panning back to the Czech Republic restores the forecast. Only if the service is reported temporarily unavailable, check that Nextcloud can access `api.open-meteo.com` and retry after a minute.

HTTP 429 pauses upstream requests for the whole instance, following `Retry-After` or waiting five minutes when it is absent. Fresh cached fields remain available during that interval.

On HTTP 503, Weather also honors `Retry-After`, with a one-minute default. Point forecasts, Wind, Storm, Synoptic and ALADIN share the interval.

If the connection to Open-Meteo fails, the server pauses new forecast requests for one minute. Wind, storms, synoptic charts and ALADIN can show a labelled older forecast saved less than an hour ago for the same area. Active layers retry automatically after the pause. The app skips ALADIN requests for areas entirely outside the wider European region.
