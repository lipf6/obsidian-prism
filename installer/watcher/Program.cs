using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using JsonObj = System.Collections.Generic.Dictionary<string, object>;

namespace AgyClaudeStyle.Watcher
{
    internal class FrameContextMeta
    {
        public string FrameId;
        public bool IsDefault;
        public string ContextType;
    }

    internal class AttachedEntry
    {
        public CdpSession Session;
        public string ScriptId;
        public string OmniScriptId;
        public string ThoughtScriptId;
        public string InlineDiffScriptId;
        public readonly Dictionary<string, string> RuntimeChannelScriptIds = new Dictionary<string, string>(StringComparer.Ordinal);
        public string Title;
        public string MainFrameId;
        public bool HasFrameTree;
        public readonly ConcurrentDictionary<long, FrameContextMeta> ContextFrames = new ConcurrentDictionary<long, FrameContextMeta>();
        private long _pendingAckEpoch;
        public void UpdatePendingAckEpoch(long epoch) { long cur; while (epoch > 0 && epoch > (cur = Interlocked.Read(ref _pendingAckEpoch))) { if (Interlocked.CompareExchange(ref _pendingAckEpoch, epoch, cur) == cur) return; } }
        public long TakePendingAckEpoch() { return Interlocked.Exchange(ref _pendingAckEpoch, 0L); }

        public bool IsTrustedMainFrameBinding(JsonObj p)
        {
            object ctxIdObj = null;
            bool hasCtxId = p != null && p.TryGetValue("executionContextId", out ctxIdObj) && ctxIdObj != null;
            long ctxId = 0;
            if (hasCtxId)
            {
                try { ctxId = Convert.ToInt64(ctxIdObj); }
                catch { hasCtxId = false; }
            }
            FrameContextMeta meta;
            if (hasCtxId && ContextFrames.TryGetValue(ctxId, out meta) && meta != null)
            {
                if (!meta.IsDefault) return false;
                if (!string.IsNullOrEmpty(meta.ContextType) && !string.Equals(meta.ContextType, "default", StringComparison.Ordinal)) return false;
                if (!string.IsNullOrEmpty(MainFrameId) && !string.IsNullOrEmpty(meta.FrameId) && !string.Equals(meta.FrameId, MainFrameId, StringComparison.Ordinal)) return false;
                return true;
            }
            if (HasFrameTree)
            {
                if (!hasCtxId) return false;
                if (ContextFrames.Count > 0) return false;
            }
            return true;
        }
    }

    internal sealed class WatchContext
    {
        public PluginManifest Manifest;
        public string CurrentExpr = "";
        public string CurrentOmniExpr = "";
        public string CurrentThoughtExpr = "";
        public string CurrentInlineDiffExpr = "";
        public Dictionary<string, string> CurrentRuntimeChannels = new Dictionary<string, string>(StringComparer.Ordinal);
        public bool FallbackScriptsLoaded;
        public readonly object ExprLock = new object();
        public readonly object TimerLock = new object();
        public readonly ConcurrentDictionary<string, AttachedEntry> Attached = new ConcurrentDictionary<string, AttachedEntry>(StringComparer.Ordinal);
        public Timer ReloadTimer;
        public string PendingFilename;
    }

    internal static partial class Program
    {
        private const string ShellWindowsClsid = "9BA05972-F6A8-11CF-A442-00A0C90A8F39";
        private const int SwcDesktop = 8;
        private const int SwfoNeedDispatch = 1;
        private const int JobObjectExtendedLimitInfo = 9;
        private const uint JobLimitKillOnJobClose = 0x2000u;
        private const uint CreateSuspended = 0x00000004u;
        private const uint CreateBreakawayFromJob = 0x01000000u;
        private const uint CreateNewProcessGroup = 0x00000200u;
        private const uint CreateNoWindow = 0x08000000u;
        private const uint WaitTimeout = 0x00000102u;
        private const int ErrorAccessDenied = 5;
        private const int OneShotWatchdogMs = 210000;
        private const int MaxTaskFileBytes = 1024 * 1024;
        private const int MaxAppStorageBytes = 8 * 1024 * 1024;
        private static readonly Regex SafeHostArgRe = new Regex("^--[a-zA-Z0-9-]+(?:=[a-zA-Z0-9._-]+)?$", RegexOptions.CultureInvariant);

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct StartupInfo
        {
            public int cb;
            public string lpReserved, lpDesktop, lpTitle;
            public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public short wShowWindow, cbReserved2;
            public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct ProcessInformation
        {
            public IntPtr hProcess, hThread;
            public int dwProcessId, dwThreadId;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JobBasicLimitInfo
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct IoCounters
        {
            public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount;
            public ulong ReadTransferCount, WriteTransferCount, OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JobExtendedLimitInfo
        {
            public JobBasicLimitInfo BasicLimitInformation;
            public IoCounters IoInfo;
            public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct ProcessBasicInfo
        {
            public IntPtr Reserved1, PebBaseAddress, Reserved2_0, Reserved2_1, UniqueProcessId, InheritedFromUniqueProcessId;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct NtUStr
        {
            public ushort Length, MaximumLength;
            public IntPtr Buffer;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct SysPidInfo
        {
            public IntPtr ProcessId;
            public NtUStr ImageName;
        }

        [DllImport("kernel32.dll")]
        private static extern IntPtr GetCurrentProcess();
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool IsProcessInJob(IntPtr processHandle, IntPtr jobHandle, out bool result);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool QueryInformationJobObject(IntPtr hJob, int infoClass, out JobExtendedLimitInfo info, int infoLength, out int returnLength);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool CreateProcessW(string lpApplicationName, string lpCommandLine, IntPtr lpProcessAttributes, IntPtr lpThreadAttributes, bool bInheritHandles, uint dwCreationFlags, IntPtr lpEnvironment, string lpCurrentDirectory, ref StartupInfo lpStartupInfo, out ProcessInformation lpProcessInformation);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern uint ResumeThread(IntPtr hThread);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool TerminateProcess(IntPtr hProcess, uint uExitCode);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern uint QueryDosDeviceW(string lpDeviceName, StringBuilder lpTargetPath, int ucchMax);
        [DllImport("ntdll.dll")]
        private static extern int NtQueryInformationProcess(IntPtr processHandle, int processInformationClass, out ProcessBasicInfo processInformation, int processInformationLength, out int returnLength);
        [DllImport("ntdll.dll")]
        private static extern int NtQuerySystemInformation(int systemInformationClass, ref SysPidInfo systemInformation, int systemInformationLength, out int returnLength);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern uint WaitForSingleObject(IntPtr hHandle, uint dwMilliseconds);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetExitCodeProcess(IntPtr hProcess, out uint lpExitCode);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);

        private static readonly object LogLock = new object();
        private static string _baseDir;
        private static string _pluginDir;
        private static string _archiveDirOverride;
        private static string _logFile;
        private static string _pidFile;
        private static bool _isWatch;
        private static bool _noNativeDaemon;
        private static bool _noRelaunchPrompt;
        private static int _manualArchiveInFlight;

        private static string GetDefaultWatcherInstallDir()
        {
            string localAppData = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (string.IsNullOrEmpty(localAppData)) localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.GetFullPath(Path.Combine(localAppData, "obsidian-prism")).TrimEnd('\\', '/');
        }

        private static bool NeedsJobEscape()
        {
            try
            {
                // The immediate job's flags cannot rule out an enclosing lifetime limit.
                bool inJob;
                return !IsProcessInJob(GetCurrentProcess(), IntPtr.Zero, out inJob) || inJob;
            }
            catch { return true; }
        }

        private static bool TryRelaunchViaBreakawayCreateProcess(string selfExe, string arguments, string workDir, out int lastErr, out bool childStillInJob)
        {
            lastErr = 0;
            childStillInJob = false;
            if (string.IsNullOrEmpty(selfExe) || !File.Exists(selfExe) || CdpHelper.IsUnsafeReparsePoint(selfExe)) return false;
            StartupInfo si = new StartupInfo();
            si.cb = Marshal.SizeOf(typeof(StartupInfo));
            ProcessInformation pi;
            string cmdLine = QuoteArgStrict(selfExe) + (string.IsNullOrEmpty(arguments) ? "" : " " + arguments);
            string safeWork = !string.IsNullOrEmpty(workDir) ? workDir : (Path.GetDirectoryName(selfExe) ?? "");
            bool ok = CreateProcessW(selfExe, cmdLine, IntPtr.Zero, IntPtr.Zero, false, CreateBreakawayFromJob | CreateNewProcessGroup | CreateNoWindow | CreateSuspended, IntPtr.Zero, safeWork, ref si, out pi);
            if (!ok) { lastErr = Marshal.GetLastWin32Error(); return false; }
            try
            {
                // Inspect the suspended child so any OS-retained outer job is caught before a single instruction runs.
                bool confined;
                if (!IsProcessInJob(pi.hProcess, IntPtr.Zero, out confined) || confined)
                {
                    childStillInJob = true;
                    TerminateProcess(pi.hProcess, 2);
                    return false;
                }
                if (ResumeThread(pi.hThread) == unchecked((uint)-1))
                {
                    lastErr = Marshal.GetLastWin32Error();
                    TerminateProcess(pi.hProcess, 2);
                    return false;
                }
                uint wait = WaitForSingleObject(pi.hProcess, 1500);
                if (wait != WaitTimeout)
                {
                    uint exitCode;
                    return wait == 0 && GetExitCodeProcess(pi.hProcess, out exitCode) && exitCode == 0;
                }
                return true;
            }
            finally
            {
                if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);
                if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);
            }
        }

        private static void SafeReleaseCom(object obj)
        {
            try { if (obj != null && Marshal.IsComObject(obj)) Marshal.FinalReleaseComObject(obj); } catch { }
        }

        private static bool TryRelaunchViaExplorerDesktopShell(string selfExe, string arguments, string workDir)
        {
            if (string.IsNullOrEmpty(selfExe) || !File.Exists(selfExe) || CdpHelper.IsUnsafeReparsePoint(selfExe)) return false;
            object shellWindows = null, desktop = null, doc = null, app = null;
            try
            {
                Type swType = Type.GetTypeFromCLSID(new Guid(ShellWindowsClsid));
                if (swType == null) return false;
                shellWindows = Activator.CreateInstance(swType);
                if (shellWindows == null) return false;
                object[] findArgs = new object[] { 0, Type.Missing, SwcDesktop, 0, SwfoNeedDispatch };
                ParameterModifier pm = new ParameterModifier(5);
                pm[3] = true;
                desktop = swType.InvokeMember("FindWindowSW", BindingFlags.InvokeMethod, null, shellWindows, findArgs, new ParameterModifier[] { pm }, null, null);
                if (desktop == null) return false;
                doc = desktop.GetType().InvokeMember("Document", BindingFlags.GetProperty, null, desktop, null);
                if (doc == null) return false;
                app = doc.GetType().InvokeMember("Application", BindingFlags.GetProperty, null, doc, null);
                if (app == null) return false;
                string safeWork = !string.IsNullOrEmpty(workDir) ? workDir : (Path.GetDirectoryName(selfExe) ?? "");
                app.GetType().InvokeMember("ShellExecute", BindingFlags.InvokeMethod, null, app, new object[] { selfExe, arguments ?? "", safeWork, "open", 0 });
                return true;
            }
            catch { return false; }
            finally
            {
                SafeReleaseCom(app);
                SafeReleaseCom(doc);
                SafeReleaseCom(desktop);
                SafeReleaseCom(shellWindows);
            }
        }

        private static string QuoteArgStrict(string value)
        {
            if (string.IsNullOrEmpty(value)) return "\"\"";
            if (value.IndexOf('"') >= 0 || value.IndexOf('\r') >= 0 || value.IndexOf('\n') >= 0 || value.IndexOf('\0') >= 0)
                throw new InvalidOperationException("Argument contains illegal quotes or control characters");
            int trailing = 0;
            for (int i = value.Length - 1; i >= 0 && value[i] == '\\'; i--) trailing++;
            return trailing > 0 ? "\"" + value + new string('\\', trailing) + "\"" : "\"" + value + "\"";
        }

        private static string GetSelfExecutablePath()
        {
            try
            {
                string loc = Assembly.GetExecutingAssembly().Location;
                if (!string.IsNullOrEmpty(loc) && File.Exists(loc)) return Path.GetFullPath(loc);
            }
            catch { }
            try
            {
                using (Process self = Process.GetCurrentProcess()) return Path.GetFullPath(self.MainModule.FileName);
            }
            catch { return null; }
        }

        private static Timer StartHardWatchdog(ManualResetEventSlim exitEvent, int timeoutMs)
        {
            return new Timer(_ =>
            {
                try { if (exitEvent != null) exitEvent.Set(); } catch { }
                try { Thread.Sleep(1500); } catch { }
                Environment.Exit(2);
            }, null, timeoutMs, Timeout.Infinite);
        }

        [STAThread]
        private static int Main(string[] args)
        {
            int pickExit;
            if (FilePicker.TryHandleCli(args, out pickExit)) return pickExit;
            string mode = "watch", customDir = null, customPluginDir = null, archiveDirArg = null, taskFileArg = null, outFile = null, langArg = null;
            int? overridePort = null;
            bool showHelp = false, escaped = false;

            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i], parsedLang;
                if (a == "--watch") mode = "watch";
                else if (a == "--once") mode = "once";
                else if (a == "--once-archive") mode = "once-archive";
                else if (a == "--once-relaunch") mode = "once-relaunch";
                else if (a == "--once-relaunch-prompt") mode = "once-relaunch-prompt";
                else if (a == "--remove") mode = "remove";
                else if (a == "--escaped") escaped = true;
                else if (a == "--help" || a == "-h" || a == "/?") showHelp = true;
                else if (InstallerI18n.TryParseLangArg(args, ref i, out parsedLang)) langArg = parsedLang;
                else if (a == "--no-native-daemon") _noNativeDaemon = true;
                else if (a == "--no-relaunch-prompt") _noRelaunchPrompt = true;
                else if (a == "--dir" && i + 1 < args.Length) customDir = args[++i];
                else if (a == "--plugin-dir" && i + 1 < args.Length) customPluginDir = args[++i];
                else if (a == "--archive-dir" && i + 1 < args.Length) archiveDirArg = args[++i];
                else if (a == "--task-file" && i + 1 < args.Length) taskFileArg = args[++i];
                else if (a == "--cdp-port" && i + 1 < args.Length) { int p; if (int.TryParse(args[++i], out p) && p > 0) overridePort = p; }
                else if (a == "--out" && i + 1 < args.Length) outFile = args[++i];
            }

            if (!string.IsNullOrEmpty(langArg)) InstallerI18n.SetPreferredLang(langArg);

            if (showHelp)
            {
                string helpText = BuildHelpText();
                if (!string.IsNullOrEmpty(outFile)) { try { File.WriteAllText(outFile, helpText, new UTF8Encoding(false)); } catch { } }
                else { try { Console.WriteLine(helpText); } catch { } }
                return 0;
            }

            _baseDir = Path.GetFullPath(string.IsNullOrEmpty(customDir) ? AppDomain.CurrentDomain.BaseDirectory : customDir).TrimEnd('\\', '/');
            if (!string.IsNullOrEmpty(customPluginDir)) _pluginDir = Path.GetFullPath(customPluginDir).TrimEnd('\\', '/');
            else if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("AG_PRISM_PLUGIN_DIR"))) _pluginDir = CdpHelper.GetDefaultNativePluginDir();
            else if (string.IsNullOrEmpty(customDir) || string.Equals(_baseDir, GetDefaultWatcherInstallDir(), StringComparison.OrdinalIgnoreCase)) _pluginDir = CdpHelper.GetDefaultNativePluginDir();
            else _pluginDir = Path.Combine(_baseDir, "obsidian-prism-plugin");
            _logFile = Path.Combine(_baseDir, "watch.log");
            _pidFile = Path.Combine(_baseDir, ".watch.pid");
            _isWatch = (mode == "watch");

