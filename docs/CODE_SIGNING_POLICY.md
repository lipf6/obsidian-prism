# Code Signing Policy / 代码签名策略

> **Free Code Signing Notice / 免费开源代码签名声明**
>
> Free code signing for official Windows release binaries of **Obsidian Prism** is planned to be provided by [SignPath.io](https://signpath.io/), using a certificate issued by the [SignPath Foundation](https://signpath.org/) (when enabled on official public release tags).
>
> **Obsidian Prism** 官方 Windows 发版产物的免费开源代码签名计划由 [SignPath.io](https://signpath.io/) 提供，签名证书由 [SignPath Foundation](https://signpath.org/) 颁发（在官方公开标签发布流水线启用签名后生效）。

---

## 1. Open Source License & Scope / 开源协议与适用范围

- **Project**: `RMvdesi/obsidian-prism` (**Obsidian Prism / 黑曜棱镜**)
- **License**: **GNU General Public License v3.0 only (`GPL-3.0-only`)** — see [`LICENSE`](../LICENSE).
- **100% Open Source & Zero Runtime npm Dependencies**: All source code (JavaScript/ESM, C# Windows installer/watcher, Swift macOS installer/watcher, and Linux portable scripts) is publicly auditable in this repository with zero closed-source blobs and zero external runtime `node_modules` dependencies.
- **Signed Artifacts Scope**:
  1. `obsidian-prism-watcher.exe` — Background optical bridge watcher (embedded inside the Windows installer payload);
  2. `obsidian-prism-installer.exe` — Standalone Windows installer & uninstaller;
  3. `obsidian-prism-wgc-bridge.exe` & `wallpaper-scene-engine` DLC (`wallpaper-scene-engine-v*.zip`) — Zero-occlusion Windows Graphics Capture scene bridge compiled from [`tools/wgc-scene-bridge/ObsidianPrismWgcBridge.csproj`](../tools/wgc-scene-bridge/ObsidianPrismWgcBridge.csproj), signed first via SignPath Foundation, registered into [`src/config/dlc-trust-roots.cjs`](../src/config/dlc-trust-roots.cjs), and packaged into the official `wallpaper-scene-engine` DLC archive with SHA-256 integrity verification.

---

## 2. Reproducible Public CI & Three-Step Signing Pipeline / 公开 CI 可复现构建与三步签名

All signed release binaries **MUST** be built exclusively on public GitHub-hosted runners via [`.github/workflows/release.yml`](../.github/workflows/release.yml) from signed/protected `v*` Git tags. Developer workstations never submit ad-hoc local builds for signing.

为确保每一份已签名安装包可公开溯源并复现，所有签名请求仅允许由公开仓库的 GitHub Actions CI（[`.github/workflows/release.yml`](../.github/workflows/release.yml)）在 `v*` 发版标签触发时自动提交，严禁个人开发机手工上传本地编译产物进行签名。

### Three-Step Signing Order / 严格三步签名顺序

Because `obsidian-prism-installer.exe` embeds both `src/config/dlc-trust-roots.cjs` (which pins the signed `obsidian-prism-wgc-bridge.exe` SHA-256) and `obsidian-prism-watcher.exe` inside its `AGY_PAYLOAD.zip` resource together with a SHA-256 `install-manifest.json`, Windows signing strictly follows a three-step order (WGC Bridge -> Watcher -> Installer):

1. **Step 1 — Build, Sign, Register & Package WGC Bridge (`obsidian-prism-wgc-bridge.exe`)**:
   `dotnet publish tools/wgc-scene-bridge/ObsidianPrismWgcBridge.csproj -c Release -r win-x64 -o dist/unsigned/wgc-bridge`
   Submit `obsidian-prism-wgc-bridge.exe` to SignPath Foundation, retrieve `dist/signed-wgc-bridge/obsidian-prism-wgc-bridge.exe`, register its signed SHA-256 into [`src/config/dlc-trust-roots.cjs`](../src/config/dlc-trust-roots.cjs) via `node scripts/build-dlc-pack.mjs --register-wgc-exe dist/signed-wgc-bridge/obsidian-prism-wgc-bridge.exe`, and package `wallpaper-scene-engine-v*.zip` via `node scripts/build-dlc-pack.mjs --pack wallpaper-scene-engine`. Both the standalone `.exe` and DLC `.zip` are attached to the official `v*` GitHub Release alongside `SHA256SUMS.txt`.
2. **Step 2 — Build & Sign Watcher**:
   `node scripts/build-installer.mjs --watcher-only --out dist/unsigned/obsidian-prism-watcher.exe`
   Submit `obsidian-prism-watcher.exe` to SignPath Foundation and retrieve `dist/signed-watcher/obsidian-prism-watcher.exe`.
3. **Step 3 — Embed Signed Watcher & Updated Trust Roots, Build & Sign Installer**:
   `node scripts/build-installer.mjs --prebuilt-watcher dist/signed-watcher/obsidian-prism-watcher.exe --out dist/unsigned/obsidian-prism-installer.exe`
   Compute exact SHA-256 digests into `install-manifest.json`, embed the signed `watcher.exe` and updated [`src/config/dlc-trust-roots.cjs`](../src/config/dlc-trust-roots.cjs) into `AGY_PAYLOAD.zip`, compile `installer.exe` with synchronized PE version metadata derived from `package.json#version`, then submit `obsidian-prism-installer.exe` to SignPath Foundation.

When signing is enabled for a stable tag, the Windows job requires a valid Authenticode signature on the WGC bridge before registering its hash, on the watcher before embedding it and on the installer before upload. The explicitly disabled transitional path remains unsigned. A checksum alone does not certify a publisher.

正式标签启用签名后，Windows 构建在登记 WGC 哈希、嵌入 Watcher 和上传安装器前分别验证 Authenticode 签名。明确关闭签名的过渡构建仍为未签名产物，校验和只能用于核对文件完整性。

### Hybrid Same-Repo Dual-Track DLC Hosting / 混合同仓双轨 DLC 托管规则

To keep binary signing traceable while keeping pure web assets fast and decoupled from installer tags:

1. **Pure JS/CSS Lightweight DLCs & Catalog (`manifest.json`)**: Pure front-end DLC packages (e.g., `periodic-keyboard-3d`, visual themes) and the unified catalog `manifest.json` are hosted on a same-repository `--orphan` branch published via **GitHub Pages** (`https://rmvdesi.github.io/obsidian-prism/dlc/`).
2. **Native Binary Engine DLC (`wallpaper-scene-engine`)**: Native `.exe` engine binaries **MUST** remain in the public main repository CI ([`.github/workflows/release.yml`](../.github/workflows/release.yml)), undergo SignPath Foundation code signing on protected `v*` release tags, and be distributed via official GitHub Releases (`https://github.com/RMvdesi/obsidian-prism/releases/download/<tag>/wallpaper-scene-engine-v*.zip`) with hashes anchored in `SHA256SUMS.txt` and [`src/config/dlc-trust-roots.cjs`](../src/config/dlc-trust-roots.cjs) (consumed by [`src/dlc/dlc-paradigm.mjs`](../src/dlc/dlc-paradigm.mjs)).

---

## 3. Team Roles & Governance / 团队角色与审签治理

In accordance with SignPath Foundation requirements, repository access and signing approval responsibilities are explicitly defined:

- **Committers & Maintainers**: Project maintainer [`RMvdesi`](https://github.com/RMvdesi) and authorized collaborators listed in [`docs/CONTRIBUTORS.md`](./CONTRIBUTORS.md).
- **Reviewers & Approvers**: Release commits must pass all automated architectural, bundle-budget, version-SSOT, and security red-team gates (`npm run test:gates`, `npm run version:check`, and full regression suite) before a release tag is created and approved for signing.
- **No Unreviewed Third-Party Code**: Community Pull Requests undergo code review and CI gate verification before merge; external contributors cannot trigger production signing secrets from forks.

---

## 4. Privacy & Host Safety Commitment / 隐私与宿主安全承诺

As documented in [`.github/SECURITY.md`](../.github/SECURITY.md):

- **Zero Telemetry / Zero Data Exfiltration**: Obsidian Prism does not transmit user prompts, file paths, API keys, or analytics to any external server.
- **Zero Host Binary Modification**: The installer and runtime never patch Antigravity's `app.asar`, never modify host executables, and never open host SQLite databases (`state.vscdb` or live `conversations/*.db`).
- **Loopback-Only Local Services**: Local companion services strictly bind to `127.0.0.1` with `Host` and `Origin` / `Sec-Fetch-Site` enforcement.

---

## 5. Verifying Release Integrity (`SHA256SUMS.txt`) / 发版产物验真指南

Every GitHub Release publishes a `SHA256SUMS.txt` file generated directly from the CI build artifacts. Users can verify both the SHA-256 digest and (when SignPath signing is active) the Authenticode digital signature before running any binary.

每次 GitHub Release 均附带由 CI 自动生成的 `SHA256SUMS.txt` 校验清单，用户可在运行前通过以下命令核验文件哈希与数字签名：

### Windows (PowerShell)

```powershell
# 1. Verify SHA-256 against SHA256SUMS.txt from the GitHub Release page
Get-FileHash .\obsidian-prism-installer.exe -Algorithm SHA256

# 2. Verify Authenticode signature (for SignPath-signed releases)
Get-AuthenticodeSignature .\obsidian-prism-installer.exe | Format-List Status, SignerCertificate, TimeStamperCertificate
```

### macOS (Terminal)

```bash
shasum -a 256 Obsidian-Prism-macOS-universal.dmg
# Compare the digest with the corresponding line in SHA256SUMS.txt
```

### Linux (Terminal)

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
```

---

## 6. Vulnerability Disclosure & Revocation / 漏洞披露与证书撤销

If you discover a security vulnerability, compromised artifact, or unexpected signature mismatch, please report it privately via **GitHub Security Advisories** as described in [`.github/SECURITY.md`](../.github/SECURITY.md). Verified security incidents involving signed artifacts will trigger immediate release withdrawal and SignPath certificate/artifact revocation notification.
