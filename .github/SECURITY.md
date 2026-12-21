# Security Policy / 安全策略

## 30-Channel Defense-in-Depth Security Architecture (Ch2–Ch30) / 30 条按需通道纵深安全边界（Ch2–Ch30）

**Obsidian Prism** is engineered with strict local-first, zero-host-tampering, and fail-closed security boundaries across core entry `Ch1`, all 30 on-demand channels (`Ch2`–`Ch30`), and native installers:

1. **Read-Only CDP Domain Permanent Allowlist (只读 CDP 永久白名单)**:
   - All DevTools Protocol traffic is permanently restricted to `Page.*`, `Runtime.*`, `Target.*`, and `Browser.close`.
   - High-risk / invasive CDP domains (`Network.*`, `Fetch.*`, `Debugger.*`, `Input.*`, `Emulation.*`, `DOM.*`, `Storage.*`, etc.) are strictly forbidden and enforced by automated red-team gates (`test/gates/security-redteam.test.mjs`).
2. **Physical Isolation from Host Binaries & Databases (宿主二进制与数据库物理绝缘)**:
   - **Never touches `app.asar` or host executables**: Obsidian Prism operates purely via opt-in local optical bridge (`--remote-debugging-port=0`) without binary patching.
   - **Never opens host SQLite databases**: Strictly prohibited from opening Antigravity's `state.vscdb` or live `conversations/*.db` files via SQLite handles. Optional offline conversation archive/restore moves files strictly under an exclusive `.archive.lock` with per-conversation uncached host-exit liveness checks and atomic per-item rollback if any move fails.
   - **Zero Host Process Tampering**: Never invokes `EmptyWorkingSet`, non-read-only `OpenProcess`, `taskkill`, `Stop-Process`, or `SIGKILL` against `Antigravity` or `language_server`.
3. **Loopback-Only Local HTTP, Theme-Asset CDP RPC, CSRF & DNS Rebinding Defense (本地回环、主题资产 RPC 与 CSRF/DNS 重绑定防护)**:
   - Every local HTTP server (`workbench/server.cjs`, `omni-server.mjs`, `wallpaper-service.mjs`, `wallpaper-studio-server.mjs`, etc.) explicitly binds to `127.0.0.1` (never `0.0.0.0` or `::`).
   - Incoming requests enforce strict `Host` allowlisting, `Origin` / `Sec-Fetch-Site` validation against cross-site request forgery and DNS rebinding, strict `Content-Security-Policy` headers, per-session UI token verification on `wallpaper-studio-server.mjs` API/media routes, and strict request payload size limits.
   - `theme-asset-rpc.mjs` serves verified theme assets over the `__agPrismThemeAssetCall` CDP binding (returning Base64 payloads decoded client-side into `Blob` URLs), enforcing tracked trusted main-frame context checks, an 8 KiB RPC payload cap, strict relative-path/traversal/symlink/hardlink refusal, extension allowlisting (`.webp`, `.png`, `.woff2`, `.glsl`), an 8 MiB file size cap, and SHA-256 integrity checks.
4. **Outbound Network SSRF, Cross-Repo Allowlist & HTTPS Protection (出网 SSRF、跨仓白名单与 HTTPS 保护)**:
   - Optional AI translation and update services validate destination URLs and resolved DNS addresses via `src/security/net-guard.mjs`, blocking private/loopback/link-local/reserved IP ranges against SSRF.
   - Model profiles default to HTTPS outside loopback. By default (`allowInsecureHttp: false`), non-loopback plain `http://` endpoints carrying API keys or credential headers are blocked; explicit `allowInsecureHttp: true` permits custom non-SSRF plain `http://` LAN/relay endpoints, while link-local (`169.254.*`) and cloud-metadata SSRF targets remain strictly blocked. Use HTTPS whenever sending credentials across untrusted networks.
   - DLC and cross-repo downloads are restricted to HTTPS on trusted GitHub/Pages hosts with strict repository path-prefix allowlisting (including `/obsidian-prism/`, `/prism-periodic-console/`, `/RMvdesi/prism-borealis-console/`, and `/RMvdesi/borealis`), rejecting explicit ports and encoded path traversal.
