<?php
// 2026-12-11 / 1.1.6: Přidán zápis osobních voleb zobrazení.
// 2026-12-11 / 1.1.4: Přidán zápis osobní pozice mapové paletky.
// 2026-12-11 / 1.1.1: Revize stabilních odkazů a smluvních klíčů pro Nextcloud.

// 2026-12-11 / 1.1.0: Přidána trasa synoptického pole. Legenda: o = objekt, s = řetězec, n = číslo, a = pole, b = bool.
/* 2026-12-03 / 1.0.2: Vlastní admin endpoint About. Maďarská notace: h = DOM prvek, o = objekt, s = řetězec, b = bool, a = pole, fn = funkce. */

return [
    'routes' => [
        ['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
        ['name'=>'aboutPreference#save','url'=>'/api/about/visibility','verb'=>'PUT'],
        ['name' => 'weather#forecast', 'url' => '/api/weather', 'verb' => 'GET'],
        ['name' => 'weather#geocode', 'url' => '/api/geocode', 'verb' => 'GET'],
        ['name' => 'weather#radar', 'url' => '/api/radar', 'verb' => 'GET'],
        ['name' => 'weather#radarTile', 'url' => '/api/radar/tile/{time}/{z}/{x}/{y}', 'verb' => 'GET'],
        ['name' => 'weather#mapField', 'url' => '/api/map-field', 'verb' => 'GET'],
        ['name' => 'weather#synopticField', 'url' => '/api/synoptic-field', 'verb' => 'GET'],
        ['name' => 'weather#aladinField', 'url' => '/api/aladin-field', 'verb' => 'GET'],
        ['name' => 'weather#reverse', 'url' => '/api/reverse', 'verb' => 'GET'],
        ['name' => 'settings#get', 'url' => '/api/settings', 'verb' => 'GET'],
        ['name' => 'settings#save', 'url' => '/api/settings', 'verb' => 'PUT'],
        ['name' => 'settings#getAdmin', 'url' => '/api/admin/settings', 'verb' => 'GET'],
        ['name' => 'settings#saveWorkspacePreference', 'url' => '/api/workspace-preference', 'verb' => 'PUT'],
        ['name' => 'settings#saveMapWindowPosition', 'url' => '/api/map-window-position', 'verb' => 'PUT'],
        ['name' => 'settings#saveAdmin', 'url' => '/api/admin/settings', 'verb' => 'PUT'],
    ],
];
