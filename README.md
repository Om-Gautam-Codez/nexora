Step 1: Download as zip
Step 2: extract it on desired location
Step 3: Prerequisite (one time): Install Node.js LTS from https://nodejs.org (accept defaults; restart PC after install).
Then:
* Extract NEXORA-source-clean.zip anywhere.
* Open PowerShell inside the extracted nexora folder (right-click the folder in File Explorer → Open in Terminal).
* Paste this single block:
powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
npm install
npm run dev

# NEXORA — Upload. Organize. Discover. Download:
NEXORA is a **local-first desktop content platform for Windows**, built with Electron.
It lets multiple local accounts on the same PC upload, organize, search, lock, archive
and download many kinds of digital content — everything stays on that machine.
No server, no cloud, and no credentials or user data in the source repository.

## Features:
- **Accounts** — Sign Up (name, +91 phone, email, strong password + recovery phrase),
  Log In (name + password), Log Out (ends session), permanent Sign Out
  (deletes the account and all its data), password change using current password
  (entered twice) **or** recovery phrase.
- **Password UX** — live rule checklist (8+ chars, upper, lower, number, special),
  show/hide eye toggle on all password fields, optional saved-password autofill
  (encrypted with Windows DPAPI via Electron safeStorage) on the Log In screen only.
- **Content types** — Files (many extensions), Folders (hierarchy preserved),
  ZIP Folders (safe extraction), Apps & Games (Installer / Portable / Folder-based /
  Package with metadata: version, developer, description, supported OS),
  Videos, Audio, Images.
- **Uploads & Downloads** — per-user upload history; download history recorded;
  folders download as **Folder** or **ZIP**; SHA-256 hashes stored.
- **Search** — drop-up menu above the SEARCH button with 8 portals
  (Files, Folders, ZIP Folders, Apps, Videos, Audio, Games, Premium Search).
  Each portal has live search, sort (Alphabetically / Uploaded Time),
  scrollable list, and an explorer-style breadcrumb path.
- **Settings** — Your Profile Details, Password (+ Saved Passwords), Your Downloads,
  Your Uploads (upload lab + Make Premium toggle), Subscription / Purchases,
  Archive, Sign Out.
- **Archive** — 8 private category folders. Per-category search / sort / +Upload
  with strict category-only file acceptance. Per-item Lock/Unlock using a separate
  **Archive Password + Archive Recovery Phrase** (change via old×2 or phrase).
  Locked items cannot be downloaded. Unarchive returns the item to Your Uploads.
- **Premium** — perks with Buy / Subscribe (Premium Search Access ₹199/mo,
  Priority Downloads ₹99/mo, NEXORA Pro Bundle ₹499/mo), subscription status card,
  cancel subscription, purchase history. Premium Search is backend-gated;
  "Make Premium" marks your uploads exclusive (hidden from normal portals,
  shown in Premium Search to premium users). Public downloads of premium items
  by non-premium users are blocked server-side.
- **Safety** — executable downloads show an explicit warning and never auto-run;
  Run/Open requires a second confirmation. ZIP extraction blocks path traversal.
  Passwords and recovery phrases are scrypt-hashed; no plaintext secrets stored.
- **UI** — light + dark theme (persisted), colorful light default, responsive
  layout from desktop down to small windows, toast notifications, clean modals.

## Tech Stack:
- **Electron 29** — desktop shell, IPC, safeStorage
- **sql.js** — SQLite via WebAssembly (no native compilation)
- **adm-zip** — safe ZIP handling
- **Vanilla HTML/CSS/JS** — no frontend framework

## Data & Privacy:
- All runtime data (SQLite database, uploads, downloads, archive, saved credentials)
  lives in `%APPDATA%\nexora\` — completely outside the project folder.
- The repository contains **no credentials, no user data, no database**.
  `.gitignore` excludes `node_modules/`, `dist/`, databases, `.env`, and credential files.
- Multiple accounts share one local database on the same machine; per-user data
  (uploads, downloads, archive, purchases) is isolated, while public non-premium
  uploads are discoverable across local accounts.

## Run Locally:
1. Install Node.js LTS from https://nodejs.org
2. Extract the project, open PowerShell in the `nexora` folder
3. Run:
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
   npm install
   npm run dev

## Limitations:
- Local machine only — no internet sync, no server, no peer-to-peer yet.
- Payments are simulated locally (purchase record + subscription activation).
- Very large uploads use synchronous copies/hashing and may briefly block the UI.
