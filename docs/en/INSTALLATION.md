[Documentation](README.md) · [Čeština](../cz/INSTALACE.md)

# Installation and upgrades

## Requirements

- Nextcloud 35 and PHP 8.3 or later as supported by your Nextcloud version.
- [HC Shared App Core](https://apps.nextcloud.com/apps/hc_shared_app_core) 0.20.9 or later, enabled.
- Network access to the services listed in [Data, permissions and backup](DATA_AND_BACKUP.md).

## Install or update

1. Enable HC Shared App Core in Nextcloud administration.
2. Install and enable [Weather](https://apps.nextcloud.com/apps/hc_weather) from the Apps administration page. Update it using the same page when a release becomes available.
3. Open **Weather → Settings → About** and check the versions of Weather and Core.
4. Check your saved location and map. If versions differ or startup fails, see [Version information](CORE_AND_UPDATES.md).

Preferences are stored in Nextcloud configuration. See [Data and backup](DATA_AND_BACKUP.md) for what to back up.

## Optional map point names

By default, the selected map point shows its coordinates. An administrator can connect a self-hosted or contracted reverse-geocoding provider with an HTTPS endpoint compatible with Nominatim’s `/reverse`. Configure its base URL without the `/reverse` suffix.

```sh
php occ config:app:set hc_weather reverse_geocoder_base_url --value 'https://geocoder.example.org'
```

Replace the example URL with your provider. Use `php occ config:app:delete hc_weather reverse_geocoder_base_url` to return to coordinate labels. Forecasts for selected points work in either case. The public OpenStreetMap endpoint has its own [usage policy](https://operations.osmfoundation.org/policies/nominatim/).

## Development

For a local build run `sh build-release.sh` from the source directory. The script needs Python 3, Node.js, zip and standard system utilities. For a test NAS with Docker, use `sudo sh ./install.sh`. That script verifies the Core dependency and deployed application files. It reports all 19 steps as they run and prints `FAIL` with diagnostics if a step fails.

Manage removal through Nextcloud. The development command `sudo sh ./uninstall.sh` preserves Weather preferences. Use `--purge-settings` only when intentionally clearing those settings after making a backup.
