# Re-auth Self-Test (verify auth caching works every time)

A built-in harness verifies the new silent re-auth path: it forces the Wyze session
to look fully expired, then confirms the app reconnects on its own (using the saved
"Stay Signed In" credential) and that the recovered session actually works — looping
several times so a single lucky pass can't hide a flaky one. It never opens the
settings page during recovery, which is the whole point.

## How to run

1. In [src/pkjs/index.js](src/pkjs/index.js), set `var TEST_REAUTH = true;`
   (near the top, in the "RE-AUTH SELF-TEST HARNESS" block). Optionally bump
   `TEST_REAUTH_ITERATIONS` (default 3).
2. Build and install on gabbro:
   ```bash
   pebble build
   pebble install --emulator gabbro
   ```
3. Start the log stream in another terminal:
   ```bash
   pebble logs --emulator gabbro
   ```
4. Sign in once so a credential is saved:
   ```bash
   pebble emu-app-config --emulator gabbro
   ```
   Enter your Wyze email, password, Key ID, API Key; keep **Stay Signed In** on; Save.
   The harness fires immediately after Save (and also on every app relaunch).

## Reading the results

```
[SELFTEST] ===== RE-AUTH SELF-TEST =====
[SELFTEST] persistence check — cached access_token=true, saved hash=true, autoReauth=true
[SELFTEST] --- cycle 1/3: simulating full session loss ---
[SELFTEST] cycle 1: PASS ✅ — silently reconnected and device list loaded (http=200 code=1), no settings page needed.
...
[SELFTEST] ===== DONE: 3 passed, 0 failed — ALL PASS ✅ =====
```

- **`persistence check`** answers "are the creds retained?" — `saved hash=true` and
  (on relaunch) `cached access_token=true` mean yes, they survived.
- **Each `cycle … PASS`** answers "does re-auth work?" — the session was wiped and the
  app rebuilt a working one with no manual login.
- **`ALL PASS`** = it works every time. Any `FAIL` line names the reason.

If you see `[SELFTEST] SKIP — no saved re-auth credential`, you haven't signed in yet
(or "Stay Signed In" was off) — sign in via `emu-app-config` and it will run.

## Running on a physical watch (e.g. emery / Pebble Time 2)

The harness is identical on real hardware — it runs in PebbleKit JS on your phone, not
on the watch — so only the CLI commands and the sign-in step change. This is the more
meaningful test because it exercises the real phone's localStorage persistence.

1. In the Pebble mobile app: **Settings → Developer → enable Developer Connection**,
   and note the phone IP shown there.
2. `pebble build`
3. Install and stream logs over the phone (swap `<PHONE_IP>`; or use `--cloudpebble`
   with no IP):
   ```bash
   pebble install --phone <PHONE_IP>
   pebble logs --phone <PHONE_IP>
   ```
4. Sign in: there is **no `emu-app-config`** on hardware. Open the **Pebble mobile app**,
   find **Wyze Control**, tap its **settings gear** — the Clay settings page opens in a
   webview. Enter credentials, keep **Stay Signed In** on, Save. Saving fires the same
   `webviewclosed` event on the phone, so the harness runs automatically (and again on
   every app relaunch).

The log output and PASS/FAIL interpretation are exactly the same as the emulator.

Command mapping: `--emulator gabbro` → `--phone <PHONE_IP>` (install/logs); and
`pebble emu-app-config` → open the app's settings from the Pebble mobile app.

## When done

Set `TEST_REAUTH = false`, rebuild, and reinstall. Note: each cycle performs a real
Wyze login, so keep iterations modest to avoid auth rate-limiting.

---

# Test Menu — Re-enable Instructions

The "** TEST **" menu item was a development shortcut that injects hardcoded Wyze
credentials and loads devices without requiring Clay configuration on a phone.
It has been commented out but all code is retained in-place.

## What it does

1. Adds a "** TEST **" row at the bottom of the main types menu
2. When tapped, sends a `TestAuth` AppMessage to PKJS
3. PKJS injects hardcoded email/API key/key ID, authenticates, and loads all devices
4. This bypasses the normal Clay settings flow entirely

## Files modified (all changes are comment blocks)

### src/c/menu_types.c
- **Line 6-8**: `s_type_names` array — add `"** TEST **"` as last entry
- **Line 7**: `s_type_indices` array — add `-99` as last entry  
- **Line 8**: Change `NUM_ROWS` from `9` to `10`
- **Draw callback**: Uncomment the `target_type == -99` block that draws the test row
- **Select callback**: Uncomment the `target_type == -99` block that calls `wyze_data_test_auth()`

### src/c/WyzeControl.c
- Uncomment `wyze_data_test_auth()` function definition

### src/c/wyze_data.h
- Uncomment `void wyze_data_test_auth(void);` declaration

### src/pkjs/index.js
- Uncomment the `d.TestAuth !== undefined` handler block
- Update credentials inside if needed

## Quick re-enable

Search for `test_menu_instructions` in all source files — each commented block
references this file. Uncomment those blocks and restore the arrays in menu_types.c:

```c
// menu_types.c line 6-8:
static char *s_type_names[] = {"* Shortcuts", "Lights", "Plugs", "Switches", "Cameras", "Locks", "Garage Doors", "Scales", "Others", "** TEST **"};
static int s_type_indices[] = {-1, 0, 1, 2, 3, 4, 5, 6, 99, -99};
#define NUM_ROWS 10
```

## Credentials (for reference)

These were hardcoded in the test handler — replace as needed:
- Email: configured in PKJS handler
- API Key: configured in PKJS handler
- Key ID: configured in PKJS handler
- Password: passed directly to `authenticateWyze()` in PKJS