5. **Zero Secret Persistence, `0o600` Minimum Permissions & `<USER_HOME>` Redaction (凭据隔离、最小权限与隐私脱敏)**:
   - Optional OpenAI-compatible Thought Translator API keys and custom prompts are stored exclusively at `~/.gemini/config/obsidian-prism-thought.json` with `0o600` file permissions, masked in UI responses (`sk-••••xxxx`), and never written to project directories or `config.json`.
   - Daemon logs, runtime caches, and state files use `0o600` permissions on POSIX. Error logs redact user home paths (`<USER_HOME>`), tokens, and sensitive query parameters. Prism has no default telemetry upload. When users enable translation or prompt enhancement against a remote provider, the configured endpoint receives the text needed for the operation and that profile's credentials.
6. **Zero Runtime `innerHTML` & Trusted Types Safety (运行期零 `innerHTML` 与 XSS 防御)**:
   - All runtime UI, Markdown rendering, and reasoning blocks are built strictly via DOM `createElement` / `createElementNS` / `textContent` / `replaceChildren`, permanently enforcing 0 runtime `innerHTML` / `outerHTML` / `insertAdjacentHTML` writes.
7. **Atomic Upgrades, Ed25519 DLC Signing, Path-Traversal Defense & User-Data Isolation (原子升级、Ed25519 DLC 签名与用户数据绝对隔离)**:
   - Upgrades are driven by SHA-256-verified `install-manifest.json` (`schemaVersion: 2`) with 4-stage same-volume `.staging` / `.rollback` atomic transactions, strict relative-path and symlink/reparse-point refusal, and absolute protection for user files (`config.json`, `custom.css`, `wallpapers/`, `backups/`, and redline archive directories `conversations_archive`, `prism-knowledge-space`, `Antigravity-Spark`).
   - **Windows NTFS Junction trusted-root validation**: General symlinks and reparse points are refused; only explicitly allowlisted Windows NTFS Junction roots under `~/.gemini/{config,antigravity,antigravity-cli}` pass validation (`src/utils/fs-safe.cjs`), and only after native `realpath` resolution confirms a local non-UNC directory outside Windows system-sensitive directories (`Windows`, `ProgramData`, `System Volume Information`, `$Recycle.Bin`).
   - **DLC integrity**: Official executable themes use pinned Ed25519 keys and per-file SHA-256 digests. New theme signatures also cover manifest metadata. The 3D keyboard and Wallpaper Scene Engine support pinned SHA-256 trust roots. Unsigned external themes remain CSS-only.
8. **Zero AV-Trigger Patterns & Reproducible Supply Chain (零杀软红线与可复现供应链)**:
   - All subprocesses use parameterized `execFile` / native OS APIs with zero hidden PowerShell, zero encoded commands, zero WMI queries, zero `Add-Type`, zero `WScript.Shell`, and zero inline `node -e` self-delete payloads.
   - Official releases publish `SHA256SUMS.txt` and adhere to our transparent code signing policy: see [`docs/CODE_SIGNING_POLICY.md`](../docs/CODE_SIGNING_POLICY.md).

## Reporting a Vulnerability / 漏洞披露渠道

Please report security issues **privately** via **GitHub Security Advisories** (`Security` tab -> `Report a vulnerability`) on the `RMvdesi/obsidian-prism` repository rather than opening a public issue.

请通过仓库的 **GitHub Security Advisories** 私密提交安全漏洞，请勿在公开 Issue 中披露未修复的漏洞细节。提交时请尽可能附上：

- Affected Obsidian Prism version, OS, and Node.js / Antigravity version;
- Minimal reproduction steps or proof-of-concept;
- Potential security impact assessment.

We aim to acknowledge private vulnerability reports within **72 hours** and coordinate remediation and disclosure responsibly.
