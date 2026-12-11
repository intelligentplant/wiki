---
layout: wiki
title: "App Store Connect Updates"
permalink: /data_core/app_store_connect_updates.html
---

Once installed, App Store Connect receives runtime software updates from a release channel. This page explains how to choose the channel, when updates are checked for, and how to install updates manually.

The easiest way to configure updates is with the App Store Connect command line administration tool (`ipdc-update`). For download and setup instructions, see [App Store Connect Update Manager](https://intelligentplant.github.io/wiki/app_store_connect/update_nuget_feed.html#app-store-connect-update-manager). All of the commands on this page must be run from an administrator command prompt.

### Modifying the App Store Connect release channel

App Store Connect receives updates from the "default" channel. You can also use a pre-release channel to get access to preview features.

The "stable" channel has been deprecated and will no longer receive updates. If your node is still using it, see [App Store Connect: Update NuGet Feed](https://intelligentplant.github.io/wiki/app_store_connect/update_nuget_feed.html).

You can view the available channels by running the following command:

`ipdc-update channel list`

Your current channel will be highlighted. You can select a different channel as follows:

`ipdc-update channel set <NAME>`

For example:

`ipdc-update channel set Beta`

Changing the channel requires the App Store Connect service to be restarted. The administration tool will offer to restart the service for you, or you can add `--restart` to the command to restart it automatically.

### Modifying the App Store Connect update check schedule

If automatic updates are enabled, App Store Connect updates itself when new software packages are available. This results in short periods of downtime.

Updates are usually published on Fridays during UK business hours, but pre-release packages and security updates may be published at other times. If this is not convenient, you can set your update schedule:

`ipdc-update automatic-updates schedule set <SCHEDULE>`

Replace `<SCHEDULE>` with your preferred CRON schedule. For example, to check for updates at 8am on the first Tuesday of every month:

`ipdc-update automatic-updates schedule set "0 0 8 ? 1/1 TUE#1 *"`

Make sure that you enclose the schedule in quotes. You can use tools such as [CronMaker](http://www.cronmaker.com/) to create your preferred schedule definition.

### Disabling App Store Connect automatic updates

We strongly recommend that you disable automatic updates, so that you decide when each update is applied. To do so, run:

`ipdc-update automatic-updates disable`

You will be asked if you want to restart the service. A restart is not required, so type `n` to decline.

When automatic updates are disabled, you must find and install updates manually. You can view the available packages in your current release channel as follows:

`ipdc-update package list`

The command will list the available packages and will highlight if a newer package is available. To list only newer packages, add `--newer-packages-only`. You can update to the latest package as follows:

`ipdc-update package install --latest`

You can also update to a specific package version:

`ipdc-update package install <VERSION>`

The App Store Connect service is stopped while an update is installed and is started again afterwards. A backup of the existing installation is created before the update is applied.

After an update has been applied, we recommend that you verify that your App Store Connect node is running.

### Re-enabling App Store Connect automatic updates

To re-enable automatic updates, run the following command:

`ipdc-update automatic-updates enable`
