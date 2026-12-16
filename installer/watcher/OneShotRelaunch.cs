using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using JsonObj = System.Collections.Generic.Dictionary<string, object>;

namespace AgyClaudeStyle.Watcher
{
    internal static partial class Program
    {
        private static bool IsAllowedAntigravityExe(string exePath)
        {
            if (string.IsNullOrEmpty(exePath) || !Path.IsPathRooted(exePath)) return false;
            if (!File.Exists(exePath) || CdpHelper.IsUnsafeReparsePoint(exePath)) return false;
            string name = Path.GetFileName(exePath) ?? "";
            return string.Equals(name, "Antigravity.exe", StringComparison.OrdinalIgnoreCase) ||
                   string.Equals(name, "agy.exe", StringComparison.OrdinalIgnoreCase);
        }

        private static List<string> ValidateRelaunchArgs(JsonObj task)
        {
            List<string> outArgs = new List<string>();
            object rawArgs;
            if (task != null && task.TryGetValue("args", out rawArgs) && rawArgs is List<object>)
            {
                List<object> list = (List<object>)rawArgs;
                for (int i = 0; i < list.Count; i++)
                {
                    string s = list[i] as string;
                    if (string.IsNullOrEmpty(s) || !SafeHostArgRe.IsMatch(s)) return null;
                    outArgs.Add(s);
                }
            }
            if (outArgs.Count == 0) outArgs.Add("--remote-debugging-port=0");
            return outArgs;
        }

        private static void WriteFileAtomicNoBom(string filePath, string content)
        {
            string tmp = filePath + ".tmp." + Process.GetCurrentProcess().Id + "." + Guid.NewGuid().ToString("N").Substring(0, 6);
            File.WriteAllText(tmp, content, new UTF8Encoding(false));
            try
            {
                if (File.Exists(filePath)) File.Replace(tmp, filePath, null);
                else File.Move(tmp, filePath);
            }
            catch
            {
                try { if (File.Exists(tmp)) File.Delete(tmp); } catch { }
                throw;
            }
        }

        private static JsonObj LoadStorageObj(string storagePath)
        {
            if (string.IsNullOrEmpty(storagePath) || !File.Exists(storagePath) || CdpHelper.IsUnsafeReparsePoint(storagePath)) return null;
            if (new FileInfo(storagePath).Length > MaxAppStorageBytes) return null;
            return MiniJson.ParseObject(File.ReadAllText(storagePath, Encoding.UTF8).TrimStart('\uFEFF'));
        }

        private static bool SuspendRunInBackground(string storagePath, out object originalValue)
        {
            originalValue = null;
            try
            {
                JsonObj obj = LoadStorageObj(storagePath);
                object cur;
                if (obj == null || !obj.TryGetValue("runInBackground", out cur)) return false;
                bool isTrueBool = (cur is bool) && (bool)cur;
                if (!isTrueBool && !((cur is string) && string.Equals((string)cur, "true", StringComparison.Ordinal))) return false;
                originalValue = cur;
                obj["runInBackground"] = isTrueBool ? (object)false : "false";
                WriteFileAtomicNoBom(storagePath, MiniJson.Stringify(obj, true) + "\n");
                return true;
            }
            catch { originalValue = null; return false; }
        }

        private static void RestoreRunInBackground(string storagePath, object originalValue)
        {
            if (string.IsNullOrEmpty(storagePath) || originalValue == null) return;
            for (int attempt = 0; attempt < 3; attempt++)
            {
                try
                {
                    JsonObj obj = LoadStorageObj(storagePath);
                    if (obj == null) return;
                    obj["runInBackground"] = originalValue;
                    WriteFileAtomicNoBom(storagePath, MiniJson.Stringify(obj, true) + "\n");
                    return;
                }
                catch { if (attempt < 2) Thread.Sleep(50); }
            }
        }

        private static async Task<bool> TryCdpBrowserCloseAsync(int cdpPort)
        {
            if (cdpPort <= 0 || cdpPort > 65535) return false;
            try
            {
                HttpClientHandler handler = new HttpClientHandler { UseProxy = false };
                using (HttpClient client = new HttpClient(handler) { Timeout = TimeSpan.FromMilliseconds(2000) })
                {
                    string verJson = await client.GetStringAsync(string.Format("http://127.0.0.1:{0}/json/version", cdpPort)).ConfigureAwait(false);
                    JsonObj ver = MiniJson.ParseObject(verJson);
                    object wsObj;
                    string wsUrl = (ver != null && ver.TryGetValue("webSocketDebuggerUrl", out wsObj)) ? (wsObj as string) : null;
                    Uri wsUri;
                    if (string.IsNullOrEmpty(wsUrl) || !Uri.TryCreate(wsUrl, UriKind.Absolute, out wsUri)) return false;
                    if (wsUri.Scheme != "ws" || wsUri.Port != cdpPort || (wsUri.Host != "127.0.0.1" && wsUri.Host != "localhost") || !wsUri.AbsolutePath.StartsWith("/devtools/browser/", StringComparison.OrdinalIgnoreCase)) return false;
                    using (CdpSession sess = await CdpSession.ConnectAsync(wsUrl, 2000).ConfigureAwait(false))
                    {
                        await sess.SendAsync("Browser.close", null, 2500).ConfigureAwait(false);
                        return true;
                    }
                }
            }
            catch { return false; }
        }

