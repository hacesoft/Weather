[Documentation](README.md) · [Čeština](../cz/OPRAVA_INSTALACE.md)

# Recovering after an interrupted development installation

The development installer keeps a backup of the preceding application code outside `custom_apps`. On failure it attempts to restore the previous files, recorded version and enabled state. If web and cron use separate volumes, the installer restores each copy it replaced. Nextcloud manages Weather preferences. The app has no dedicated database tables.

If recovery reports an error, keep the backup path printed in the log and compare the files with the recorded version using [the version guide](CORE_AND_UPDATES.md). For the regular procedure see [Installation and upgrades](INSTALLATION.md).
