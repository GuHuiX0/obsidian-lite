# AI Agent Deployment & Source Reconstruction Instruction (`obsidian-lite`)

You are an AI coding/deployment agent operating on a **Windows 11** target machine that has **Node.js + npm** (and **no `pnpm`**, **no Obsidian**, and no external Markdown editor installed).

Your mission is to:
1. Reconstruct the complete `obsidian-lite` source tree **losslessly** from `gitingest.txt` (Source repository: `https://github.com/GuHuiX0/obsidian-lite`).
2. Install dependencies via `npm` and explicitly install the Electron binary.
3. Run static typechecking, unit tests, and production build (which compiles Main/Preload/Renderer bundles and generates the custom app icon assets).
4. Create a Windows Desktop shortcut with the app icon and verify startup.

---

## Strict Constraints & Ground Truth

- **Lossless reconstruction only**: Never summarize, abbreviate, omit imports, add `// ... rest of file` placeholders, or "clean up" code. Every reconstructed file must match `gitingest.txt` byte-for-byte (LF line endings are fine).
- **No `pnpm` required**: All scripts in `package.json` use pure `node`, `tsc`, and `esbuild`. Use `npm` equivalents (`npm install`, `npm run typecheck`, `npm test`, `npm run build`, `npm run create-shortcut`, `npm start`).
- **Node.js requirement**: `node >= 22.12.0` (declared in `package.json` `"engines.node"`).
- **Zero binary blobs in `gitingest.txt`**: `node_modules/`, `out/`, `.png`/`.ico`/`.exe` binaries are intentionally excluded from `gitingest.txt`. The custom app icon (`out/assets/icon.png` and `out/assets/icon.ico`) is generated purely by `scripts/generate-icon.mjs` during `npm run build`.
- **Electron binary requires explicit install**: `electron@45.x` does **not** automatically download `electron.exe` during `npm install`. You **must** run `node node_modules/electron/install.js` after `npm install`.

---

## Step 1: Reconstruct the Source Tree from `gitingest.txt`

Create an empty target directory (for example `C:\apps\obsidian-lite` or `D:\obsidian-lite`) and set it as your working directory.

### Option A (Preferred): `gitingest.txt` is saved on disk in the target directory

Run this PowerShell command (uses a single-quoted Here-String piped to `node -` so PowerShell escaping never corrupts quotes):

```powershell
@'
const fs = require('fs');
const path = require('path');

const raw = fs.readFileSync('gitingest.txt', 'utf8').replace(/\r\n/g, '\n');
const headerRe = /^================================================\nFILE: ([^\n]+)\n================================================\n/gm;
const matches = [...raw.matchAll(headerRe)];

if (matches.length === 0) {
  throw new Error('No FILE blocks found in gitingest.txt');
}

for (let i = 0; i < matches.length; i++) {
  const relPath = matches[i][1].trim();
  const start = matches[i].index + matches[i][0].length;
  const end = i + 1 < matches.length ? matches[i + 1].index : raw.length;
  let body = raw.slice(start, end);
  if (body.endsWith('\n\n')) {
    body = body.slice(0, -2);
  }
  const dest = path.resolve(process.cwd(), ...relPath.split('/'));
  if (!dest.startsWith(path.resolve(process.cwd()) + path.sep)) {
    throw new Error(`Unsafe path detected: ${relPath}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, body, 'utf8');
}

console.log(`Extracted ${matches.length} files successfully.`);
'@ | node -
```

Verify the printed file count matches the total number of `FILE:` entries in the directory tree at the top of `gitingest.txt` (currently **55 files**). Do not delete `gitingest.txt` until verification passes (or move it aside outside the project if not needed).

### Option B: `gitingest.txt` was pasted directly into your prompt context

1. Read the `Directory structure:` header at the top of `gitingest.txt` and enumerate every file path.
2. For each block delimited by:
   ```text
   ================================================
   FILE: <relative/path/to/file>
   ================================================
   <exact file contents>
   ```
   write `<relative/path/to/file>` with the **exact** block content (creating parent directories automatically).
3. Pay special attention to small/empty or config files (`package.json`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `electron.vite.config.ts`, `sample-vault/**`, `scripts/*.mjs`, `tests/*.test.mjs`). Verify every single file from the directory tree exists on disk with non-truncated content.

---

## Step 2: Check Node.js & Install `npm` Dependencies

Run in PowerShell inside the reconstructed project directory:

```powershell
node -v
npm -v
```

Confirm Node.js is `v22.12.0` or newer. Then install Node packages:

```powershell
npm install
```

*(Optional, if `registry.npmjs.org` is slow or unreachable in China)*:

```powershell
npm install --registry=https://registry.npmmirror.com
```

---

## Step 3: Download the Electron Binary (`electron.exe`)

Run the Electron installer explicitly:

- **Standard network**:
  ```powershell
  node node_modules/electron/install.js
  ```

- **China / slow GitHub Releases mirror**:
  ```powershell
  $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
  node node_modules/electron/install.js
  ```

- **Offline / Air-gapped fallback**:
  If the machine has no direct access to GitHub Releases or `npmmirror.com`, place the matching `electron-v<version>-win32-x64.zip` + `SHASUMS256.txt` into `%LOCALAPPDATA%\electron\Cache\` (or run a local static HTTP server pointing `$env:ELECTRON_MIRROR` at it), then run `node node_modules/electron/install.js`. Check exact version via `node -p "require('./node_modules/electron/package.json').version"`.

Verify the binary exists:

```powershell
Test-Path .\node_modules\electron\dist\electron.exe
```

Must return `True`.

---

## Step 4: Verify Typecheck, Tests & Production Build

Run all three verification commands sequentially and require exit code `0` on each:

```powershell
npm run typecheck
npm test
npm run build
```

Verify the build output artifacts exist:

```powershell
Test-Path .\out\main\index.js
Test-Path .\out\preload\index.js
Test-Path .\out\renderer\index.html
Test-Path .\out\renderer\assets\main.js
Test-Path .\out\renderer\assets\main.css
Test-Path .\out\assets\icon.png
Test-Path .\out\assets\icon.ico
```

All seven checks must return `True`.

---

## Step 5: Create Custom-Icon Desktop Shortcut & Smoke-Launch

Create the Windows Desktop shortcut (`Obsidian Lite.lnk`) pointing to `node_modules\electron\dist\electron.exe` with `out\assets\icon.ico`:

```powershell
npm run create-shortcut
```

Verify launch options:

- **Open with the bundled demo vault**:
  ```powershell
  npm start -- --vault=.\sample-vault
  ```
- **Open normally (restores last vault, or displays the Obsidian-style Vault Switcher modal)**:
  ```powershell
  npm start
  ```
- **Double-click Desktop shortcut `Obsidian Lite`**: launches without any terminal window after setup is complete. Users can open, create, switch vaults (`Ctrl+Shift+O` or sidebar vault switcher), and toggle UI language (`中文` / `EN`) in the app.

---

## Final Report Format (When Reporting Back to User)

After finishing, confirm concisely:
1. Total source files reconstructed and target install path.
2. Output of `npm run typecheck`, `npm test` (pass/fail count), and `npm run build`.
3. Confirmation that `node_modules\electron\dist\electron.exe` and `out\assets\icon.ico` exist.
4. Path of the created Desktop shortcut (`Obsidian Lite.lnk`) and smoke-launch verification result.