        private static bool IsTargetHostPidAlive(int pid)
        {
            if (pid <= 0) return false;
            try
            {
                using (Process p = Process.GetProcessById(pid))
                {
                    if (p.HasExited) return false;
                    string n = (p.ProcessName ?? "").ToLowerInvariant();
                    return n == "antigravity" || n == "agy";
                }
            }
            catch { return false; }
        }

        private static async Task<int> RunOnceRelaunchAsync(string taskFileArg, string outFile, bool escaped)
        {
            if (string.IsNullOrEmpty(taskFileArg))
            {
                WriteResult(outFile, false, "missing --task-file", null);
                return 1;
            }
            string taskFile = Path.GetFullPath(taskFileArg);
            string taskDir = Path.GetDirectoryName(taskFile);
            if (!File.Exists(taskFile) || CdpHelper.IsUnsafeReparsePoint(taskFile) || (!string.IsNullOrEmpty(taskDir) && CdpHelper.IsUnsafeReparsePoint(taskDir)))
            {
                WriteResult(outFile, false, "task file missing or unsafe", null);
                return 1;
            }
            if (!escaped && NeedsJobEscape())
            {
                if (TryEscape("--once-relaunch --task-file " + QuoteArgStrict(taskFile), outFile, null)) return 0;
                WriteResult(outFile, false, "failed to escape KILL_ON_JOB_CLOSE Job Object", null);
                return 2;
            }
            if (!EnforceChildEscapedJobGuard(escaped, outFile)) return 2;

            using (ManualResetEventSlim exitEvent = new ManualResetEventSlim(false))
            using (Timer watchdog = StartHardWatchdog(exitEvent, OneShotWatchdogMs))
            {
                try
                {
                    FileInfo fi = new FileInfo(taskFile);
                    if (fi.Length <= 0 || fi.Length > MaxTaskFileBytes) { WriteResult(outFile, false, "invalid task file size", null); return 1; }
                    JsonObj task = MiniJson.ParseObject(File.ReadAllText(taskFile, Encoding.UTF8).TrimStart('\uFEFF'));
                    if (task == null) { WriteResult(outFile, false, "invalid task json", null); return 1; }
                    object exeObj, storageObj;
                    string exePath = task.TryGetValue("exePath", out exeObj) ? (exeObj as string) : null;
                    if (!IsAllowedAntigravityExe(exePath)) { WriteResult(outFile, false, "refused invalid exePath", null); return 1; }
                    List<string> launchArgs = ValidateRelaunchArgs(task);
                    if (launchArgs == null) { WriteResult(outFile, false, "refused unsafe relaunch args", null); return 1; }

                    int hostPid = ReadPositiveIntField(task, "hostPid");
                    int cdpPort = ReadPositiveIntField(task, "cdpPort");
                    string appStoragePath = task.TryGetValue("appStoragePath", out storageObj) ? (storageObj as string) : null;
                    int maxWaitMs = ReadClampedInt(task, "maxWaitMs", 25000, 200, 45000);
                    int pollMs = ReadClampedInt(task, "pollMs", 250, 20, 2000);
                    int settleMs = ReadClampedInt(task, "settleMs", 350, 0, 10000);

                    object origBg;
                    bool suspended = SuspendRunInBackground(appStoragePath, out origBg);
                    bool exited = false;
                    try
                    {
                        if (cdpPort > 0 && cdpPort <= 65535) await TryCdpBrowserCloseAsync(cdpPort).ConfigureAwait(false);
                        DateTime deadline = DateTime.UtcNow.AddMilliseconds(maxWaitMs);
                        while (DateTime.UtcNow <= deadline && !exitEvent.IsSet)
                        {
                            if (!IsTargetHostPidAlive(hostPid)) { exited = true; break; }
                            if (WaitExitSafe(exitEvent, pollMs)) break;
                        }
                    }
                    finally
                    {
                        if (suspended) RestoreRunInBackground(appStoragePath, origBg);
                    }
                    if (!exited) { WriteResult(outFile, false, "host-did-not-exit", null); return 1; }
                    if (settleMs > 0 && WaitExitSafe(exitEvent, settleMs)) return 1;

                    StringBuilder argLine = new StringBuilder();
                    for (int i = 0; i < launchArgs.Count; i++)
                    {
                        if (i > 0) argLine.Append(' ');
                        argLine.Append(launchArgs[i]);
                    }
                    var psi = new ProcessStartInfo { FileName = exePath, Arguments = argLine.ToString(), WorkingDirectory = Path.GetDirectoryName(exePath) ?? "", UseShellExecute = false };
                    psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
                    using (Process started = Process.Start(psi))
                    {
                        bool ok = started != null;
                        WriteResult(outFile, ok, ok ? "relaunched" : "launch-returned-null", null);
                        return ok ? 0 : 1;
                    }
                }
                finally
                {
                    TryDeleteStaleLockFile(taskFile);
                }
            }
        }

