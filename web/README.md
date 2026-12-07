# Carnatic Notation Studio (`ui/web`)

A zero-backend React + TypeScript web app for authoring Carnatic music notations from scratch and refining transliterated `score.json` files produced by the `carnatic-notation-digitizer` skill.

- **Canonical format**: Reads and writes the exact `score.json` schema consumed by `.agents/skills/carnatic-notation-digitizer/scripts/render_notation.py`.
- **Google SSO + Google Drive**: Users sign in with Google and manage each song as a **Project** subfolder (`Carnatic Notation Studio/<Project Name>/score.json`) in their own Google Drive (`drive.file` scope — the app cannot read other Drive files). Future artifacts (PDFs, `.tex`, scans) can live alongside `score.json` inside each project folder.
- **Allowlist access control**: Enforced server-side by Google Cloud OAuth **Testing** mode (up to 100 allowlisted Google accounts) plus an optional client-side allowlist via `VITE_ALLOWED_EMAILS`.
- **Authoring & verification**: Rāga/Tāḷa presets, editable `cell_aksharas` grids, keyboard-first swara entry, IAST diacritic toolbar, live duration checksum & rāga-scale audit, undo/redo, full-score printable view, and direct `.tex` export.

---

## 1. Google Cloud Setup (Required once)

Because GitHub Pages hosts static files with no backend, Google's own OAuth Testing mode provides real server-side allowlist enforcement for up to **100 Google accounts** with zero app verification required:

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Enable **Google Drive API**:
   - **APIs & Services → Library → Google Drive API → Enable**.
3. Configure the **OAuth consent screen** (Google Auth Platform → Audience / Branding):
   - User Type: **External**.
   - Publishing status: Keep it in **Testing** (do **not** publish to production).
   - **Test users**: Add the exact Google email addresses you want to allowlist (up to 100 accounts). Google blocks all other accounts before issuing a token.
   - Scopes: add `https://www.googleapis.com/auth/drive.file`, `openid`, `email`, `profile`.
4. Create an **OAuth 2.0 Client ID**:
   - **APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application**.
   - Under **Authorized JavaScript origins**, add:
     - `http://localhost:5173` (for local development)
     - `https://<your-github-username>.github.io` (for GitHub Pages; note: origin only, no trailing slash or repo subpath)
   - Copy the generated **Client ID** (`*.apps.googleusercontent.com`).

---

## 2. Local Development

```bash
cd ui/web
npm install
cp .env.example .env.local
```

Edit `ui/web/.env.local`:

```env
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
# Optional second layer (plain emails or sha256:<hex> hashes, comma-separated):
VITE_ALLOWED_EMAILS=you@gmail.com,friend@gmail.com
VITE_DRIVE_FOLDER_NAME=Carnatic Notation Studio
```

Start the dev server:

```bash
npm run dev
```

> **Tip (UI preview without OAuth):** To preview the editor locally before setting up Google Cloud, add `VITE_DEV_BYPASS_AUTH=true` to `.env.local`. This flag is strictly ignored in production builds (`import.meta.env.DEV` only).

---

## 3. Deploying to GitHub Pages

This repository includes `.github/workflows/deploy-pages.yml`.

1. Push this repo to GitHub (default branch `main`).
2. In your GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open **Settings → Secrets and variables → Actions → Variables** tab and add:
   - `VITE_GOOGLE_CLIENT_ID`: your Google OAuth Web Client ID
   - `VITE_ALLOWED_EMAILS` *(optional)*: comma-separated emails or `sha256:<hash>` entries (you can generate a hash in PowerShell or bash, e.g. `echo -n "alice@gmail.com" | sha256sum`)
   - `VITE_DRIVE_FOLDER_NAME` *(optional)*: defaults to `Carnatic Notation Studio`
4. Push to `main` (or trigger the workflow manually from the **Actions** tab). Your app will deploy to `https://<your-username>.github.io/<repo-name>/`.

---

## 4. Keyboard Shortcuts (Swara Editor)

| Key | Action |
| --- | --- |
| `S R G M P D N` | Set swara letter |
| `,` | Set kārve (extension comma) |
| `X` | Set empty beat / rest (`×`, exported as `$\times$`) |
| `?` | Mark uncertain position for review |
| `0` / `1` / `2` / `3` | Set speed underline (1×, ½×, ¼×, ⅛×) |
| `↑` / `↓` | Shift octave (mandra `.` ↔ madhya ↔ tāra `'`) |
| `←` / `→` | Navigate across notes and cells |
| `Enter` | Insert a new note after current (inherits current speed) |
| `Shift+Enter` | Toggle focus between swara and sāhitya syllable |
| `Backspace` | Delete comma/empty note and move left |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+S` | Save to Google Drive (or download JSON in local preview) |

---

## 5. Testing & Building

```bash
npm test       # Run Vitest unit tests (checksums, rāga audit, allowlist, LaTeX export)
npm run build  # TypeScript check + production Vite bundle in dist/
```
