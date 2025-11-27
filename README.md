Time Tracker (New)
------------------
Use the new time tracker at `http://localhost:8080/tracker.html`.

Features:

New features:
Features:
Home page and places
- `home.html` provides a 14-day overview chart and a map of places
- Click a marker to filter the chart by place
- Use `Manage Places` in `tracker.html` to add or edit workplace locations
 
Branding & Theme
- The app name has been updated to "Clock In-Clock Out".
- Color theme: Purple -> Blue -> Black (accent gradient), optimized for contrast and readability.
\- Tooltips have been added across actions for helpful guidance.
\- Mobile improvements: stacked table rows, larger touch targets, and a floating Start/Stop button for quick access on phones.
Try it:

1. Start the server (see earlier steps for npm or Python server options)
2. Visit http://localhost:8080/tracker.html
3. Click Start, add a note, and click Stop when finished
4. Export your logs via Export Button in the UI

# Particle Morph Demo

This small demo shows how to morph canvas-based particles between text and a circle using plain JavaScript.

What I changed:
- Added `index.html` with Bootstrap (CDN) to style the interface.
- Replaced the broken `the_coding.js` with a working canvas-based particle morph logic.

How to run:
1. Install dependencies (optional if using `npx`):

```powershell
npm install
```

2. Start the dev server (serves the workspace root at http://localhost:8080):

Option A — (Preferred) Using Node.js/npm

```powershell
# (optional) install local dev dependencies
npm install

# run the http-server on port 8080
npm start
```

Option B — (No npm) Using Python 3 (no install required if Python is already present)

```powershell
# if you have the Python launcher (recommended)
py -3 -m http.server 8080

# or if `py` is not available, try
python -m http.server 8080
```

3. Open `index.html` in a browser directly at http://localhost:8080/index.html, or in VS Code press F5 to run a preferred debug configuration. Pick the `Launch Chrome against localhost` configuration if you have npm installed, or choose `Launch Chrome against localhost (Python)` if you prefer the Python server.

Running server via Node.js without npm
-------------------------------------
If `node` is installed but npm isn't available, you can still run the provided local Node server that doesn't require building or installing extra packages:

```powershell
# Start using the provided Node script (detached background process)
powershell -ExecutionPolicy Bypass -File scripts\start-node-server.ps1

# Stop server
powershell -ExecutionPolicy Bypass -File scripts\stop-node-server.ps1
```

If you want `node` and `npm` available directly in your terminal sessions, install Node with the official installer from https://nodejs.org or use `winget install -e --id OpenJS.NodeJS.LTS`, then restart your terminal.

If you installed Node but still see `npm` not recognized, you may need to update your PATH (this will apply to new terminals after restart):

Powershell (recommended):
```powershell
$old = [Environment]::GetEnvironmentVariable('Path', 'User')
if(-not $old.Contains('C:\Program Files\nodejs')) {
	setx PATH "$old;C:\Program Files\nodejs"
}
```

After adding Node to PATH, close and re-open your PowerShell window to pick up the new PATH.

Notes:
- Bootstrap is included via CDN at the top of `index.html`.
- The demo is intentionally lightweight and avoids frameworks or Three.js to keep it simple and easy to run.
 
If you prefer to skip `npm` altogether, you can also right-click `index.html` and select "Open with Live Server" (VS Code extension) to open the page directly.

Installing Node.js (npm)
--------------------------
If you want to run the `npm start` script and don't have npm/Node installed, here are a few quick options for Windows:

- Official Node installer (recommended):
	1. Go to https://nodejs.org and download the LTS installer.
	2. Run the installer and restart your terminal (or system) if needed.

- Winget (command-line install, Windows 10/11):

```powershell
winget install -e --id OpenJS.NodeJS.LTS
```

- Chocolatey (if you use chocolatey):

```powershell
choco install -y nodejs-lts
```

Verify installation (after restarting any terminal):

```powershell
node -v
npm -v
Buttons & Controls (Tracker)
- Start: Green (Start) — Press to begin a session (records start time and selected place).
- Stop: Red (Stop) — Press to end the active session (records end time).
- Add Entry: Yellow (Add) — Add a manual entry with specific start/end and place.
- Exports: use Export All / Filtered / Running to export CSVs.

Server: the app runs as a static site. To start the server easily, use the provided PowerShell script or VS Code task:
```powershell
# Start local node server (writes .server.pid)
powershell -ExecutionPolicy Bypass -File scripts\start-node-server.ps1

# Stop local node server
powershell -ExecutionPolicy Bypass -File scripts\stop-node-server.ps1
```
```

If you still see `npm` not recognized, make sure you closed and reopened the shell (so PATH is reloaded), or unzip the installer PATH notes and add Node to PATH manually.