        private static Task<int> RunOnceRelaunchPromptAsync(string customDir, string customPluginDir, string outFile, bool escaped)
        {
            string mockDec = Environment.GetEnvironmentVariable("AG_PRISM_MOCK_RELAUNCH_DECISION");
            bool allowPrompt = !_noRelaunchPrompt &&
                               Environment.GetEnvironmentVariable("PRISM_NO_RELAUNCH_PROMPT") != "1" &&
                               Environment.GetEnvironmentVariable("AG_PRISM_NO_RELAUNCH_PROMPT") != "1" &&
                               !string.Equals(Environment.GetEnvironmentVariable("NODE_ENV"), "test", StringComparison.OrdinalIgnoreCase) &&
                               (!CdpHelper.IsTestSandboxEnvironment(_baseDir) || !string.IsNullOrEmpty(mockDec));
            if (allowPrompt)
            {
                PluginManifest manifest = PluginManifest.Load(_baseDir);
                JsonObj curCfg = CdpHelper.ReadConfig(_baseDir, manifest);
                object autoObj;
                if (curCfg != null && curCfg.TryGetValue("autoPromptCdpRelaunch", out autoObj) && autoObj != null)
                {
                    string autoStr = Convert.ToString(autoObj);
                    if ((autoObj is bool && !((bool)autoObj)) || string.Equals(autoStr, "off", StringComparison.OrdinalIgnoreCase) || string.Equals(autoStr, "false", StringComparison.OrdinalIgnoreCase))
                        allowPrompt = false;
                }
            }
            if (!allowPrompt) { WriteResult(outFile, true, "suppressed", null); return Task.FromResult(0); }

            BareHostProcessInfo bare = CdpHelper.FindBareAntigravityMainProcess();
            if (bare == null) { WriteResult(outFile, true, "no bare host", null); return Task.FromResult(0); }
            if (bare.UptimeMs < 8000L || CdpHelper.HasPromptedForHost(bare.Pid, bare.StartTimeMs, _baseDir, _pluginDir, bare.ExePath))
            {
                WriteResult(outFile, true, "bare host ineligible or already prompted", null);
                return Task.FromResult(0);
            }

            if (!escaped && NeedsJobEscape())
            {
                StringBuilder sb = new StringBuilder("--once-relaunch-prompt");
                if (!string.IsNullOrEmpty(customDir)) sb.Append(" --dir ").Append(QuoteArgStrict(Path.GetFullPath(customDir)));
                if (!string.IsNullOrEmpty(customPluginDir)) sb.Append(" --plugin-dir ").Append(QuoteArgStrict(Path.GetFullPath(customPluginDir)));
                if (TryEscape(sb.ToString(), outFile, _baseDir)) return Task.FromResult(0);
                WriteResult(outFile, false, "failed to escape KILL_ON_JOB_CLOSE Job Object", null);
                return Task.FromResult(2);
            }
            if (!EnforceChildEscapedJobGuard(escaped, outFile)) return Task.FromResult(2);

            string defaultWatcherDir = GetDefaultWatcherInstallDir();
            string shortcutStateDir = !string.IsNullOrEmpty(_pluginDir) ? _pluginDir : _baseDir;
            CdpHelper.EnsureAntigravityShortcutsOptIn(_baseDir, defaultWatcherDir, shortcutStateDir, Log);
            CdpHelper.RecordPromptedForHost(bare.Pid, bare.StartTimeMs, "prompted", _baseDir, _pluginDir, bare.ExePath);
            bool confirmed = CdpHelper.PromptUserForCdpRelaunch();
            CdpHelper.RecordPromptedForHost(bare.Pid, bare.StartTimeMs, confirmed ? "yes" : "no", _baseDir, _pluginDir, bare.ExePath);
            if (!confirmed)
            {
                Log("[once-relaunch-prompt] User declined relaunch for bare host PID " + bare.Pid);
                WriteResult(outFile, true, "user declined", null);
                return Task.FromResult(0);
            }
            Log(InstallerI18n.TrFormat("[*] 用户确认带 --remote-debugging-port=0 重新打开 Antigravity (旧 PID {0})", "[*] User confirmed relaunching Antigravity with --remote-debugging-port=0 (old PID {0})", bare.Pid));
            bool ok = CdpHelper.RelaunchAntigravityWithCdp(bare, 15000, Log);
            WriteResult(outFile, ok, ok ? "relaunched" : "relaunch failed", null);
            return Task.FromResult(ok ? 0 : 1);
        }
    }
}
