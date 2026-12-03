# Night Shift Soul Delta

A small, client-side Panorama HUD addon that shows a signed per-minute soul delta to the right of each hero's current soul total on both teams.

It overrides `panorama/layout/base_hud.xml`, retains the native `CitadelHud`, and reads the `GameTime` label and each player's `SoulsValue` from the top bar.

## Files

- `src/panorama/layout/base_hud.xml` — addon HUD root
- `src/panorama/scripts/night_shift_soul_delta.js` — per-player tracker
- `build.ps1` / `build.py` — Windows build wrapper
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

- If the HUD provides a soul total at `0:00`, the first delta appears at `1:00`. Each player needs snapshots at two consecutive `:00` marks.
- Check that each hero on both teams has a delta immediately to the right of their current soul total.
- A hero with `44k` at one minute mark and `46k` at the next should show `~+2k`.
- Gains are gold, losses are light red, and zero is light gray. Each delta has a dark background for contrast. A `~` indicates an estimate from an abbreviated HUD total.
- Each delta disappears after 15 seconds. A missed sample leaves the label hidden until the tracker has another consecutive pair.

While checking, search `console.log` for:

```text
[SoulDelta]
```

The in-game replay check verifies the live HUD lookup, label placement, and timing.

## Seek behavior

The tracker clears baselines after a backward clock movement or a forward jump larger than two game seconds between polls. After a seek or late HUD load, it starts from the next observed `:00` and shows a result after the following consecutive `:00`.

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
