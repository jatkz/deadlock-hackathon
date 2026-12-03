# Night Shift Soul Delta

A small, client-side Panorama HUD addon that shows a signed per-minute soul delta to the right of each hero's current soul total on both teams.

It overrides `panorama/layout/base_hud.xml`, retains the native `CitadelHud`, and reads the `GameTime` label and each player's `SoulsValue` from the top bar.

## Files

- `src/panorama/layout/base_hud.xml` — addon HUD root
- `src/panorama/scripts/night_shift_soul_delta.js` — per-player tracker
- `config.json` — delta display mode
- `build.ps1` / `build.py` — build the VPK, with optional replay data
- `replay_breakdown.py` — prepare soul-source windows from public match metadata
- `dist/pak58_dir.vpk` — the file installed into Deadlock

## Windows build

### 1. Install prerequisites

Install Python 3 and make sure `python` works in PowerShell:

```powershell
python --version
```

Download `modlock` for Windows and put `modlock.exe` on `PATH`: https://github.com/paralin/modlock/releases

Open a new PowerShell and verify:

```powershell
modlock --help
```

### 2. Build

From the project folder:

```powershell
cd C:\path\to\deadlock-hackathon-proj\night-shift-soul-delta
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

The result is:

```text
dist\pak58_dir.vpk
```

This project does not require a Valve SDK or ResourceCompiler.

## Delta display mode

Set `delta_mode` and `display_seconds` in `config.json` and rebuild the VPK. The duration defaults to `30` and accepts whole numbers from `1` to `60`.

| Mode | Display |
| --- | --- |
| `trailing` | Show the delta for the first `display_seconds` game seconds of each minute. Refresh every 3 game seconds using the sample from 60 seconds earlier. |
| `minute` | Compare consecutive `:00` snapshots and show that delta for `display_seconds` seconds after it appears. |

## Manual install

Stop Deadlock before editing files. Close Steam if you prefer. Make a backup of `game\citadel\gameinfo.gi`.

Typical Steam path:

```text
C:\Program Files (x86)\Steam\steamapps\common\Deadlock\game\citadel\addons
```

For a custom Steam library, replace `C:\Program Files (x86)\Steam` with that library's root.

1. Copy `dist\pak58_dir.vpk` into:

```text
<SteamLibrary>\steamapps\common\Deadlock\game\citadel\addons\pak58_dir.vpk
```

If another addon already occupies `pak58`, choose the next free `pakNN` name. Keep the `_dir.vpk` suffix.

2. Open:

```text
<SteamLibrary>\steamapps\common\Deadlock\game\citadel\gameinfo.gi
```

Inside the `SearchPaths` block, ensure this first non-commented entry is present:

```text
Game citadel/addons
```

Do not add it twice. Reference format:

```text
SearchPaths
{
    Game citadel/addons
    Game citadel
    ...
}
```

If the game later says a mod conflicts or patches reset the line, restore the backup and remove the VPK.

3. Add this launch option under Deadlock's Steam Properties → Launch Options:

```text
-condebug
```

4. Start Deadlock. Open Spectator or a replay. The console log is:

```text
<SteamLibrary>\steamapps\common\Deadlock\game\citadel\console.log
```

## Replay test

Load a replay from the start and play it at normal speed.

- If the HUD provides a soul total at `0:00`, the first delta appears at `1:00`. Each result needs two samples exactly 60 game seconds apart.
- Check that each hero on both teams has a delta immediately to the right of their current soul total.
- In trailing mode, a hero with `44k` at `10:06` and `46k` at `11:06` should show `~+2k` at `11:06`.
- Gains are gold, losses are light red, and zero is light gray. Each delta has a dark background for contrast. A `~` indicates an estimate from an abbreviated HUD total.
- With the default 30-second duration, trailing mode hides the delta at `:30` for the rest of the minute.

While checking, search `console.log` for:

```text
[SoulDelta]
```

Trailing mode logs each refresh time, including refreshes where the rounded delta looks the same.

The in-game replay check verifies the live HUD lookup, label placement, and timing.

### Soul breakdown for a specific replay

From the mod directory, run `python build.py --match-id 147726071` or `.\build.ps1 -MatchId 147726071` in PowerShell. Use the Match ID of the replay you want to watch. This embeds the available soul-source snapshots from [Deadlock API](https://api.deadlock-api.com/docs/) into `dist/pak58_dir.vpk`. The build without a Match ID produces the standard delta HUD.

Replace your installed VPK with the new build. Open the replay with the matching hero roster and English HUD names. Starting at the first recorded snapshot, a small `+` at the lower-right of each hero portrait opens their latest completed window. In match `147726071`, look for `0:00–3:00` at `3:00` and `3:00–6:00` at `6:00`. The one-minute delta still uses its own timing.

The popup uses the source categories and timestamps recorded by the game, including grouped categories such as Rift and Urn. Unattributed change is the part of a recorded net soul change that the source rows and recorded losses do not explain.

Click `×` or the same hero's `+` to close the breakdown. The popup also closes automatically after 30 seconds. With `-condebug` enabled, search `console.log` for `[SoulDelta] breakdown` to check whether the HUD receives each click.

## Seek behavior

The tracker clears its samples after a backward clock movement or a forward jump larger than two game seconds between polls. After a seek or late HUD load, it needs about a minute of playback to collect the samples for a new delta.

## Uninstall

Stop Deadlock.

1. Remove:

```text
<SteamLibrary>\steamapps\common\Deadlock\game\citadel\addons\pak58_dir.vpk
```

2. Restore `game\citadel\gameinfo.gi` from your backup, or remove only the `Game citadel/addons` line if no other addon VPK remains. Do not remove this line while another addon depends on it.

3. Restart Deadlock.

## Local verification

From the mod directory, check JavaScript syntax and build the VPK with Modlock on `PATH`.

```bash
node --check src/panorama/scripts/night_shift_soul_delta.js
python3 build.py
```

Use the replay test above to verify the result in Deadlock.
