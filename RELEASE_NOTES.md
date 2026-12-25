# Release Notes - Wyze Control for Pebble

## Version 1.4.0

**After updating:** if the Pebble app asks, allow Wyze Control to use the internet. It needs this to reach Wyze.

*   **More bulbs work:** power, brightness and color changes now use the commands that other Wyze bulb models expect.
*   **Stay Signed In keeps working** after you save settings again.
*   **Easier to fix a wrong API key:** correct just the key. You don't need to type your password again.
*   **Clearer sign-in errors:** the watch says when sign-in failed, and Settings lists what to check.
*   **Shortcuts menu removed:** it never loaded, because we found no way to get the list from Wyze.
*   **Original Pebble and Pebble Steel:** fixed running out of memory. These two watches show up to 30 devices.

## Version 1.0.0 (First Release)
**April 17, 2026**

Welcome to the initial release of **Wyze Control for Pebble**! This application allows you to control and monitor your Wyze smart home devices directly from your Pebble smartwatch.

### Overview
Wyze Control for Pebble is a comprehensive control center for your Wyze ecosystem. It connects your Pebble to the Wyze Cloud API via PebbleKit JS, enabling remote management of lights, plugs, cameras, and more, all with a glance-first user interface optimized for every Pebble model.

### Key Features
*   **Smart Lighting:**
    *   Toggle power for Wyze Bulbs and Light Strips.
    *   Adjust brightness in 20% increments (20%, 40%, 60%, 80%, 100%).
    *   Select from preset colors: Soft White, Cool White, Red, Green, and Blue.
*   **Power Control:** Quick toggle for Wyze Plugs and Switches.
*   **Camera Thumbnails:** View the most recent motion event thumbnail from your Wyze Cams directly on your wrist. Images are optimized and dithered for all Pebble screens.
*   **Garage Door Control:** Monitor real-time status (Open/Closed) and control your Wyze Garage Door Controller with large, easy-to-press buttons.
*   **Health Metrics:** View your latest Wyze Scale data, including Weight, Body Fat %, BMI, Muscle Mass, and Body Water.
*   **Device Status:** At-a-glance monitoring of device online/offline status and current states.

### Supported Platforms
This app is built to run on all Pebble hardware:
*   **Pebble Classic (Aplite)** & **Pebble 2 (Diorite)** - High-contrast B&W interface.
*   **Pebble Time (Basalt)** & **Pebble Time 2 (Emery)** - Rich color UI.
*   **Pebble Time Round (Chalk)** - Fully optimized round layout.

### Known Limitations
*   **Bluetooth Locks:** Devices that use only direct Bluetooth (like the Wyze Lock Bolt without a Wi-Fi gateway) can display their status but cannot be controlled remotely via the cloud API.
*   **Two-Factor Authentication:** It can stay on. Signing in with a Wyze API Key normally skips the code; if Wyze still asks for one, the app cannot enter it and says so in Settings.
*   **Google or Apple Sign-In:** The app needs a Wyze account that has its own password.

### Getting Started
1. Install the app on your Pebble.
2. Open the app settings on your phone via the Pebble/Rebble app.
3. Enter your Wyze credentials and API keys (refer to the setup guide for details on generating Wyze API keys).
4. Save settings and enjoy controlling your home from your wrist!
