#!/usr/bin/env node
// Obsidian Prism 守护进程早期冷启引导入口（先激活 V8 compile-cache，再动态加载 main.mjs，确保完整 ESM 图享受字节码缓存）
import { fileURLToPath } from 'node:url';
import { tryEnableEarlyDaemonCompileCache } from '../../src/daemon/compile-cache-guard.mjs';

tryEnableEarlyDaemonCompileCache();

const mainMod = await import('./main.mjs');
const __filename = fileURLToPath(import.meta.url);

if (mainMod.isMainEntry(process.argv[1], __filename)) {
  mainMod.runDaemonCli(process.argv);
}
