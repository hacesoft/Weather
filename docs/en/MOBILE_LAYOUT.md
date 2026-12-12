[Česky](../cz/MOBILNI_LAYOUT.md) | **English**

# Weather: mobile layout

The app uses the Shared App Core Layout API on Nextcloud 35.

Overview and warnings use the Core scroll area. On phones, the left-side drawer with a chevron tab below the header provides Overview, Map, Warnings, location selection and settings. Radar / Wind / Storm / ALADIN / Synoptic layer buttons appear in the drawer on the Map tab. Playback sits at the bottom of the map. Open the timeline with ⋯ and the active layer details with the legend title. The basemap and layer options are in the left drawer. Tap the chevron or outside the panel to close it. The drawer can stay open while switching layers. Only the frontmost panel appears on a small map. Drag the ✥ handle to move the legend and save its position to your account. Switching off a layer hides its legend. One finger pans, two fingers zoom. **Home** in the side drawer recenters the map on the active location. Wind vectors are smoothly interpolated between model grid points. Weather now serves radar PNGs from the Nextcloud origin; background map tiles still use the Core proxy/cache. Provider failures appear next to the timeline.

## Check on a phone

Pinch the overview outside the map, then pan vertically and horizontally; test map gestures and settings separately.