            try
            {
                if (mode == "once") return RunOnceAsync(overridePort, outFile).GetAwaiter().GetResult();
                if (mode == "once-archive") return RunOnceArchiveAsync(archiveDirArg, customDir, customPluginDir, outFile, escaped).GetAwaiter().GetResult();
                if (mode == "once-relaunch") return RunOnceRelaunchAsync(taskFileArg, outFile, escaped).GetAwaiter().GetResult();
                if (mode == "once-relaunch-prompt") return RunOnceRelaunchPromptAsync(customDir, customPluginDir, outFile, escaped).GetAwaiter().GetResult();
                if (mode == "remove") return RunRemoveAsync(overridePort, outFile).GetAwaiter().GetResult();
                return RunWatchAsync(overridePort).GetAwaiter().GetResult();
            }
            catch (Exception ex)
            {
                Log("[!] Fatal error: " + ex.Message);
                WriteResult(outFile, false, ex.Message, null);
                return 1;
            }
        }

        private static bool TryEscape(string subArgs, string outFile, string workDir)
        {
            string selfExe = GetSelfExecutablePath();
            if (string.IsNullOrEmpty(selfExe)) return false;
            StringBuilder sb = new StringBuilder(subArgs);
            if (!string.IsNullOrEmpty(outFile)) sb.Append(" --out ").Append(QuoteArgStrict(Path.GetFullPath(outFile)));
            if (!string.IsNullOrEmpty(InstallerI18n.ExplicitLang)) sb.Append(" --lang ").Append(QuoteArgStrict(InstallerI18n.ExplicitLang));
            sb.Append(" --escaped");
            string childArgs = sb.ToString();
            string safeWork = !string.IsNullOrEmpty(workDir) ? workDir : Path.GetDirectoryName(selfExe);
            int winErr;
            bool childStillInJob;
            if (TryRelaunchViaBreakawayCreateProcess(selfExe, childArgs, safeWork, out winErr, out childStillInJob))
            {
                Log("[escape] Level 1 CreateProcessW(CREATE_BREAKAWAY_FROM_JOB) succeeded; delegating to --escaped child");
                return true;
            }
            if (winErr == ErrorAccessDenied || childStillInJob)
            {
                if (TryRelaunchViaExplorerDesktopShell(selfExe, childArgs, safeWork))
                {
                    Log("[escape] Level 2 desktop shell delegation succeeded (" + (childStillInJob ? "nested-job" : "err=5") + " fallback); delegating to --escaped child");
                    return true;
                }
            }
            Log("[escape] Refusing one-shot execution: independent one-shot process unavailable (CreateProcessW err=" + winErr + ", childStillInJob=" + childStillInJob + ")");
            return false;
        }

        private static bool IsImmediateJobFreeOfKillOnClose()
        {
            try
            {
                JobExtendedLimitInfo info;
                int retLen;
                int size = Marshal.SizeOf(typeof(JobExtendedLimitInfo));
                if (!QueryInformationJobObject(IntPtr.Zero, JobObjectExtendedLimitInfo, out info, size, out retLen)) return false;
                return (info.BasicLimitInformation.LimitFlags & JobLimitKillOnJobClose) == 0;
            }
            catch { return false; }
        }

        private static bool IsParentTrustedWindowsExplorer()
        {
            try
            {
                ProcessBasicInfo pbi;
                int retLen;
                if (NtQueryInformationProcess(GetCurrentProcess(), 0, out pbi, Marshal.SizeOf(typeof(ProcessBasicInfo)), out retLen) != 0) return false;
                long rawPpid = pbi.InheritedFromUniqueProcessId.ToInt64();
                if (rawPpid <= 0 || rawPpid > int.MaxValue) return false;
                int ppid = (int)rawPpid;
                string wd = Environment.GetEnvironmentVariable("SystemRoot");
                if (string.IsNullOrEmpty(wd)) wd = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
                string expExe = Path.GetFullPath(Path.Combine(wd, "explorer.exe"));
                string root = Path.GetPathRoot(expExe);
                string drv = string.IsNullOrEmpty(root) ? "" : root.TrimEnd('\\');
                if (drv.Length == 0) return false;
                StringBuilder dosSb = new StringBuilder(512);
                if (QueryDosDeviceW(drv, dosSb, dosSb.Capacity) == 0) return false;
                string dos = dosSb.ToString().Split('\0')[0];
                if (string.IsNullOrEmpty(dos)) return false;
                string expNt = dos + "\\" + expExe.Substring(root.Length);
                const int cap = 2048;
                IntPtr buf = Marshal.AllocHGlobal(cap);
                string pNt;
                try
                {
                    SysPidInfo spii = new SysPidInfo { ProcessId = new IntPtr(ppid), ImageName = new NtUStr { Length = 0, MaximumLength = (ushort)cap, Buffer = buf } };
                    int sysRet;
                    if (NtQuerySystemInformation(88, ref spii, Marshal.SizeOf(typeof(SysPidInfo)), out sysRet) != 0) return false;
                    long b0 = buf.ToInt64(), s0 = spii.ImageName.Buffer.ToInt64();
                    if (spii.ImageName.Buffer == IntPtr.Zero || spii.ImageName.Length == 0 || (spii.ImageName.Length % 2) != 0 || s0 < b0 || s0 + spii.ImageName.Length > b0 + cap) return false;
                    pNt = Marshal.PtrToStringUni(spii.ImageName.Buffer, spii.ImageName.Length / 2);
                }
                finally { Marshal.FreeHGlobal(buf); }
                if (!string.Equals(pNt, expNt, StringComparison.OrdinalIgnoreCase)) return false;
                using (Process self = Process.GetCurrentProcess())
                using (Process parent = Process.GetProcessById(ppid))
                    return parent.StartTime <= self.StartTime;
            }
            catch { return false; }
        }

        private static bool EnforceChildEscapedJobGuard(bool escaped, string outFile)
        {
            if (!escaped) return true;
            bool inJob;
            bool ok;
            try { ok = IsProcessInJob(GetCurrentProcess(), IntPtr.Zero, out inJob); }
            catch { ok = false; inJob = true; }
            if (ok && !inJob) return true;
            // Level 2 desktop delegation runs under Explorer's non-KILL_ON_JOB_CLOSE shell job on Windows 11.
            if (ok && inJob && IsImmediateJobFreeOfKillOnClose() && IsParentTrustedWindowsExplorer())
            {
                return true;
            }
            Log("[escape] Fail-Closed: --escaped child is still in a job or membership unknown");
            WriteResult(outFile, false, "one-shot job membership not cleared", null);
            return false;
        }

        private static string BuildHelpText()
        {
            return InstallerI18n.Tr(
                "Obsidian Prism 辅助工具 (obsidian-prism-watcher)\r\n用法: obsidian-prism-watcher.exe [选项]\r\n" +
                "--watch 持续监听注入（兼容模式）\r\n--once 立即注入一次并退出\r\n" +
                "--once-archive 执行一次离线归档/还原并退出\r\n--once-relaunch 执行一次宿主重启并退出\r\n" +
                "--once-relaunch-prompt 仅当检测到裸启宿主时弹窗提示重启\r\n" +
                "--remove 移除注入并停止 Watcher\r\n--archive-dir <目录> / --task-file <文件>\r\n" +
                "--dir <目录> / --plugin-dir <目录> / --cdp-port <端口>\r\n--lang <zh|en> / --out <文件> / --help",
                "Obsidian Prism Background Watcher (obsidian-prism-watcher)\r\nUsage: obsidian-prism-watcher.exe [options]\r\n" +
                "--watch Continuously inject (legacy)\r\n--once Inject once and exit\r\n" +
                "--once-archive Run one offline archive/restore task and exit\r\n--once-relaunch Run one host relaunch task and exit\r\n" +
                "--once-relaunch-prompt Prompt once if a bare host launch is detected\r\n" +
                "--remove Remove injected UI and stop watcher\r\n--archive-dir <dir> / --task-file <file>\r\n" +
                "--dir <dir> / --plugin-dir <dir> / --cdp-port <port>\r\n--lang <zh|en> / --out <file> / --help"
            );
        }

