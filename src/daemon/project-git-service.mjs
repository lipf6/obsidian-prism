// Obsidian Prism 项目级 Git 改动汇总服务（侧栏项目行「待提交」角标数据源，只读，复用行内 Diff 的仓库校验与子进程隔离）
import fs from 'node:fs';
import path from 'node:path';
import { canonicalRealpathSync } from './fs-atomic.mjs';
import {
  hasBlockedInlineDiffUnc,
  isSensitiveInlineDiffPath,
  resolveInlineDiffCandidatePath,
} from './inline-diff-filter.mjs';
import {
  execGitInlineDiff,
  findGitRootFast,
  hasUnsafeGitConfig,
  getRepoGitStatusSnapshot,
  readSmallNoFollowFileSync,
  runWithInlineDiffSemaphore,
} from './inline-diff-service.mjs';

/** 单次请求最多汇总的项目数（侧栏项目数量上限的保守估计） */
export const PROJECT_GIT_MAX_PROJECTS = 64;
/** 每个项目最多参与汇总的工作区目录数 */
export const PROJECT_GIT_MAX_FOLDERS = 4;
/** 悬停清单最多回传的文件条数，超出部分只回传数量 */
export const PROJECT_GIT_MAX_LIST = 30;
/** 多仓库父目录向下扫描一级子仓库的数量上限 */
export const PROJECT_GIT_MAX_SUBREPOS = 16;

const PROJECT_GIT_TTL_MS = 2500;
const PROJECT_GIT_SUBREPOS_TTL_MS = 10000;
const PROJECT_GIT_TIMEOUT_MS = 4000;
const PROJECT_GIT_NUMSTAT_MAX_BUFFER = 512 * 1024;
const PROJECT_GIT_MAX_ID_LENGTH = 128;
const IGNORED_CHILD_DIRS = new Set(['node_modules', 'vendor', 'dist', 'build', 'target']);
const numstatTtlCache = new Map();
const subReposTtlCache = new Map();

/**
 * 解析 `git diff --numstat -z --no-renames` 输出。
 *
 * @param {string} stdout 以 NUL 分隔的记录，单条格式为「新增\t删除\t相对路径」，二进制文件的行数为 `-`
 * @returns {Map<string, {a: number, d: number}>} 相对路径到增删行数的映射，二进制文件计为 0
 */
export function parseNumstatZ(stdout) {
  const out = new Map();
  if (!stdout) return out;
  for (const rec of stdout.split('\0')) {
    const m = /^(\d+|-)\t(\d+|-)\t(.+)$/s.exec(rec);
    if (!m) continue;
    out.set(m[3].replace(/\\/g, '/'), { a: m[1] === '-' ? 0 : Number(m[1]), d: m[2] === '-' ? 0 : Number(m[2]) });
  }
  return out;
}

/**
 * 读取当前分支名：`ref: refs/heads/x` 取 x，分离头指针取提交号前 7 位，读不到返回空串。
 *
 * @param {string} gitDir 已校验的真实 Git 目录
 * @returns {string} 分支名或短提交号
 */
function readBranchName(gitDir) {
  const raw = readSmallNoFollowFileSync(path.join(gitDir, 'HEAD'), 512);
  if (typeof raw !== 'string') return '';
  const head = raw.trim();
  const ref = /^ref:\s*refs\/heads\/(.+)$/.exec(head);
  if (ref) return ref[1].slice(0, 120);
  return /^[0-9a-f]{7,64}$/i.test(head) ? head.slice(0, 7) : '';
}

/**
 * 读取工作区相对 HEAD 的增删行数，按仓库根目录与 index 修改时间做短 TTL 缓存。
 * 仓库尚无提交时 `diff HEAD` 会失败，退回统计工作区相对 index 的改动。
 *
 * @param {string} root 已校验的仓库根目录
 * @param {number} indexMtimeMs index 文件修改时间，变化即视为缓存失效
 * @returns {Promise<Map<string, {a: number, d: number}>>} 相对路径到增删行数的映射
 */
async function readNumstat(root, indexMtimeMs) {
  const now = Date.now();
  const hit = numstatTtlCache.get(root);
  if (hit && now - hit.at < PROJECT_GIT_TTL_MS && hit.indexMtimeMs === indexMtimeMs) return hit.map;
  const opts = { timeoutMs: PROJECT_GIT_TIMEOUT_MS, maxBuffer: PROJECT_GIT_NUMSTAT_MAX_BUFFER };
  let res = await execGitInlineDiff(['-C', root, 'diff', 'HEAD', '--numstat', '-z', '--no-renames', '--no-color'], opts);
  if (!res.ok) {
    res = await execGitInlineDiff(['-C', root, 'diff', '--numstat', '-z', '--no-renames', '--no-color'], opts);
  }
  const map = res.ok ? parseNumstatZ(res.stdout) : new Map();
  if (numstatTtlCache.size >= 64) numstatTtlCache.delete(numstatTtlCache.keys().next().value);
  numstatTtlCache.set(root, { at: Date.now(), indexMtimeMs, map });
  return map;
}

