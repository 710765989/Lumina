# Lumina

**Keep your files where they are. Browse, organize and find your photos in one place.** Lumina is a local photo and video manager for Windows. Add existing folders, then search by time, filename, format, tags and albums. A file can belong to multiple tags and albums without copying the original.

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

> GitHub release **2.4.28** uses database schema 26 and adds mobile organization, uploads and review, downloads and sharing, plus HDR and RAW/HEIF previews. See the [2.4.28 release notes](docs/release-2.4.28.md) and [roadmap](docs/光匣Lumina-版本开发计划与待办清单.md).

<img src="apps/desktop/renderer/public/lumina-album-icon-256.png" width="80" alt="Lumina album icon">

[Download public release 2.4.28](https://github.com/710765989/Lumina/releases/tag/v2.4.28) · [User guide](docs/user-guide.md) · [Report an issue](https://github.com/710765989/Lumina/issues)

## What does it help with?

| Common problem | How Lumina helps |
| --- | --- |
| Photos are scattered across drives and folders | Add existing folders and browse or search them together while keeping originals in place |
| One photo fits several topics | Reference the same original from multiple tags or albums |
| You repeatedly organize the same kinds of files | Smart albums follow tag conditions; directory rules can classify new files |
| You are worried about deleting the wrong copy | Compare exact duplicates and visually similar items before deciding |
| Several people use the same PC | Optional local accounts, album access scopes and granular permissions |
| Hiding sensitive files is not enough | Encrypt originals and previews in a vault whose location you choose |
| You want to browse PC photos on a phone | Enable LAN access and browse PC content according to account permissions |

Everyday organization works offline. LAN viewing requires the PC to be running and reachable. Version 2.4.28 also has an optional remote proxy entry, disabled by default, which requires your own domain and HTTPS proxy. Real-world public deployment and external security review are still pending. Lumina shows a Windows tray icon at startup and can keep LAN access and background tasks running while its window is hidden.

## Browse and search

Use four gallery views, a timeline, thumbnail zoom and optional rearrangement animations.

![Browse and change thumbnail size](docs/images/gallery-browsing.gif)

Tags support hierarchies, multiple parent references and path search. Search Chinese tags by pinyin, Japanese by kana or romaji, and English by name or alias.

![Search with tags and filenames](docs/images/tag-search.gif)

The compressed GIFs use an isolated sample library. They do not represent performance or frame rate on every device.

## Get started

1. Download the installer from the public release page, or fully extract the portable package and run `Lumina.exe`.
2. In **General → Directory settings**, add an existing media folder and confirm the cache location before its first scan.
3. Adding a folder indexes its files without moving originals. **Import** copies files to the destination you confirm.
4. For phone access, open **General → LAN viewing**, choose a network address and access scope, then visit the displayed address from the same network.
5. HTTPS is recommended. The phone's **More** page provides a certificate download and setup instructions. iOS also requires full trust in system settings.

On your phone, you can edit, upload, review, download and share with a passphrase when your account has permission. Keep the PC running to use these features.

## Version changes

The previous release, 2.0.0, includes local accounts and album permissions, an encrypted vault, recovery codes and account rescue, audit records, LAN phone viewing, common Live Photos and PC video playback options. See the [2.0.0 release notes](docs/release-2.0.0.md).

Version 2.4.28 adds mobile editing and organization, original HDR previews and SDR compatibility previews, RAW/HEIF decoding, text watermarks and optional remote access through a proxy. It improves scanning, caching, the viewer and mobile navigation. Task history can now include pending and paused tasks when clearing records.

## Download public release 2.4.28

Choose a file from the [GitHub 2.4.28 release page](https://github.com/710765989/Lumina/releases/tag/v2.4.28):

| File | Purpose |
| --- | --- |
| `Lumina-2.4.28-Setup-x64.exe` | Windows installer with installation location and language selection |
| `Lumina-2.4.28-win-x64.zip` | Portable runtime. Extract all files and run `Lumina.exe` |
| `Lumina-2.4.28-source.zip` | Sanitized source for reading and building, not a runnable app |
| `SHA256SUMS.txt` | SHA-256 checksums |

Normal use does not require separate Node.js, Python or FFmpeg installation. The installer is unsigned, so Windows may show an unknown publisher. Verify the download with PowerShell:

```powershell
Get-FileHash .\Lumina-2.4.28-Setup-x64.exe -Algorithm SHA256
```

## Files, security and migration

- Originals, the database and media caches serve different purposes. The database stores indexing and organization data. Caches store thumbnails and previews. Do not delete `lumina.db` or active `-wal/-shm` files as cache.
- Hiding controls visibility. The vault encrypts originals and previews. Ordinary caches are not encrypted. Vault recovery codes and account rescue codes are separate. Account rescue cannot decrypt the vault.
- Organization backups exclude original media and vault ciphertext, which need separate backups. The database, media cache and vault each have their own locations and migration flows. Moving the entire user-data directory as one operation is still pending.
- Version 2.4.28 uses schema 26, and 2.0.0 uses schema 23. Back up the database and exit the older app before upgrading. Use the newer app to open the upgraded database.
- HEIF, RAW, video codecs and manufacturer-specific Live Photo formats depend on the actual files and decoders. LAN access is intended for trusted networks. The optional remote entry has not completed real-world deployment validation or external security review.
- Uninstall normally keeps the user database. External caches remain, while caches inside the installation folder may be deleted with the app. Confirm actual paths in Settings and the [user guide](docs/user-guide.md).

## Build from source

Windows x64, Node.js 22.13+ and pnpm 11.25.0 are required. Some native dependencies may also require Python and Visual Studio C++ Build Tools.

```powershell
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm --filter @lumina/desktop dev
```

`pnpm --filter @lumina/desktop package:zip` and `package:installer` create runtime packages. No project-wide source license has been selected. Public source visibility does not grant permission to use or redistribute it. Third-party licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Real Android/iOS, browser, network and large-upload matrices remain to be completed, along with long runs over 100,000 real media files, cross-machine recovery and external security review. M5 also has remaining public-access security validation, HDR device testing and manufacturer-format compatibility work. A release number does not claim these tests are complete.

[Development status](docs/development-status.md) · [Roadmap](docs/光匣Lumina-版本开发计划与待办清单.md) · [Architecture](docs/architecture.md)

When reporting an issue, include the app version, OS and reproduction steps. Remove private paths, filenames, location data and credentials. Do not upload your real library or database.