        private static void Log(string line)
        {
            if (string.IsNullOrEmpty(_logFile)) return;
            lock (LogLock)
            {
                try
                {
                    string dir = Path.GetDirectoryName(_logFile);
                    if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir)) Directory.CreateDirectory(dir);
                    if (CdpHelper.IsUnsafeReparsePoint(_logFile)) return;
                    FileInfo fi = new FileInfo(_logFile);
                    if (fi.Exists && fi.Length > 1024 * 1024) File.WriteAllText(_logFile, "", new UTF8Encoding(false));
                    string entry = string.Format("[{0}] {1}\n", DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ"), line);
                    byte[] bytes = new UTF8Encoding(false).GetBytes(entry);
                    using (FileStream fs = new FileStream(_logFile, FileMode.Append, FileAccess.Write, FileShare.ReadWrite)) fs.Write(bytes, 0, bytes.Length);
                }
                catch { }
            }
        }

        private static void WriteResult(string outFile, bool ok, string message, List<string> pages)
        {
            if (string.IsNullOrEmpty(outFile)) return;
            try
            {
                var res = new JsonObj(StringComparer.Ordinal) { { "ok", ok }, { "message", message ?? "" } };
                if (pages != null) res["pages"] = pages;
                File.WriteAllText(outFile, MiniJson.Stringify(res, true), new UTF8Encoding(false));
            }
            catch { }
        }

        public static string GetDirHash(string dir)
        {
            return CdpHelper.ComputeHash(Path.GetFullPath(dir).TrimEnd('\\', '/').ToLowerInvariant());
        }

        private static int? ReadPidFile()
        {
            try
            {
                if (!File.Exists(_pidFile)) return null;
                int pid;
                if (int.TryParse(File.ReadAllText(_pidFile, Encoding.UTF8).Trim(), out pid) && pid > 0) return pid;
            }
            catch { }
            return null;
        }

        private static void ReleasePidFile(int selfPid)
        {
            try
            {
                if (CdpHelper.IsUnsafeReparsePoint(_pidFile)) return;
                int? current = ReadPidFile();
                if (current.HasValue && current.Value == selfPid) File.Delete(_pidFile);
            }
            catch { }
        }

        private static async Task TryEvalOptionalAsync(CdpSession session, string expr)
        {
            if (!string.IsNullOrEmpty(expr)) { try { await session.EvaluateAsync(expr, false).ConfigureAwait(false); } catch { } }
        }

        private static async Task<string> ReplaceNewDocAsync(CdpSession session, string oldId, string newExpr)
        {
            await RuntimeChannelFallback.RemoveNewDocScriptAsync(session, oldId).ConfigureAwait(false);
            if (string.IsNullOrEmpty(newExpr)) return null;
            try { return await RuntimeChannelFallback.AddNewDocScriptAsync(session, newExpr).ConfigureAwait(false); }
            catch { return null; }
        }

        private static async Task SyncChannelAsync(CdpSession session, string expr, bool hadPrev, string removeExpr)
        {
            if (!string.IsNullOrEmpty(expr)) await TryEvalOptionalAsync(session, expr).ConfigureAwait(false);
            else if (hadPrev) await TryEvalOptionalAsync(session, removeExpr).ConfigureAwait(false);
        }

        private static async Task<int> RunOnceAsync(int? overridePort, string outFile)
        {
            PluginManifest manifest = PluginManifest.Load(_baseDir);
            int? port = CdpHelper.ReadPort(overridePort);
            if (!port.HasValue)
            {
                WriteResult(outFile, false, InstallerI18n.Tr("未找到调试端口文件，Antigravity 可能未运行", "Debug port file not found; Antigravity may not be running"), null);
                return 1;
            }
            List<CdpPageInfo> pages = await CdpHelper.ListPagesAsync(port.Value).ConfigureAwait(false);
            if (pages.Count == 0)
            {
                WriteResult(outFile, false, InstallerI18n.Tr("未找到 Antigravity 窗口页面", "No Antigravity window pages found"), null);
                return 1;
            }
            JsonObj onceCfg = CdpHelper.ReadConfig(_baseDir, manifest);
            string expr = CdpHelper.BuildInjectExpression(_baseDir, manifest);
            string omniExpr = CdpHelper.BuildOmniClientExpression(_baseDir, manifest);
            string thoughtExpr = CdpHelper.ShouldEnableThought(onceCfg) ? CdpHelper.BuildThoughtExpression(_baseDir, onceCfg) : "";
            string inlineDiffExpr = CdpHelper.BuildInlineDiffExpression(_baseDir, onceCfg);
            Dictionary<string, string> runtimeChannelExprs = RuntimeChannelFallback.LoadEnabledExpressions(_baseDir, onceCfg);
            List<string> injectedTitles = new List<string>();
            for (int i = 0; i < pages.Count; i++)
            {
                using (CdpSession session = await CdpSession.ConnectAsync(pages[i].WebSocketDebuggerUrl, 4000).ConfigureAwait(false))
                {
                    await session.EvaluateAsync(expr, false).ConfigureAwait(false);
                    await TryEvalOptionalAsync(session, omniExpr).ConfigureAwait(false);
                    await TryEvalOptionalAsync(session, thoughtExpr).ConfigureAwait(false);
                    await TryEvalOptionalAsync(session, inlineDiffExpr).ConfigureAwait(false);
                    await RuntimeChannelFallback.EvaluateOnceAsync(session, runtimeChannelExprs).ConfigureAwait(false);
                    injectedTitles.Add(CdpHelper.ShortTitle(pages[i]));
                }
            }
            WriteResult(outFile, true, "injected " + injectedTitles.Count + " page(s)", injectedTitles);
            return 0;
        }

        private static async Task<int> RunOnceArchiveAsync(string archiveDirArg, string customDir, string customPluginDir, string outFile, bool escaped)
        {
            if (!string.IsNullOrEmpty(archiveDirArg))
            {
                string fullArchive = Path.GetFullPath(archiveDirArg).TrimEnd('\\', '/');
                if (CdpHelper.IsUnsafeReparsePoint(fullArchive))
                {
                    WriteResult(outFile, false, "unsafe archive dir (reparse point)", null);
                    return 1;
                }
                _archiveDirOverride = fullArchive;
            }
            if (!escaped && NeedsJobEscape())
            {
                StringBuilder sb = new StringBuilder("--once-archive");
                if (!string.IsNullOrEmpty(_archiveDirOverride)) sb.Append(" --archive-dir ").Append(QuoteArgStrict(_archiveDirOverride));
                if (!string.IsNullOrEmpty(customDir)) sb.Append(" --dir ").Append(QuoteArgStrict(Path.GetFullPath(customDir)));
                if (!string.IsNullOrEmpty(customPluginDir)) sb.Append(" --plugin-dir ").Append(QuoteArgStrict(Path.GetFullPath(customPluginDir)));
                if (TryEscape(sb.ToString(), outFile, _baseDir)) return 0;
                WriteResult(outFile, false, "independent one-shot process unavailable", null);
                return 2;
            }
            if (!EnforceChildEscapedJobGuard(escaped, outFile)) return 2;

            using (ManualResetEventSlim exitEvent = new ManualResetEventSlim(false))
            using (Timer watchdog = StartHardWatchdog(exitEvent, OneShotWatchdogMs))
            {
                string ad = GetConversationsArchiveDir();
                if (string.IsNullOrEmpty(ad) || !Directory.Exists(ad) || CdpHelper.IsUnsafeReparsePoint(ad))
                {
                    WriteResult(outFile, false, "archive dir missing or unsafe", null);
                    return 1;
                }
                string claimedPath = null;
                DateTime claimDeadline = DateTime.UtcNow.AddMilliseconds(5000);
                while (DateTime.UtcNow < claimDeadline && !exitEvent.IsSet)
                {
                    string pp = Path.Combine(ad, ".archive-task-pending.json");
                    if (File.Exists(pp) && CdpHelper.IsUnsafeReparsePoint(pp))
                    {
                        WriteResult(outFile, false, "unsafe pending archive file (reparse point)", null);
                        return 1;
                    }
                    claimedPath = TryClaimPendingArchiveFile();
                    if (!string.IsNullOrEmpty(claimedPath)) break;
                    await Task.Delay(100).ConfigureAwait(false);
                }
                if (string.IsNullOrEmpty(claimedPath))
                {
                    WriteResult(outFile, false, "no pending archive task found", null);
                    return 1;
                }
                int exitCode; bool timedOut; string errMsg;
                bool started = RunClaimedArchiveTaskCore(claimedPath, exitEvent, 180000, out exitCode, out timedOut, out errMsg);
                if (!started) { WriteResult(outFile, false, errMsg ?? "archive launch failed", null); return 1; }
                if (timedOut) { WriteResult(outFile, false, "archive task timed out", null); return 1; }
                WriteResult(outFile, exitCode == 0, "archive exitCode=" + exitCode, null);
                return exitCode == 0 ? 0 : 1;
            }
        }

        private static async Task<int> RunRemoveAsync(int? overridePort, string outFile)
        {
            PluginManifest manifest = PluginManifest.Load(_baseDir);
            StopRunningWatcherInDir(_baseDir);
            int? port = CdpHelper.ReadPort(overridePort);
            List<string> cleaned = new List<string>();
            if (port.HasValue)
            {
                try
                {
                    List<CdpPageInfo> pages = await CdpHelper.ListPagesAsync(port.Value).ConfigureAwait(false);
                    for (int i = 0; i < pages.Count; i++)
                    {
                        try
                        {
                            using (CdpSession session = await CdpSession.ConnectAsync(pages[i].WebSocketDebuggerUrl, 3000).ConfigureAwait(false))
                            {
                                await session.EvaluateAsync(manifest.RemoveExpression, false).ConfigureAwait(false);
                                cleaned.Add(CdpHelper.ShortTitle(pages[i]));
                            }
                        }
                        catch { }
                    }
                }
                catch { }
            }
            WriteResult(outFile, true, "removed from " + cleaned.Count + " page(s)", cleaned);
            return 0;
        }

        private static void StopRunningWatcherInDir(string dir)
        {
            string hash = GetDirHash(dir);
            try { using (EventWaitHandle stopEvt = EventWaitHandle.OpenExisting("Local\\ObsidianPrismStop_" + hash)) stopEvt.Set(); } catch { }
            string pidFile = Path.Combine(dir, ".watch.pid");
            int? pid = null;
            try
            {
                int p;
                if (File.Exists(pidFile) && int.TryParse(File.ReadAllText(pidFile, Encoding.UTF8).Trim(), out p) && p > 0) pid = p;
            }
            catch { }
            if (pid.HasValue && pid.Value != Process.GetCurrentProcess().Id)
            {
                try
                {
                    using (Process proc = Process.GetProcessById(pid.Value))
                    {
                        if (!proc.WaitForExit(1500) && CdpHelper.IsExpectedPrismDaemonProcess(proc)) { proc.Kill(); proc.WaitForExit(1500); }
                    }
                }
                catch { }
            }
            try { if (File.Exists(pidFile)) File.Delete(pidFile); } catch { }
        }

        private static bool IsWatchedHotReloadFile(string relativeName)
        {
            if (string.IsNullOrEmpty(relativeName)) return false;
            string norm = relativeName.Replace('\\', '/');
            if (norm.StartsWith(".", StringComparison.Ordinal) || norm.IndexOf("/.", StringComparison.Ordinal) >= 0) return false;
            if ((norm.StartsWith("vendor/thought-translator/", StringComparison.OrdinalIgnoreCase) ||
                 norm.StartsWith("vendor/inline-diff/", StringComparison.OrdinalIgnoreCase)) &&
                norm.EndsWith(".js", StringComparison.OrdinalIgnoreCase)) return true;
            if (RuntimeChannelFallback.IsRuntimeChannelFile(norm)) return true;
            return norm.EndsWith(".css", StringComparison.OrdinalIgnoreCase) ||
                   norm.EndsWith(".js", StringComparison.OrdinalIgnoreCase) ||
                   norm.EndsWith(".json", StringComparison.OrdinalIgnoreCase);
        }

        private static void EnsureFallbackScriptsLoaded(WatchContext ctx)
        {
            lock (ctx.ExprLock)
            {
                if (ctx.FallbackScriptsLoaded) return;
                ctx.Manifest = PluginManifest.Load(_baseDir);
                JsonObj cfg = CdpHelper.ReadConfig(_baseDir, ctx.Manifest);
                ctx.CurrentExpr = CdpHelper.BuildInjectExpression(_baseDir, ctx.Manifest);
                ctx.CurrentOmniExpr = CdpHelper.BuildOmniClientExpression(_baseDir, ctx.Manifest);
                ctx.CurrentThoughtExpr = CdpHelper.ShouldEnableThought(cfg) ? CdpHelper.BuildThoughtExpression(_baseDir, cfg) : "";
                ctx.CurrentInlineDiffExpr = CdpHelper.BuildInlineDiffExpression(_baseDir, cfg);
                ctx.CurrentRuntimeChannels = RuntimeChannelFallback.LoadEnabledExpressions(_baseDir, cfg);
                ctx.FallbackScriptsLoaded = true;
            }
        }

        private static async Task<JsonObj> ApplyToEntryAsync(AttachedEntry entry, string expr, string omni, string thought, string inlineDiff, Dictionary<string, string> runtimeChannels)
        {
            entry.ScriptId = await ReplaceNewDocAsync(entry.Session, entry.ScriptId, expr).ConfigureAwait(false);
            object evalVal = await entry.Session.EvaluateAsync(expr, false).ConfigureAwait(false);
            JsonObj evalDict = evalVal as JsonObj;
            object statusVal;
            if (evalDict != null && evalDict.TryGetValue("status", out statusVal) && string.Equals(statusVal as string, "skipped-non-host", StringComparison.Ordinal))
            {
                entry.ScriptId = await ReplaceNewDocAsync(entry.Session, entry.ScriptId, null).ConfigureAwait(false);
                entry.OmniScriptId = await ReplaceNewDocAsync(entry.Session, entry.OmniScriptId, null).ConfigureAwait(false);
                entry.ThoughtScriptId = await ReplaceNewDocAsync(entry.Session, entry.ThoughtScriptId, null).ConfigureAwait(false);
                entry.InlineDiffScriptId = await ReplaceNewDocAsync(entry.Session, entry.InlineDiffScriptId, null).ConfigureAwait(false);
                await RuntimeChannelFallback.RemoveAllScriptsAsync(entry.Session, entry.RuntimeChannelScriptIds).ConfigureAwait(false);
                return evalDict;
            }
            entry.OmniScriptId = await ReplaceNewDocAsync(entry.Session, entry.OmniScriptId, omni).ConfigureAwait(false);
            await TryEvalOptionalAsync(entry.Session, omni).ConfigureAwait(false);
            bool hadThought = !string.IsNullOrEmpty(entry.ThoughtScriptId);
            entry.ThoughtScriptId = await ReplaceNewDocAsync(entry.Session, entry.ThoughtScriptId, thought).ConfigureAwait(false);
            await SyncChannelAsync(entry.Session, thought, hadThought, CdpHelper.ThoughtRemoveExpression).ConfigureAwait(false);
            bool hadDiff = !string.IsNullOrEmpty(entry.InlineDiffScriptId);
            entry.InlineDiffScriptId = await ReplaceNewDocAsync(entry.Session, entry.InlineDiffScriptId, inlineDiff).ConfigureAwait(false);
            await SyncChannelAsync(entry.Session, inlineDiff, hadDiff, CdpHelper.InlineDiffRemoveExpression).ConfigureAwait(false);
            HashSet<string> prevIds = new HashSet<string>(StringComparer.Ordinal);
            await RuntimeChannelFallback.SyncNewDocScriptsAsync(entry.Session, entry.RuntimeChannelScriptIds, runtimeChannels, prevIds).ConfigureAwait(false);
            await RuntimeChannelFallback.EvaluateSyncedAsync(entry.Session, _baseDir, runtimeChannels, prevIds).ConfigureAwait(false);
            return evalDict;
        }

        private static void RegisterContextListeners(AttachedEntry entry)
        {
            entry.Session.On("Runtime.executionContextCreated", cp =>
            {
                object ctxObj;
                if (cp == null || !cp.TryGetValue("context", out ctxObj) || !(ctxObj is JsonObj)) return;
                var ctxDict = (JsonObj)ctxObj;
                object idObj;
                if (!ctxDict.TryGetValue("id", out idObj) || idObj == null) return;
                long cid;
                try { cid = Convert.ToInt64(idObj); } catch { return; }
                FrameContextMeta meta = new FrameContextMeta { IsDefault = true, ContextType = "default", FrameId = "" };
                object auxObj;
                if (ctxDict.TryGetValue("auxData", out auxObj) && auxObj is JsonObj)
                {
                    var aux = (JsonObj)auxObj;
                    object fid, defObj, tObj;
                    if (aux.TryGetValue("frameId", out fid) && fid is string) meta.FrameId = (string)fid;
                    if (aux.TryGetValue("isDefault", out defObj) && defObj is bool) meta.IsDefault = (bool)defObj;
                    if (aux.TryGetValue("type", out tObj) && tObj is string) meta.ContextType = (string)tObj;
                }
                entry.ContextFrames[cid] = meta;
            });
            entry.Session.On("Runtime.executionContextDestroyed", dp =>
            {
                object idObj;
                if (dp == null || !dp.TryGetValue("executionContextId", out idObj) || idObj == null) return;
                try { FrameContextMeta ignored; entry.ContextFrames.TryRemove(Convert.ToInt64(idObj), out ignored); } catch { }
            });
            entry.Session.On("Runtime.executionContextsCleared", _ => entry.ContextFrames.Clear());
            entry.Session.On("Page.frameNavigated", fp =>
            {
                object fObj;
                if (fp == null || !fp.TryGetValue("frame", out fObj) || !(fObj is JsonObj)) return;
                var fDict = (JsonObj)fObj;
                object parentObj, fidObj;
                bool hasParent = fDict.TryGetValue("parentId", out parentObj) && parentObj is string && !string.IsNullOrEmpty((string)parentObj);
                if (!hasParent && fDict.TryGetValue("id", out fidObj) && fidObj is string && !string.IsNullOrEmpty((string)fidObj))
                {
                    entry.MainFrameId = (string)fidObj;
                    entry.HasFrameTree = true;
                }
            });
        }

        private static void HandleBindingCalled(WatchContext ctx, AttachedEntry entry, JsonObj p)
        {
            if (!entry.IsTrustedMainFrameBinding(p)) return;
            object bNameObj, payloadObj;
            if (!p.TryGetValue("name", out bNameObj)) return;
            string bName = bNameObj as string;
            if (!string.Equals(bName, ctx.Manifest.SettingBinding, StringComparison.Ordinal) && !string.Equals(bName, "__agClaudeStyleSetting", StringComparison.Ordinal)) return;
            if (!p.TryGetValue("payload", out payloadObj) || !(payloadObj is string)) return;
            string idJson = null;
            long clientEpoch = 0, ctxId = 0;
            Action<bool, string> sendResolve = (ok, errMsg) =>
            {
                if (idJson == null || entry.Session == null) return;
                var resDict = new JsonObj(StringComparer.Ordinal) { { "ok", ok }, { "config", ok ? CdpHelper.ReadConfig(_baseDir, ctx.Manifest) : null } };
                if (clientEpoch > 0) resDict["epoch"] = clientEpoch;
                if (!ok) resDict["error"] = errMsg ?? "config_write_failed";
                string expr = "window.__agPrismSettingResolve?.(" + idJson + "," + MiniJson.Stringify(resDict, false) + ")";
                var evalParams = new JsonObj(StringComparer.Ordinal) { { "expression", expr }, { "returnByValue", true }, { "awaitPromise", false } };
                if (ctxId > 0) evalParams["contextId"] = ctxId;
                CdpSession sess = entry.Session;
                Task.Run(async () => { try { await sess.SendAsync("Runtime.evaluate", evalParams, 5000).ConfigureAwait(false); } catch { } });
            };
            try
            {
                var kv = MiniJson.ParseObject((string)payloadObj);
                object idObj, ctxObj, epObj, actObj, entriesObj, kObj, vObj;
                if (kv.TryGetValue("id", out idObj) && idObj != null)
                {
                    if (idObj is long || idObj is int || idObj is double) idJson = MiniJson.Stringify(idObj, false);
                    else if (idObj is string && ((string)idObj).Length > 0) idJson = MiniJson.StringifyString((string)idObj);
                }
                if (p.TryGetValue("executionContextId", out ctxObj) && ctxObj != null) { try { ctxId = Convert.ToInt64(ctxObj); } catch { ctxId = 0; } }
                if (!(kv.TryGetValue("clientEpoch", out epObj) && CdpHelper.TryGetSchemaInteger(epObj, out clientEpoch) && clientEpoch > 0)) clientEpoch = 0;
                bool syncPlugin = !string.IsNullOrEmpty(_pluginDir) && Directory.Exists(_pluginDir);
                if (kv.TryGetValue("action", out actObj) && string.Equals(actObj as string, "patch-batch", StringComparison.Ordinal) &&
                    kv.TryGetValue("entries", out entriesObj) && entriesObj is JsonObj)
                {
                    var entries = (JsonObj)entriesObj;
                    if (CdpHelper.UpdateConfigBatch(_baseDir, ctx.Manifest, entries))
                    {
                        if (syncPlugin) { try { CdpHelper.UpdateConfigBatch(_pluginDir, ctx.Manifest, entries); } catch { } }
                        if (clientEpoch > 0) entry.UpdatePendingAckEpoch(clientEpoch);
                        Log(InstallerI18n.TrFormat("[⚙] 批量设置已保存 ({0} 项)", "[⚙] Batch settings saved ({0} item(s))", entries.Count));
                        sendResolve(true, null);
                    }
                    else sendResolve(false, "config_write_failed");
                    return;
                }
                if (kv.TryGetValue("key", out kObj) && kObj is string && kv.TryGetValue("value", out vObj))
                {
                    string key = (string)kObj;
                    if (CdpHelper.UpdateConfigSetting(_baseDir, ctx.Manifest, key, vObj))
                    {
                        if (syncPlugin) { try { CdpHelper.UpdateConfigSetting(_pluginDir, ctx.Manifest, key, vObj); } catch { } }
                        if (clientEpoch > 0) entry.UpdatePendingAckEpoch(clientEpoch);
                        Log(InstallerI18n.TrFormat("[⚙] 设置已保存: {0}", "[⚙] Setting saved: {0}", key));
                        sendResolve(true, null);
                    }
                    else sendResolve(false, "config_write_failed");
                    return;
                }
                sendResolve(false, "config_write_failed");
            }
            catch { if (idJson != null) sendResolve(false, "config_write_failed"); }
        }

        private static async Task AttachPageAsync(WatchContext ctx, CdpPageInfo page)
        {
            if (!ctx.Attached.TryAdd(page.Id, null)) return;
            CdpSession session = null;
            try
            {
                session = await CdpSession.ConnectAsync(page.WebSocketDebuggerUrl, 4000).ConfigureAwait(false);
                AttachedEntry entry = new AttachedEntry { Session = session, Title = CdpHelper.ShortTitle(page) };
                ctx.Attached[page.Id] = entry;
                session.OnClose = () =>
                {
                    AttachedEntry ignored;
                    ctx.Attached.TryRemove(page.Id, out ignored);
                    Log(InstallerI18n.TrFormat("[-] 窗口已关闭: {0}", "[-] Window closed: {0}", entry.Title));
                };
                RegisterContextListeners(entry);
                await session.SendAsync("Page.enable", null, 5000).ConfigureAwait(false);
                try
                {
                    var ftRes = await session.SendAsync("Page.getFrameTree", null, 3000).ConfigureAwait(false);
                    object ftObj, topObj, topIdObj;
                    if (ftRes != null && ftRes.TryGetValue("frameTree", out ftObj) && ftObj is JsonObj &&
                        ((JsonObj)ftObj).TryGetValue("frame", out topObj) && topObj is JsonObj &&
                        ((JsonObj)topObj).TryGetValue("id", out topIdObj) && topIdObj is string && !string.IsNullOrEmpty((string)topIdObj))
                    {
                        entry.MainFrameId = (string)topIdObj;
                        entry.HasFrameTree = true;
                    }
                }
                catch { }
                session.On("Runtime.bindingCalled", p => HandleBindingCalled(ctx, entry, p));
                await session.SendAsync("Runtime.enable", null, 5000).ConfigureAwait(false);
                await session.SendAsync("Runtime.addBinding", new JsonObj(StringComparer.Ordinal) { { "name", ctx.Manifest.SettingBinding } }, 5000).ConfigureAwait(false);
                if (!string.Equals(ctx.Manifest.SettingBinding, "__agClaudeStyleSetting", StringComparison.Ordinal))
                {
                    try { await session.SendAsync("Runtime.addBinding", new JsonObj(StringComparer.Ordinal) { { "name", "__agClaudeStyleSetting" } }, 5000).ConfigureAwait(false); } catch { }
                }
                EnsureFallbackScriptsLoaded(ctx);
                string exprSnap, omniSnap, thoughtSnap, diffSnap;
                Dictionary<string, string> rtSnap;
                lock (ctx.ExprLock)
                {
                    exprSnap = ctx.CurrentExpr; omniSnap = ctx.CurrentOmniExpr;
                    thoughtSnap = ctx.CurrentThoughtExpr; diffSnap = ctx.CurrentInlineDiffExpr;
                    rtSnap = ctx.CurrentRuntimeChannels;
                }
                var res = await ApplyToEntryAsync(entry, exprSnap, omniSnap, thoughtSnap, diffSnap, rtSnap).ConfigureAwait(false);
                string status = (res != null && res.ContainsKey("status")) ? Convert.ToString(res["status"]) : "ok";
                Log(InstallerI18n.TrFormat("[✓] 已注入 obsidian-prism: {0} ({1})", "[✓] Injected obsidian-prism: {0} ({1})", entry.Title, status));
            }
            catch (Exception ex)
            {
                AttachedEntry removed;
                if (ctx.Attached.TryRemove(page.Id, out removed) && removed != null && removed.Session != null) { try { removed.Session.Close(); } catch { } }
                if (session != null) { try { session.Close(); } catch { } }
                Log(InstallerI18n.TrFormat("[!] 注入失败，稍后重试: {0} — {1}", "[!] Injection failed, will retry: {0} — {1}", CdpHelper.ShortTitle(page), ex.Message));
            }
        }

        private static async Task HandleHotReloadAsync(WatchContext ctx)
        {
            string changedName;
            lock (ctx.TimerLock) changedName = ctx.PendingFilename;
            try
            {
                ctx.Manifest = PluginManifest.Load(_baseDir);
                JsonObj nextCfg = CdpHelper.ReadConfig(_baseDir, ctx.Manifest);
                string nextExpr = CdpHelper.BuildInjectExpression(_baseDir, ctx.Manifest);
                string nextOmni = CdpHelper.BuildOmniClientExpression(_baseDir, ctx.Manifest);
                string nextThought = CdpHelper.ShouldEnableThought(nextCfg) ? CdpHelper.BuildThoughtExpression(_baseDir, nextCfg) : "";
                string nextDiff = CdpHelper.BuildInlineDiffExpression(_baseDir, nextCfg);
                Dictionary<string, string> nextRt = RuntimeChannelFallback.LoadEnabledExpressions(_baseDir, nextCfg);
                bool isCfgChange = string.Equals(Path.GetFileName(changedName ?? ""), "config.json", StringComparison.OrdinalIgnoreCase);
                string fastCfgExpr = isCfgChange ? CdpHelper.BuildConfigRefreshExpression(_baseDir, ctx.Manifest) : null;
                string prevThought, prevDiff;
                Dictionary<string, string> prevRt;
                lock (ctx.ExprLock)
                {
                    prevThought = ctx.CurrentThoughtExpr; prevDiff = ctx.CurrentInlineDiffExpr; prevRt = ctx.CurrentRuntimeChannels;
                    ctx.CurrentExpr = nextExpr; ctx.CurrentOmniExpr = nextOmni; ctx.CurrentThoughtExpr = nextThought;
                    ctx.CurrentInlineDiffExpr = nextDiff; ctx.CurrentRuntimeChannels = nextRt; ctx.FallbackScriptsLoaded = true;
                }
                int n = 0;
                foreach (KeyValuePair<string, AttachedEntry> kv in ctx.Attached)
                {
                    AttachedEntry entry = kv.Value;
                    if (entry == null) continue;
                    long entryAck = isCfgChange ? entry.TakePendingAckEpoch() : 0L;
                    try
                    {
                        string entryFast = entryAck > 0 ? CdpHelper.BuildConfigRefreshExpression(_baseDir, ctx.Manifest, entryAck) : fastCfgExpr;
                        if (!string.IsNullOrEmpty(entryFast))
                        {
                            entry.ScriptId = await ReplaceNewDocAsync(entry.Session, entry.ScriptId, nextExpr).ConfigureAwait(false);
                            entry.OmniScriptId = await ReplaceNewDocAsync(entry.Session, entry.OmniScriptId, nextOmni).ConfigureAwait(false);
                            bool hadThought = !string.IsNullOrEmpty(entry.ThoughtScriptId) || !string.IsNullOrEmpty(prevThought);
                            entry.ThoughtScriptId = await ReplaceNewDocAsync(entry.Session, entry.ThoughtScriptId, nextThought).ConfigureAwait(false);
                            bool hadDiff = !string.IsNullOrEmpty(entry.InlineDiffScriptId) || !string.IsNullOrEmpty(prevDiff);
                            entry.InlineDiffScriptId = await ReplaceNewDocAsync(entry.Session, entry.InlineDiffScriptId, nextDiff).ConfigureAwait(false);
                            HashSet<string> prevIds = new HashSet<string>(StringComparer.Ordinal);
                            if (prevRt != null) { foreach (string pk in prevRt.Keys) prevIds.Add(pk); }
                            await RuntimeChannelFallback.SyncNewDocScriptsAsync(entry.Session, entry.RuntimeChannelScriptIds, nextRt, prevIds).ConfigureAwait(false);
                            var fastRes = await entry.Session.EvaluateAsync(entryFast, false).ConfigureAwait(false) as JsonObj;
                            object refVal;
                            if (!(fastRes != null && fastRes.TryGetValue("refreshed", out refVal) && refVal is bool && (bool)refVal))
                            {
                                if (entryAck > 0) entry.UpdatePendingAckEpoch(entryAck);
                                await entry.Session.EvaluateAsync(nextExpr, false).ConfigureAwait(false);
                            }
                            await TryEvalOptionalAsync(entry.Session, nextOmni).ConfigureAwait(false);
                            await SyncChannelAsync(entry.Session, nextThought, hadThought, CdpHelper.ThoughtRemoveExpression).ConfigureAwait(false);
                            await SyncChannelAsync(entry.Session, nextDiff, hadDiff, CdpHelper.InlineDiffRemoveExpression).ConfigureAwait(false);
                            await RuntimeChannelFallback.EvaluateSyncedAsync(entry.Session, _baseDir, nextRt, prevIds).ConfigureAwait(false);
                            n++;
                        }
                        else
                        {
                            await ApplyToEntryAsync(entry, nextExpr, nextOmni, nextThought, nextDiff, nextRt).ConfigureAwait(false);
                            n++;
                        }
                    }
                    catch { if (entryAck > 0) entry.UpdatePendingAckEpoch(entryAck); }
                }
                Log(InstallerI18n.TrFormat("[↻] {0} 已变更，已热更新 {1} 个窗口", "[↻] {0} changed; hot-reloaded {1} window(s)", changedName, n));
            }
            catch (Exception ex) { Log(InstallerI18n.TrFormat("[!] 读取文件失败: {0}", "[!] Failed to read file: {0}", ex.Message)); }
        }

        private static void SyncCfgFromPlugin()
        {
            try
            {
                string pCfg = Path.Combine(_pluginDir, "config.json"), bCfg = Path.Combine(_baseDir, "config.json");
                if (File.Exists(pCfg) && !CdpHelper.IsUnsafeReparsePoint(pCfg) && !CdpHelper.IsUnsafeReparsePoint(bCfg) && (!File.Exists(bCfg) || File.GetLastWriteTimeUtc(pCfg) > File.GetLastWriteTimeUtc(bCfg)))
                { CdpHelper.ClearReadOnlyAndHiddenAttributes(bCfg); File.Copy(pCfg, bCfg, true); }
            }
            catch { }
        }

        private static async Task RunWatchLoopAsync(WatchContext ctx, int? overridePort, ManualResetEventSlim exitEvent)
        {
            int? lastPort = null, lastLoggedStalePort = null, consecutiveProbePort = null;
            int consecutiveProbeFailures = 0, exitArchiveInFlight = 0;
            HashSet<string> promptedHostKeysInProcess = new HashSet<string>(StringComparer.Ordinal);
            bool yieldingToDaemon = false, hadLiveHost = false;
            Interlocked.Exchange(ref _manualArchiveInFlight, 0);
            long lastDaemonBootTick = 0L, lastShortcutCheckTick = 0L;
            string defaultWatcherDir = GetDefaultWatcherInstallDir();
            string shortcutStateDir = !string.IsNullOrEmpty(_pluginDir) ? _pluginDir : _baseDir;
            Action closeAll = () =>
            {
                foreach (KeyValuePair<string, AttachedEntry> kv in ctx.Attached)
                {
                    AttachedEntry old;
                    if (ctx.Attached.TryRemove(kv.Key, out old) && old != null && old.Session != null) { try { old.Session.Close(); } catch { } }
                }
            };
            while (!exitEvent.IsSet)
            {
                try
                {
                    long loopTick = Environment.TickCount & int.MaxValue;
                    if (lastShortcutCheckTick == 0L || Math.Abs(loopTick - lastShortcutCheckTick) >= 45000L)
                    {
                        lastShortcutCheckTick = loopTick;
                        CdpHelper.EnsureAntigravityShortcutsOptIn(_baseDir, defaultWatcherDir, shortcutStateDir, Log);
                    }
                    bool hasActiveAttached = false;
                    foreach (KeyValuePair<string, AttachedEntry> kv in ctx.Attached)
                        if (kv.Value != null && kv.Value.Session != null && !kv.Value.Session.IsClosed) { hasActiveAttached = true; break; }
                    int? previewRawPort = CdpHelper.ReadPort(overridePort);
                    if (!previewRawPort.HasValue || (consecutiveProbePort.HasValue && consecutiveProbePort.Value != previewRawPort.Value))
                    { consecutiveProbeFailures = 0; consecutiveProbePort = previewRawPort; }

                    TryClaimAndStartPendingArchiveTask(exitEvent);

                    bool nativeAlive = !string.IsNullOrEmpty(_pluginDir) && CdpHelper.IsNativeDaemonAlive(_pluginDir);
                    ActivePortProbeResult portProbe = null;
                    if (!nativeAlive)
                    {
                        portProbe = await CdpHelper.ProbeActivePortAsync(overridePort, hasActiveAttached, consecutiveProbeFailures).ConfigureAwait(false);
                        if (!_noNativeDaemon && !string.IsNullOrEmpty(_pluginDir) && !ShouldSuppressNativeDaemonRespawn())
                        {
                            long nowTick = Environment.TickCount & int.MaxValue;
                            if ((lastDaemonBootTick == 0L || Math.Abs(nowTick - lastDaemonBootTick) >= 6000L) && portProbe.LivePort.HasValue)
                            {
                                lastDaemonBootTick = nowTick;
                                if (CdpHelper.EnsureNativeDaemonRunning(_pluginDir, overridePort, null, Log))
                                {
                                    for (int wi = 0; wi < 10 && !exitEvent.IsSet; wi++) { if (CdpHelper.IsNativeDaemonAlive(_pluginDir)) break; exitEvent.Wait(150); }
                                    nativeAlive = true;
                                }
                            }
                        }
                    }
                    if (nativeAlive)
                    {
                        if (!hadLiveHost && previewRawPort.HasValue) { try { if (await CdpHelper.IsPortAliveAsync(previewRawPort.Value, 600).ConfigureAwait(false)) hadLiveHost = true; } catch { } }
                        SyncCfgFromPlugin();
                        if (!yieldingToDaemon || ctx.Attached.Count > 0)
                        {
                            closeAll(); lastPort = null; lastLoggedStalePort = null; consecutiveProbeFailures = 0; consecutiveProbePort = null;
                            if (!yieldingToDaemon) { yieldingToDaemon = true; Log(InstallerI18n.Tr("[~] 检测到本地守护服务运行中，Watcher 进入热备避让态", "[~] Local background daemon detected; Watcher entering standby mode")); }
                        }
                        exitEvent.Wait(750);
                        continue;
                    }
                    if (yieldingToDaemon) { yieldingToDaemon = false; Log(InstallerI18n.Tr("[+] 本地守护服务已离线，Watcher 接管实时注入", "[+] Local background daemon offline; Watcher taking over live injection")); }

                    if (portProbe == null) portProbe = await CdpHelper.ProbeActivePortAsync(overridePort, hasActiveAttached, consecutiveProbeFailures).ConfigureAwait(false);
                    if (portProbe.LivePort.HasValue) { consecutiveProbeFailures = 0; consecutiveProbePort = portProbe.LivePort; }
                    else if (portProbe.RawPort.HasValue) { consecutiveProbePort = portProbe.RawPort; consecutiveProbeFailures = portProbe.ConsecutiveFailures; }
                    else { consecutiveProbeFailures = 0; consecutiveProbePort = null; }

                    if (portProbe.IsStalePort && portProbe.RawPort.HasValue)
                    {
                        if (!lastLoggedStalePort.HasValue || lastLoggedStalePort.Value != portProbe.RawPort.Value)
                        {
                            lastLoggedStalePort = portProbe.RawPort.Value;
                            Log(InstallerI18n.TrFormat("[!] 检测到残留无效调试端口 {0}（连接被拒绝/超时），视作无有效端口并转入裸启恢复检测", "[!] Detected stale debug port {0} (connection refused/timed out); treating as inactive and checking bare-launch recovery", portProbe.RawPort.Value));
                        }
                        if (lastPort.HasValue || ctx.Attached.Count > 0)
                        { closeAll(); lastPort = null; lastShortcutCheckTick = Environment.TickCount & int.MaxValue; CdpHelper.EnsureAntigravityShortcutsOptIn(_baseDir, defaultWatcherDir, shortcutStateDir, Log); }
                    }
                    else lastLoggedStalePort = null;

                    int? livePort = portProbe.LivePort;
                    bool isTransientProbeGrace = !livePort.HasValue && !portProbe.IsStalePort && portProbe.RawPort.HasValue && hasActiveAttached;
                    if (!livePort.HasValue && !isTransientProbeGrace && hadLiveHost)
                    {
                        hadLiveHost = false;
                        if (!overridePort.HasValue && Volatile.Read(ref _manualArchiveInFlight) == 0 && !HasPendingArchiveTask() &&
                            IsAutoArchiveOnExitAllowed() && IsAutoArchiveOnExitEnabled() && Interlocked.CompareExchange(ref exitArchiveInFlight, 1, 0) == 0)
                            StartAutoArchiveOnExitFallback(overridePort, exitEvent, () => Interlocked.Exchange(ref exitArchiveInFlight, 0));
                    }
                    if (!livePort.HasValue && !overridePort.HasValue && !isTransientProbeGrace && Volatile.Read(ref _manualArchiveInFlight) == 0 && !HasPendingArchiveTask())
                        TryHandleBareHostPrompt(ctx, promptedHostKeysInProcess, defaultWatcherDir, shortcutStateDir, ref lastShortcutCheckTick);

                    if (livePort.HasValue && portProbe.Pages != null)
                    {
                        EnsureFallbackScriptsLoaded(ctx);
                        hadLiveHost = true;
                        if (!lastPort.HasValue || lastPort.Value != livePort.Value)
                        {
                            closeAll();
                            Log(InstallerI18n.TrFormat("[+] 连接到调试端口 {0}", "[+] Connected to debug port {0}", livePort.Value));
                            lastPort = livePort.Value;
                            lastShortcutCheckTick = Environment.TickCount & int.MaxValue;
                            CdpHelper.EnsureAntigravityShortcutsOptIn(_baseDir, defaultWatcherDir, shortcutStateDir, Log);
                        }
                        List<Task> tasks = new List<Task>();
                        for (int i = 0; i < portProbe.Pages.Count; i++)
                            if (!ctx.Attached.ContainsKey(portProbe.Pages[i].Id)) tasks.Add(AttachPageAsync(ctx, portProbe.Pages[i]));
                        if (tasks.Count > 0) await Task.WhenAll(tasks).ConfigureAwait(false);
                    }
                }
                catch { }
                exitEvent.Wait(2000);
            }
        }

        private static async Task<int> RunWatchAsync(int? overridePort)
        {
            string dirHash = GetDirHash(_baseDir);
            bool createdNew;
            using (Mutex mutex = new Mutex(true, "Local\\ObsidianPrismWatcher_" + dirHash, out createdNew))
            {
                if (!createdNew) return 0;
                int selfPid = Process.GetCurrentProcess().Id;
                for (int pidTry = 0; pidTry < 4; pidTry++)
                {
                    try
                    {
                        if (CdpHelper.IsUnsafeReparsePoint(_pidFile)) break;
                        CdpHelper.ClearReadOnlyAndHiddenAttributes(_pidFile);
                        File.WriteAllText(_pidFile, selfPid.ToString(), new UTF8Encoding(false));
                        break;
                    }
                    catch { if (pidTry < 3) Thread.Sleep(80 * (pidTry + 1)); }
                }
                try { if (!CdpHelper.IsUnsafeReparsePoint(_logFile)) { CdpHelper.ClearReadOnlyAndHiddenAttributes(_logFile); File.WriteAllText(_logFile, "", new UTF8Encoding(false)); } } catch { }
                WatchContext ctx = new WatchContext { Manifest = PluginManifest.Load(_baseDir) };
                Log(InstallerI18n.TrFormat("[*] Obsidian Prism (obsidian-prism) 守护模式启动 (PID {0})，每 2 秒检查一次窗口", "[*] Obsidian Prism (obsidian-prism) watcher started (PID {0}), polling windows every 2s", selfPid));
                ManualResetEventSlim exitEvent = new ManualResetEventSlim(false);
                EventWaitHandle stopSignal = new EventWaitHandle(false, EventResetMode.ManualReset, "Local\\ObsidianPrismStop_" + dirHash);
                ThreadPool.RegisterWaitForSingleObject(stopSignal, (_, __) => exitEvent.Set(), null, -1, true);
                AppDomain.CurrentDomain.ProcessExit += (s, e) => { exitEvent.Set(); ReleasePidFile(selfPid); };
                FileSystemWatcher fsw = null;
                try
                {
                    fsw = new FileSystemWatcher(_baseDir) { IncludeSubdirectories = true, NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.FileName | NotifyFilters.CreationTime };
                    FileSystemEventHandler onFsChange = (_, e) =>
                    {
                        if (!IsWatchedHotReloadFile(e.Name)) return;
                        bool skipStandbyReload = false;
                        lock (ctx.ExprLock) { skipStandbyReload = !ctx.FallbackScriptsLoaded && ctx.Attached.IsEmpty; }
                        if (skipStandbyReload) return;
                        lock (ctx.TimerLock)
                        {
                            ctx.PendingFilename = e.Name;
                            if (ctx.ReloadTimer == null) ctx.ReloadTimer = new Timer(async __ => await HandleHotReloadAsync(ctx).ConfigureAwait(false), null, 180, Timeout.Infinite);
                            else ctx.ReloadTimer.Change(180, Timeout.Infinite);
                        }
                    };
                    fsw.Changed += onFsChange; fsw.Created += onFsChange; fsw.Renamed += (s, e) => onFsChange(s, e);
                    fsw.EnableRaisingEvents = true;
                }
                catch { }
                try { await RunWatchLoopAsync(ctx, overridePort, exitEvent).ConfigureAwait(false); }
                finally
                {
                    if (fsw != null) { try { fsw.Dispose(); } catch { } }
                    if (ctx.ReloadTimer != null) { try { ctx.ReloadTimer.Dispose(); } catch { } }
                    foreach (KeyValuePair<string, AttachedEntry> kv in ctx.Attached)
                        if (kv.Value != null && kv.Value.Session != null) { try { kv.Value.Session.Close(); } catch { } }
                    try { stopSignal.Dispose(); } catch { }
                    try { exitEvent.Dispose(); } catch { }
                    ReleasePidFile(selfPid);
                }
            }
            return 0;
        }

        private static void TryHandleBareHostPrompt(WatchContext ctx, HashSet<string> promptedHostKeysInProcess, string defaultWatcherDir, string shortcutStateDir, ref long lastShortcutCheckTick)
        {
            string mockDec = Environment.GetEnvironmentVariable("AG_PRISM_MOCK_RELAUNCH_DECISION");
            bool allowPrompt = !_noRelaunchPrompt &&
                               Environment.GetEnvironmentVariable("PRISM_NO_RELAUNCH_PROMPT") != "1" &&
                               Environment.GetEnvironmentVariable("AG_PRISM_NO_RELAUNCH_PROMPT") != "1" &&
                               !string.Equals(Environment.GetEnvironmentVariable("NODE_ENV"), "test", StringComparison.OrdinalIgnoreCase) &&
                               (!CdpHelper.IsTestSandboxEnvironment(_baseDir) || !string.IsNullOrEmpty(mockDec));
            if (allowPrompt)
            {
                JsonObj curCfg = CdpHelper.ReadConfig(_baseDir, ctx.Manifest);
                object autoObj;
                if (curCfg != null && curCfg.TryGetValue("autoPromptCdpRelaunch", out autoObj) && autoObj != null)
                {
                    string autoStr = Convert.ToString(autoObj);
                    if ((autoObj is bool && !((bool)autoObj)) ||
                        string.Equals(autoStr, "off", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(autoStr, "false", StringComparison.OrdinalIgnoreCase)) allowPrompt = false;
                }
            }
            if (!allowPrompt) return;
            BareHostProcessInfo bare = CdpHelper.FindBareAntigravityMainProcess();
            if (bare == null) return;
            lastShortcutCheckTick = Environment.TickCount & int.MaxValue;
            CdpHelper.EnsureAntigravityShortcutsOptIn(_baseDir, defaultWatcherDir, shortcutStateDir, Log);
            string bareKey = bare.Pid + ":" + bare.StartTimeMs;
            if (bare.UptimeMs >= 8000L && !promptedHostKeysInProcess.Contains(bareKey) && !CdpHelper.HasPromptedForHost(bare.Pid, bare.StartTimeMs, _baseDir, _pluginDir, bare.ExePath))
            {
                if (promptedHostKeysInProcess.Count >= 256) promptedHostKeysInProcess.Clear();
                promptedHostKeysInProcess.Add(bareKey);
                CdpHelper.RecordPromptedForHost(bare.Pid, bare.StartTimeMs, "prompted", _baseDir, _pluginDir, bare.ExePath);
                bool confirmed = CdpHelper.PromptUserForCdpRelaunch();
                CdpHelper.RecordPromptedForHost(bare.Pid, bare.StartTimeMs, confirmed ? "yes" : "no", _baseDir, _pluginDir, bare.ExePath);
                if (confirmed)
                {
                    Log(InstallerI18n.TrFormat("[*] 用户确认带 --remote-debugging-port=0 重新打开 Antigravity (旧 PID {0})", "[*] User confirmed relaunching Antigravity with --remote-debugging-port=0 (old PID {0})", bare.Pid));
                    CdpHelper.RelaunchAntigravityWithCdp(bare, 15000, Log);
                }
            }
        }

        private static bool WaitExitSafe(ManualResetEventSlim exitEvent, int milliseconds)
        {
            if (exitEvent == null) return true;
            try { return exitEvent.IsSet || exitEvent.Wait(milliseconds); } catch { return true; }
        }

        private static bool IsAutoArchiveOnExitAllowed()
        {
            return !string.Equals(Environment.GetEnvironmentVariable("NODE_ENV"), "test", StringComparison.OrdinalIgnoreCase) &&
                   string.IsNullOrEmpty(Environment.GetEnvironmentVariable("NODE_TEST_CONTEXT")) &&
                   !string.Equals(Environment.GetEnvironmentVariable("AG_PRISM_NO_AUTO_ARCHIVE_ON_EXIT"), "1", StringComparison.Ordinal) &&
                   !CdpHelper.IsTestSandboxEnvironment(_baseDir);
        }

        private static bool IsAutoArchiveOnExitEnabled()
        {
            List<string> dirs = new List<string>();
            if (!string.IsNullOrEmpty(_pluginDir)) dirs.Add(_pluginDir);
            if (!string.IsNullOrEmpty(_baseDir) && !string.Equals(_baseDir, _pluginDir, StringComparison.OrdinalIgnoreCase)) dirs.Add(_baseDir);
            for (int i = 0; i < dirs.Count; i++)
            {
                try
                {
                    string cfgPath = Path.Combine(dirs[i], "config.json");
                    if (!File.Exists(cfgPath) || CdpHelper.IsUnsafeReparsePoint(cfgPath)) continue;
                    string raw = File.ReadAllText(cfgPath, Encoding.UTF8).TrimStart('\uFEFF').Trim();
                    if (string.IsNullOrEmpty(raw)) continue;
                    JsonObj parsed = MiniJson.ParseObject(raw);
                    object val;
                    if (parsed != null && parsed.TryGetValue("autoArchiveOnExit", out val))
                    {
                        if (val is bool) return (bool)val;
                        string s = val as string;
                        return !string.IsNullOrEmpty(s) && (string.Equals(s.Trim(), "true", StringComparison.OrdinalIgnoreCase) || string.Equals(s.Trim(), "on", StringComparison.OrdinalIgnoreCase));
                    }
                }
                catch { }
            }
            return false;
        }

        private static string ResolveConversationArchiveScriptPath()
        {
            List<string> dirs = new List<string>();
            if (!string.IsNullOrEmpty(_pluginDir)) dirs.Add(_pluginDir);
            if (!string.IsNullOrEmpty(_baseDir) && !string.Equals(_baseDir, _pluginDir, StringComparison.OrdinalIgnoreCase)) dirs.Add(_baseDir);
            for (int i = 0; i < dirs.Count; i++)
            {
                try
                {
                    string scriptPath = Path.Combine(dirs[i], Path.Combine("sidecars", Path.Combine("daemon", "conversation-archive.mjs")));
                    if (File.Exists(scriptPath) && !CdpHelper.IsUnsafeReparsePoint(scriptPath)) return scriptPath;
                }
                catch { }
            }
            return null;
        }

        private static bool IsAntigravityOrLanguageServerRunning()
        {
            try
            {
                int selfPid = Process.GetCurrentProcess().Id;
                Process[] procs = Process.GetProcesses();
                bool found = false;
                for (int i = 0; i < procs.Length; i++)
                {
                    Process p = procs[i];
                    try
                    {
                        if (!found && p.Id != selfPid)
                        {
                            string n = (p.ProcessName ?? "").ToLowerInvariant();
                            if (n.StartsWith("language_server", StringComparison.Ordinal) || ((n == "antigravity" || n == "agy") && (p.MainWindowHandle != IntPtr.Zero || !string.IsNullOrEmpty(p.MainWindowTitle)))) found = true;
                        }
                    }
                    catch { }
                    finally { try { p.Dispose(); } catch { } }
                }
                if (found) return true;
                string lp = Path.Combine(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Antigravity"), "lockfile");
                if (File.Exists(lp)) { if (CdpHelper.IsUnsafeReparsePoint(lp)) return true; try { using (File.Open(lp, FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite)) { } } catch { return true; } }
                return false;
            }
            catch { return true; }
        }

        private static void AppendWatcherArchiveTrace(string evt, string detailJson)
        {
            try
            {
                string ad = GetConversationsArchiveDir();
                if (string.IsNullOrEmpty(ad) || CdpHelper.IsUnsafeReparsePoint(ad)) return;
                if (!Directory.Exists(ad)) Directory.CreateDirectory(ad);
                string tp = Path.Combine(ad, "archive-trace.log");
                if (CdpHelper.IsUnsafeReparsePoint(tp)) return;
                File.AppendAllText(tp, "{\"ts\":\"" + DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", System.Globalization.CultureInfo.InvariantCulture) + "\",\"pid\":" + Process.GetCurrentProcess().Id + ",\"event\":\"" + evt + "\"" + (string.IsNullOrEmpty(detailJson) ? "" : "," + detailJson) + "}\n", new UTF8Encoding(false));
            }
            catch { }
        }

        private static bool IsExpectedArchiveWorkerProcessName(string processName)
        {
            if (string.IsNullOrEmpty(processName)) return false;
            string n = processName.Trim().ToLowerInvariant();
            if (n.EndsWith(".exe", StringComparison.Ordinal)) n = n.Substring(0, n.Length - 4);
            return n == "node" || n == "nodejs" || n == "antigravity" || n == "agy";
        }

        private static bool IsProcessIdAlive(int pid)
        {
            if (pid <= 0) return false;
            try { using (Process p = Process.GetProcessById(pid)) return !p.HasExited && IsExpectedArchiveWorkerProcessName(p.ProcessName); }
            catch { return false; }
        }

        private static void TryDeleteStaleLockFile(string path)
        {
            try { if (!string.IsNullOrEmpty(path) && File.Exists(path) && !CdpHelper.IsUnsafeReparsePoint(path)) File.Delete(path); } catch { }
        }

        private static bool TryParseIsoUtc(object rawObj, out DateTime utcTime)
        {
            utcTime = DateTime.MinValue;
            string s = rawObj as string;
            if (string.IsNullOrEmpty(s)) return false;
            DateTime parsed;
            if (!DateTime.TryParse(s, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.RoundtripKind, out parsed)) return false;
            utcTime = parsed.Kind == DateTimeKind.Utc ? parsed : parsed.ToUniversalTime();
            return true;
        }

        private static int ReadPositiveIntField(JsonObj obj, string key)
        {
            object raw;
            if (obj == null || !obj.TryGetValue(key, out raw) || raw == null) return 0;
            if (raw is int) return (int)raw > 0 ? (int)raw : 0;
            if (raw is long) { long lv = (long)raw; return lv > 0L && lv <= int.MaxValue ? (int)lv : 0; }
            if (raw is double) { double dv = (double)raw; return !double.IsNaN(dv) && !double.IsInfinity(dv) && dv > 0.0 && dv <= int.MaxValue ? (int)dv : 0; }
            return 0;
        }

        private static int ReadClampedInt(JsonObj obj, string key, int fallback, int minVal, int maxVal)
        {
            int v = ReadPositiveIntField(obj, key);
            if (v <= 0)
            {
                object raw;
                if (minVal == 0 && obj != null && obj.TryGetValue(key, out raw) && ((raw is int && (int)raw == 0) || (raw is long && (long)raw == 0L) || (raw is double && (double)raw == 0.0))) return 0;
                v = fallback;
            }
            return v < minVal ? minVal : (v > maxVal ? maxVal : v);
        }

        private static string GetConversationsArchiveDir()
        {
            if (!string.IsNullOrEmpty(_archiveDirOverride)) return _archiveDirOverride;
            string home = Environment.GetEnvironmentVariable("USERPROFILE");
            if (string.IsNullOrEmpty(home)) home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) ?? "";
            if (string.IsNullOrEmpty(home)) return null;
            return Path.Combine(home, Path.Combine(".gemini", Path.Combine("antigravity", "conversations_archive")));
        }

        private static bool HasPendingArchiveTask()
        {
            try
            {
                string ad = GetConversationsArchiveDir();
                if (string.IsNullOrEmpty(ad) || !Directory.Exists(ad)) return false;
                if (CdpHelper.IsUnsafeReparsePoint(ad)) return true;
                string pp = Path.Combine(ad, ".archive-task-pending.json");
                if (!File.Exists(pp)) return false;
                if (CdpHelper.IsUnsafeReparsePoint(pp)) return true;
                DateTime tsUtc = File.GetLastWriteTimeUtc(pp);
                try
                {
                    var parsed = MiniJson.ParseObject(File.ReadAllText(pp, Encoding.UTF8).TrimStart('\uFEFF').Trim());
                    object reqObj; DateTime parsedTs;
                    if (parsed != null && parsed.TryGetValue("requestedAt", out reqObj) && TryParseIsoUtc(reqObj, out parsedTs)) tsUtc = parsedTs;
                }
                catch { }
                double ageSec = (DateTime.UtcNow - tsUtc).TotalSeconds;
                return ageSec >= -15.0 && ageSec < 120.0;
            }
            catch { return false; }
        }

        private static bool ShouldSuppressNativeDaemonRespawn()
        {
            bool hasSc = false;
            try { hasSc = !string.IsNullOrEmpty(_pluginDir) && File.Exists(Path.Combine(_pluginDir, "sidecars", "daemon", "sidecar.json")); } catch { }
            return hasSc || Volatile.Read(ref _manualArchiveInFlight) == 1 || HasPendingArchiveTask() || HasActiveArchiveLockOrRecentRestore();
        }

        private static bool TryRunConversationArchiveScript(string argSuffix, int timeoutMs, ManualResetEventSlim exitEvent, out int exitCode, out bool timedOut, out string errMsg)
        {
            exitCode = -1; timedOut = false; errMsg = null;
            string scriptPath = ResolveConversationArchiveScriptPath();
            if (string.IsNullOrEmpty(scriptPath)) { errMsg = "conversation-archive.mjs not found"; return false; }
            string exe = CdpHelper.FindFallbackNodeExecutable();
            bool eNode = false;
            if (string.IsNullOrEmpty(exe)) { exe = CdpHelper.FindAntigravityExecutable(null); eNode = !string.IsNullOrEmpty(exe); }
            if (string.IsNullOrEmpty(exe) || !File.Exists(exe)) { errMsg = "no usable Node/Electron runtime"; return false; }
            try
            {
                var psi = new ProcessStartInfo { FileName = exe, Arguments = "\"" + scriptPath + "\" " + argSuffix, WorkingDirectory = Path.GetDirectoryName(scriptPath), UseShellExecute = false, CreateNoWindow = true };
                if (eNode) psi.EnvironmentVariables["ELECTRON_RUN_AS_NODE"] = "1";
                else psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
                using (Process proc = Process.Start(psi))
                {
                    if (proc == null) { errMsg = "Process.Start returned null"; return false; }
                    DateTime dl = DateTime.UtcNow.AddMilliseconds(timeoutMs);
                    while (!proc.HasExited && DateTime.UtcNow < dl) { if (exitEvent != null && exitEvent.IsSet) break; proc.WaitForExit(250); }
                    if (proc.HasExited) { exitCode = proc.ExitCode; return true; }
                    timedOut = true; return true;
                }
            }
            catch (Exception ex) { errMsg = ex.Message; return false; }
        }

        private static string TryClaimPendingArchiveFile()
        {
            try
            {
                string ad = GetConversationsArchiveDir();
                if (string.IsNullOrEmpty(ad) || !Directory.Exists(ad) || CdpHelper.IsUnsafeReparsePoint(ad)) return null;
                string pp = Path.Combine(ad, ".archive-task-pending.json");
                if (!File.Exists(pp)) return null;
                if (CdpHelper.IsUnsafeReparsePoint(pp)) { Log(InstallerI18n.Tr("[storage-guard] 检测到不安全的待执行归档移交路径（重解析点），已拒绝执行", "[storage-guard] Refusing unsafe pending archive handoff path (reparse point)")); return null; }
                if (!HasPendingArchiveTask()) { try { File.Delete(pp); } catch { } return null; }
                if (Interlocked.CompareExchange(ref _manualArchiveInFlight, 1, 0) != 0) return null;
                string cp = Path.Combine(ad, ".archive-task-claimed-" + Guid.NewGuid().ToString("N") + ".json");
                try { if (CdpHelper.IsUnsafeReparsePoint(cp)) { Interlocked.Exchange(ref _manualArchiveInFlight, 0); return null; } File.Move(pp, cp); return cp; }
                catch { Interlocked.Exchange(ref _manualArchiveInFlight, 0); return null; }
            }
            catch { return null; }
        }

        private static void TryClaimAndStartPendingArchiveTask(ManualResetEventSlim exitEvent)
        {
            string cp = TryClaimPendingArchiveFile();
            if (!string.IsNullOrEmpty(cp)) Task.Run(() => RunClaimedArchiveTask(cp, exitEvent));
        }

        private static bool RunClaimedArchiveTaskCore(string claimedPath, ManualResetEventSlim exitEvent, int timeoutMs, out int exitCode, out bool timedOut, out string errMsg)
        {
            exitCode = -1; timedOut = false; errMsg = null;
            try
            {
                Log(InstallerI18n.Tr("[storage-guard] Watcher 已接管离线归档/还原任务（完全脱离宿主 Job Object）", "[storage-guard] Watcher claimed offline archive/restore task (outside host Job Object)"));
                bool ok = TryRunConversationArchiveScript("\"--run-task=" + claimedPath + "\"", timeoutMs, exitEvent, out exitCode, out timedOut, out errMsg);
                if (!ok) Log(InstallerI18n.TrFormat("[storage-guard] Watcher 接管离线归档/还原任务失败: {0}", "[storage-guard] Watcher archive/restore handoff failed: {0}", errMsg ?? "unknown"));
                else if (timedOut) Log(InstallerI18n.TrFormat("[storage-guard] Watcher 接管离线归档/还原任务等待超过 {0} 秒，已释放协调锁", "[storage-guard] Watcher archive/restore handoff wait exceeded {0}s; releasing lock", timeoutMs / 1000));
                else Log(InstallerI18n.TrFormat("[storage-guard] Watcher 接管离线归档/还原任务完成 (exitCode={0})", "[storage-guard] Watcher archive/restore handoff finished (exitCode={0})", exitCode));
                return ok;
            }
            finally
            {
                TryDeleteStaleLockFile(claimedPath);
                Interlocked.Exchange(ref _manualArchiveInFlight, 0);
            }
        }

        private static void RunClaimedArchiveTask(string claimedPath, ManualResetEventSlim exitEvent)
        {
            int ec; bool to; string err;
            RunClaimedArchiveTaskCore(claimedPath, exitEvent, 180000, out ec, out to, out err);
        }

        private static bool IsLockFileAlive(string lockPath)
        {
            if (!File.Exists(lockPath)) return false;
            if (CdpHelper.IsUnsafeReparsePoint(lockPath)) return true;
            double lockAgeSec = (DateTime.UtcNow - File.GetLastWriteTimeUtc(lockPath)).TotalSeconds;
            bool lockAlive = lockAgeSec >= -60.0 && lockAgeSec < 1200.0;
            if (lockAlive)
            {
                try
                {
                    var lockObj = MiniJson.ParseObject(File.ReadAllText(lockPath, Encoding.UTF8).TrimStart('\uFEFF').Trim());
                    if (lockObj != null)
                    {
                        int lockPid = ReadPositiveIntField(lockObj, "pid");
                        DateTime lockStartUtc; object lockStartObj;
                        if (lockObj.TryGetValue("startedAt", out lockStartObj) && TryParseIsoUtc(lockStartObj, out lockStartUtc))
                        { double parsedAge = (DateTime.UtcNow - lockStartUtc).TotalSeconds; if (parsedAge < -60.0 || parsedAge >= 1200.0) lockAlive = false; }
                        if (lockAlive && lockPid > 0 && !IsProcessIdAlive(lockPid)) lockAlive = false;
                    }
                }
                catch { }
            }
            if (!lockAlive) TryDeleteStaleLockFile(lockPath);
            return lockAlive;
        }

        private static bool IsActiveTaskFileAlive(string activePath)
        {
            if (!File.Exists(activePath)) return false;
            if (CdpHelper.IsUnsafeReparsePoint(activePath)) return true;
            bool activeAlive = false;
            try
            {
                var activeObj = MiniJson.ParseObject(File.ReadAllText(activePath, Encoding.UTF8).TrimStart('\uFEFF').Trim());
                if (activeObj != null)
                {
                    DateTime startedUtc; object startObj;
                    if (!activeObj.TryGetValue("startedAt", out startObj) || !TryParseIsoUtc(startObj, out startedUtc)) startedUtc = File.GetLastWriteTimeUtc(activePath);
                    double ageSec = (DateTime.UtcNow - startedUtc).TotalSeconds;
                    if (ageSec >= -60.0 && ageSec < 1200.0)
                    {
                        int taskPid = ReadPositiveIntField(activeObj, "pid");
                        if (taskPid > 0 && IsProcessIdAlive(taskPid)) activeAlive = true;
                        else
                        {
                            object activeActObj, handoffObj;
                            string activeAct = activeObj.TryGetValue("action", out activeActObj) ? (activeActObj as string) : null;
                            bool isHandoff = activeObj.TryGetValue("handoff", out handoffObj) && (handoffObj is bool) && (bool)handoffObj;
                            if ((isHandoff || activeAct == "restore-and-restart" || activeAct == "restore") && ageSec < 30.0) activeAlive = true;
                        }
                    }
                }
            }
            catch { }
            if (!activeAlive) TryDeleteStaleLockFile(activePath);
            return activeAlive;
        }

        private static bool HasActiveArchiveLockOrRecentRestore()
        {
            try
            {
                string archiveDir = GetConversationsArchiveDir();
                if (string.IsNullOrEmpty(archiveDir) || !Directory.Exists(archiveDir)) return false;
                if (CdpHelper.IsUnsafeReparsePoint(archiveDir)) return true;
                if (IsLockFileAlive(Path.Combine(archiveDir, ".archive.lock"))) return true;
                if (IsActiveTaskFileAlive(Path.Combine(archiveDir, ".archive-task-active.json"))) return true;
                string resPath = Path.Combine(archiveDir, ".last-archive-result.json");
                if (!File.Exists(resPath)) return false;
                if (CdpHelper.IsUnsafeReparsePoint(resPath)) return true;
                var parsed = MiniJson.ParseObject(File.ReadAllText(resPath, Encoding.UTF8).TrimStart('\uFEFF').Trim());
                object actObj, tsObj, okObj;
                if (parsed == null || !parsed.TryGetValue("action", out actObj) ||
                    !((parsed.TryGetValue("recordedAt", out tsObj) && tsObj is string) || (parsed.TryGetValue("updatedAt", out tsObj) && tsObj is string))) return false;
                DateTime parsedTsUtc;
                if (!TryParseIsoUtc(tsObj, out parsedTsUtc) || Math.Abs((DateTime.UtcNow - parsedTsUtc).TotalSeconds) >= 90.0) return false;
                string act = actObj as string;
                if (act == "restore-and-restart" || act == "restore") return true;
                return parsed.TryGetValue("ok", out okObj) && (okObj is bool) && (bool)okObj &&
                       (act == "archive-and-restart" || act == "auto-exit-archive" || act == "archive");
            }
            catch { }
            return false;
        }

        private static void StartAutoArchiveOnExitFallback(int? overridePort, ManualResetEventSlim exitEvent, Action onComplete)
        {
            Task.Run(async () =>
            {
                try { await RunAutoArchiveOnExitFallbackAsync(overridePort, exitEvent).ConfigureAwait(false); }
                catch { }
                finally { if (onComplete != null) { try { onComplete(); } catch { } } }
            });
        }

        private static async Task RunAutoArchiveOnExitFallbackAsync(int? overridePort, ManualResetEventSlim exitEvent)
        {
            for (int waitIdx = 0; waitIdx < 15; waitIdx++)
            {
                if (!IsAntigravityOrLanguageServerRunning()) break;
                if (WaitExitSafe(exitEvent, 1000)) return;
                if (!string.IsNullOrEmpty(_pluginDir) && CdpHelper.IsNativeDaemonAlive(_pluginDir)) return;
                int? pWait = CdpHelper.ReadPort(overridePort);
                if (pWait.HasValue && await CdpHelper.IsPortAliveAsync(pWait.Value, 500).ConfigureAwait(false)) return;
            }
            if (IsAntigravityOrLanguageServerRunning()) return;
            if (WaitExitSafe(exitEvent, 4000)) return;
            if (!IsAutoArchiveOnExitEnabled()) return;
            if (!string.IsNullOrEmpty(_pluginDir) && CdpHelper.IsNativeDaemonAlive(_pluginDir)) return;
            int? portRecheck = CdpHelper.ReadPort(overridePort);
            if (portRecheck.HasValue && await CdpHelper.IsPortAliveAsync(portRecheck.Value, 600).ConfigureAwait(false)) return;
            if (IsAntigravityOrLanguageServerRunning()) return;
            if (HasPendingArchiveTask() || HasActiveArchiveLockOrRecentRestore()) return;

            int exitCode; bool timedOut; string errMsg;
            AppendWatcherArchiveTrace("WATCHER_EXIT_FALLBACK_START", "\"mode\":\"subagents\",\"subagentMaxAgeHours\":2");
            if (TryRunConversationArchiveScript("--archive --subagent-hours=2", 60000, exitEvent, out exitCode, out timedOut, out errMsg))
            {
                AppendWatcherArchiveTrace("WATCHER_EXIT_FALLBACK_DONE", "\"exitCode\":" + exitCode + ",\"timedOut\":" + (timedOut ? "true" : "false"));
                if (!timedOut) Log(InstallerI18n.TrFormat("[storage-guard] Watcher 退出兜底自动归档已执行 (exitCode={0})", "[storage-guard] Watcher auto-archive on exit finished (exitCode={0})", exitCode));
            }
            else if (!string.IsNullOrEmpty(errMsg) && !string.Equals(errMsg, "conversation-archive.mjs not found", StringComparison.Ordinal) && !string.Equals(errMsg, "no usable Node/Electron runtime", StringComparison.Ordinal))
            {
                AppendWatcherArchiveTrace("WATCHER_EXIT_FALLBACK_ERROR", "\"error\":\"launch-failed\"");
                Log(InstallerI18n.TrFormat("[storage-guard] Watcher 退出兜底自动归档异常: {0}", "[storage-guard] Watcher auto-archive on exit error: {0}", errMsg));
            }
        }
    }
}