/**
 * 把一个工作区目录 URI 解析成已校验的真实本地目录；非法、敏感或符号链接目录返回 null。
 *
 * @param {string} rawUri 宿主项目资源里的 `file:///...` 目录 URI
 * @returns {string | null} 规范化后的真实目录路径
 */
function resolveSafeFolderDir(rawUri) {
  const resolved = resolveInlineDiffCandidatePath(rawUri);
  if (!resolved.ok) return null;
  let realDir;
  try {
    realDir = canonicalRealpathSync(resolved.candidatePath);
    const st = fs.lstatSync(realDir);
    if (!st.isDirectory() || st.isSymbolicLink()) return null;
  } catch {
    return null;
  }
  if (hasBlockedInlineDiffUnc(realDir) || isSensitiveInlineDiffPath(realDir)) return null;
  return realDir;
}

/**
 * 校验一个已规范化的目录是否属于安全的 Git 仓库。
 *
 * @param {string} realDir 规范化后的真实目录路径
 * @returns {{root: string, gitDir: string, commonGitDir: string, indexMtimeMs: number} | null} 仓库信息
 */
function resolveRepoForRealDir(realDir) {
  const git = findGitRootFast(realDir);
  if (git.status !== 'ok' || !git.root || !git.gitDir) return null;
  // 仓库配置含 filter / fsmonitor 时 git status 可能执行外部程序，与行内 Diff 同样拒绝
  if (hasUnsafeGitConfig(git.gitDir, git.commonGitDir)) return null;
  return git;
}

/**
 * 当父目录本身不是 Git 仓库时，向下扫描一级非隐藏子目录，收集最多 `PROJECT_GIT_MAX_SUBREPOS` 个安全 Git 子仓库。
 *
 * @param {string} parentDir 规范化后的真实父目录路径
 * @returns {Array<{root: string, gitDir: string, commonGitDir: string, indexMtimeMs: number}>} 子仓库信息列表
 */
