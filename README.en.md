# Lumina

**Keep your folders. Find your photos. Browse them on your phone.**

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

<img src="apps/desktop/renderer/public/lumina-album-icon-256.png" width="80" alt="Lumina album icon">

Lumina is a local photo and video manager for Windows. Add existing folders to browse, search, tag and organize their contents without moving the originals. No cloud account is required. Optional local accounts, an encrypted vault and phone viewing on your local network are included.

**2.0.0 · Windows 10 / 11 x64 · Chinese, English and Japanese**

[Download](https://github.com/710765989/Lumina/releases/tag/v2.0.0) · [User guide (Chinese)](docs/user-guide.md) · [Report an issue](https://github.com/710765989/Lumina/issues)

## Why use it?

| Your problem | How Lumina helps |
| --- | --- |
| Photos are scattered across folders and drives | Browse them together by time, tags, names and formats while keeping originals in place |
| One image fits several categories | Use multiple tags or album references without duplicating the original file |
| You repeatedly collect the same kinds of images | Smart albums follow tag rules; directory rules can classify newly added files |
| You want to clean up copies | Compare exact duplicates and visually similar images before deciding what to remove |
| People share your PC | Enable local accounts with album access and separate permissions for hidden content |
| Hiding sensitive media is insufficient | Encrypt originals and previews in a vault stored in a location you choose |
| You want to view PC photos on a phone | Enable LAN viewing and sign in or pair; the phone reuses PC media caches |

Everyday organization works offline. Phone viewing requires the PC to remain running and reachable. Lumina shows its Windows tray icon from startup: right-click to quit directly, or keep LAN access and tasks running while the window is hidden.

## See it in action

Four views, a timeline, thumbnail zoom and optional rearrangement animation:

![Browsing and changing thumbnail size](docs/images/gallery-browsing.gif)

Hierarchical tags and combined search conditions help narrow a large collection. Chinese supports pinyin; Japanese supports kana and romaji; English matches names and aliases. The Japanese dictionary generates readings, not translations.

![Searching with tags and filenames](docs/images/tag-search.gif)

These compressed demos use an isolated sample library and do not represent performance on every device.

## Get started

1. Install Lumina, or fully extract the portable ZIP and run `Lumina.exe`.
2. In General → Directory settings, add a media folder and confirm the cache location before the first scan.
3. Try search, tags and albums. Adding a folder indexes existing files; importing copies files to the destination you confirm.
4. For a phone, enable LAN viewing in General, select a network address and access scope, then open the displayed address on the same Wi-Fi.
5. Prefer HTTPS. The phone's More page provides a certificate download and trust instructions. iOS also requires enabling full trust. Home-screen installation depends on the browser and OS.

The phone viewer supports photos, videos, common Live Photos, four views, original-image zoom, rotation, fullscreen and a filmstrip. Remembered sign-in and automatic login require trusted HTTPS; sign out or forget the account on shared devices. **Phone access is currently view-only: upload, editing, deletion, download and anonymous sharing are not available.**

## What is new in 2.0?

- Optional local login, display names, granular permissions and album access.
- An encrypted vault, separate recovery codes, account rescue, audit records, organization backups and task archives.
- LAN phone viewing, HTTPS setup, remembered phone login and background tray operation.
- Common Apple/Android Live Photos, tag paths, batch tasks and cache improvements.
- PC playback choices for unsupported videos: the default player, a generated compatible video, or another player you select. Selected detail text takes priority when copying.

Historical local `3.x` builds used development numbering. **2.0.0** is the next public release after 1.0.1, with those improvements included. M3/M4 are milestones, not app version numbers. See [release notes (Chinese)](docs/release-2.0.0.md).

## Downloads

From the [2.0.0 release](https://github.com/710765989/Lumina/releases/tag/v2.0.0):

| File | Purpose |
| --- | --- |
| `Lumina-2.0.0-Setup-x64.exe` | Windows installer with location and language selection |
| `Lumina-2.0.0-win-x64.zip` | Portable runtime; extract everything and run `Lumina.exe` |
| `Lumina-2.0.0-source.zip` | Sanitized source for reading and building, not a runnable app |
| `SHA256SUMS.txt` | SHA-256 checksums |

Users do not need to install Node.js, Python or FFmpeg. English/Japanese shortcuts are named “Lumina”; the Chinese shortcut is “光匣 Lumina”. The installer is unsigned, so Windows may show an unknown publisher. Check the source and checksum:

```powershell
Get-FileHash .\Lumina-2.0.0-Setup-x64.exe -Algorithm SHA256
```

## Your files and security

- Originals, the organization database and disposable media caches are different. Do not delete `lumina.db` or active `-wal/-shm` files as cache.
- Hiding is not encryption. The vault encrypts originals and previews; ordinary caches are not encrypted. Corresponding plaintext media caches are cleared when media enters the vault. Encryption does not secure an already compromised, logged-in PC.
- Account rescue and vault recovery use separate codes. An account rescue code alone cannot decrypt the vault. There is no default bypass password; losing both credentials and recovery material may mean losing access.
- Organization backups exclude original media and vault ciphertext. Back those up separately. Copying the program folder does not migrate your data.
- This release uses schema23 and creates a database copy before upgrading older schemas. Back up first; never open the upgraded database with an older app or run two versions against it.
- Codec and manufacturer support varies. Some HEIF, RAW, videos and Live Photos may not decode. Use an external player or compatible video where available. LAN access is designed for a trusted network, not a hardened public internet deployment.

Cache and vault locations can be changed; migration of the entire user-data directory is still planned. Uninstall keeps the user database by default; external caches remain, while caches inside the installation directory may be removed with it. Check the actual paths and [guide](docs/user-guide.md).

## Build and roadmap

Windows x64, Node.js 22.13+ and pnpm 11.25.0 are required. Native dependencies may require Python and Visual Studio C++ Build Tools.

```powershell
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm --filter @lumina/desktop dev
```

Use `pnpm --filter @lumina/desktop package:zip` or `package:installer`; output is under `apps/desktop/release/`. Building downloads dependencies. Published source excludes personal libraries, databases, caches, logs and credentials. No project-wide source license has been selected; source visibility is not an open-source license grant. See [third-party notices](THIRD_PARTY_NOTICES.md).

The M3 functional scope is complete; M4 provides LAN viewing. Phone writing/sharing, full data migration, a theme library, cloud sync and AI remain planned. Physical-device matrices, long runs with 100,000 real files, cross-machine recovery and external security review are still pending; a stable version number does not claim these are complete.

[Development status](docs/development-status.md) · [Roadmap](docs/光匣Lumina-版本开发计划与待办清单.md) · [Architecture](docs/architecture.md)

When reporting an issue, include the version, OS and steps. Remove private paths, names, location data and credentials. Do not upload your real database or library.