function resolveSubReposForParentDir(parentDir) {
  const now = Date.now();
  const hit = subReposTtlCache.get(parentDir);
  if (hit && now - hit.at < PROJECT_GIT_SUBREPOS_TTL_MS) {
    return hit.dirs.map((d) => resolveRepoForRealDir(d)).filter(Boolean);
  }
  let entries;
  try {
    entries = fs.readdirSync(parentDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const childNames = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !IGNORED_CHILD_DIRS.has(e.name))
    .map((e) => e.name)
    .sort();
  const repos = [];
  const validDirs = [];
  for (const name of childNames) {
    if (repos.length >= PROJECT_GIT_MAX_SUBREPOS) break;
    const childPath = path.join(parentDir, name);
    try {
      // 仅对一级目录自带 .git（普通目录或 worktree/submodule 文件）的子项目做仓库校验
      fs.lstatSync(path.join(childPath, '.git'));
    } catch {
      continue;
    }
    let realChild;
    try {
      realChild = canonicalRealpathSync(childPath);
      const st = fs.lstatSync(realChild);
      if (!st.isDirectory() || st.isSymbolicLink()) continue;
    } catch {
      continue;
    }
    if (hasBlockedInlineDiffUnc(realChild) || isSensitiveInlineDiffPath(realChild)) continue;
    const repo = resolveRepoForRealDir(realChild);
    if (!repo) continue;
    repos.push(repo);
    validDirs.push(realChild);
  }
  if (subReposTtlCache.size >= 64) subReposTtlCache.delete(subReposTtlCache.keys().next().value);
  subReposTtlCache.set(parentDir, { at: now, dirs: validDirs });
  return repos;
}

/**
 * 汇总多仓库父目录下一级子仓库的待提交改动；悬停清单路径带「子仓库名/相对路径」前缀。
 *
 * @param {string} parentDir 父目录路径
 * @param {Array<{root: string, gitDir: string, indexMtimeMs: number}>} repos 子仓库列表
 * @param {Map<string, Promise<object>>} byRoot 同批次按仓库根去重的汇总 Promise 缓存
 * @returns {Promise<object>} 聚合后的项目级汇总
 */
async function summarizeSubRepos(parentDir, repos, byRoot) {
  let okCount = 0;
  let files = 0;
  let untracked = 0;
  let added = 0;
  let deleted = 0;
  const list = [];
  const dirtyRepos = [];
  for (const repo of repos) {
    if (!byRoot.has(repo.root)) byRoot.set(repo.root, summarizeRepo(repo).catch(() => ({ state: 'error', reason: 'git_failed' })));
    const s = await byRoot.get(repo.root);
    if (!s || s.state !== 'ok') continue;
    okCount += 1;
    if (!(s.files > 0)) continue;
    const repoName = s.repo || path.basename(repo.root);
    dirtyRepos.push({ name: repoName, branch: s.branch || '' });
    files += s.files;
    untracked += s.untracked || 0;
    added += s.added || 0;
    deleted += s.deleted || 0;
    if (list.length < PROJECT_GIT_MAX_LIST && Array.isArray(s.list)) {
      for (const item of s.list) {
        if (list.length >= PROJECT_GIT_MAX_LIST) break;
        list.push({ ...item, p: `${repoName}/${item.p}` });
      }
    }
  }
  if (okCount === 0) return { state: 'error', reason: 'git_failed' };
  let branch = '';
  if (dirtyRepos.length === 1) {
    branch = dirtyRepos[0].branch ? `${dirtyRepos[0].name} (${dirtyRepos[0].branch})` : dirtyRepos[0].name;
  } else if (dirtyRepos.length > 1) {
    const names = dirtyRepos.slice(0, 3).map((r) => r.name);
    branch = dirtyRepos.length > 3 ? `${names.join(', ')}...` : names.join(', ');
  }
  return {
    state: 'ok',
    repo: path.basename(parentDir),
    branch,
    files,
    untracked,
    added,
    deleted,
    list,
    more: Math.max(0, files - list.length),
  };
}

/**
 * 汇总单个仓库的待提交改动。
 *
 * @param {{root: string, gitDir: string, indexMtimeMs: number}} repo 已校验的仓库信息
 * @returns {Promise<object>} `state` 为 `ok` 时含分支、文件数、增删行数与截断后的文件清单；`error` 表示 git 执行失败或输出超限
 */
async function summarizeRepo(repo) {
  const snap = await getRepoGitStatusSnapshot(repo.root, repo.indexMtimeMs, { timeoutMs: PROJECT_GIT_TIMEOUT_MS });
  if (!snap.ok) return { state: 'error', reason: snap.truncated ? 'too_many_changes' : 'git_failed' };
  const numstat = snap.changed.size > 0 ? await readNumstat(repo.root, repo.indexMtimeMs) : new Map();
  let added = 0;
  let deleted = 0;
  for (const v of numstat.values()) {
    added += v.a;
    deleted += v.d;
  }
  const list = [];
  for (const rel of snap.changed) {
    if (list.length >= PROJECT_GIT_MAX_LIST) break;
    const ns = numstat.get(rel);
    list.push({ p: rel, s: 'M', a: ns ? ns.a : 0, d: ns ? ns.d : 0 });
  }
  for (const rel of snap.untracked) {
    if (list.length >= PROJECT_GIT_MAX_LIST) break;
    list.push({ p: rel, s: 'U', a: 0, d: 0 });
  }
  const files = snap.changed.size + snap.untracked.size;
  return {
    state: 'ok',
    repo: path.basename(repo.root),
    branch: readBranchName(repo.gitDir),
    files,
    untracked: snap.untracked.size,
    added,
    deleted,
    list,
    more: Math.max(0, files - list.length),
  };
}

/**
 * 批量读取侧栏项目的 Git 改动汇总。每个项目取第一个可识别为 Git 仓库的工作区目录；
 * 多个项目指向同一仓库时只执行一次 git。
 *
 * @param {Array<{id: string, folders: string[]}>} projects 项目 ID 与其工作区目录 URI 列表
 * @returns {Promise<{ok: boolean, projects?: Record<string, object>, error?: string}>} 以项目 ID 为键的汇总，非 Git 项目为 `{state: 'none'}`
 */
export async function readProjectGitStatus(projects) {
  if (!Array.isArray(projects)) return { ok: false, error: 'invalid_request' };
  return runWithInlineDiffSemaphore(async () => {
    const result = Object.create(null);
    const byRoot = new Map();
    for (const item of projects.slice(0, PROJECT_GIT_MAX_PROJECTS)) {
      const id = typeof item?.id === 'string' ? item.id.trim() : '';
      if (!id || id.length > PROJECT_GIT_MAX_ID_LENGTH || id === '__proto__') continue;
      const folders = Array.isArray(item.folders) ? item.folders.slice(0, PROJECT_GIT_MAX_FOLDERS) : [];
      let repo = null;
      let parentTarget = null;
      for (const uri of folders) {
        const realDir = resolveSafeFolderDir(uri);
        if (!realDir) continue;
        repo = resolveRepoForRealDir(realDir);
        if (repo) break;
        if (!parentTarget) {
          const subRepos = resolveSubReposForParentDir(realDir);
          if (subRepos.length > 0) parentTarget = { dir: realDir, repos: subRepos };
        }
      }
      if (repo) {
        if (!byRoot.has(repo.root)) byRoot.set(repo.root, summarizeRepo(repo).catch(() => ({ state: 'error', reason: 'git_failed' })));
        result[id] = await byRoot.get(repo.root);
        continue;
      }
      if (parentTarget) {
        result[id] = await summarizeSubRepos(parentTarget.dir, parentTarget.repos, byRoot);
        continue;
      }
      result[id] = { state: 'none' };
    }
    return { ok: true, projects: result };
  });
}

/** 测试用：清空增删行数与子仓库列表缓存 */
export function clearProjectGitCaches() {
  numstatTtlCache.clear();
  subReposTtlCache.clear();
}
