using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace AgyClaudeStyle
{
    public static class InstallerI18n
    {
        private static readonly object _langLock = new object();
        private static string _explicitLang = null;
        private static string _explicitLangRaw = null;

        public static string NormalizeLang(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return null;
            string s = raw.Trim().ToLowerInvariant();
            if (s.Length == 0 || s == "auto" || s == "system" || s == "default") return null;
            if (s == "zh" || s.StartsWith("zh-", StringComparison.Ordinal) || s.StartsWith("zh_", StringComparison.Ordinal) || s == "cn" || s == "chinese") return "zh";
            return "en";
        }

        public static void SetPreferredLang(string lang)
        {
            string normalized = NormalizeLang(lang);
            lock (_langLock) { _explicitLang = normalized; _explicitLangRaw = normalized != null ? (lang ?? "").Trim() : null; }
        }

        public static string ExplicitLang
        {
            get { lock (_langLock) { return _explicitLang; } }
        }

        public static string EffectiveLang
        {
            get
            {
                string explicitCopy;
                lock (_langLock)
                {
                    explicitCopy = _explicitLang;
                }
                if (!string.IsNullOrEmpty(explicitCopy))
                {
                    return explicitCopy;
                }
                string envLang = NormalizeLang(Environment.GetEnvironmentVariable("AG_PRISM_LANG"));
                if (!string.IsNullOrEmpty(envLang))
                {
                    return envLang;
                }
                string uiName = "";
                try
                {
                    CultureInfo ui = CultureInfo.CurrentUICulture;
                    if (ui != null && !string.IsNullOrEmpty(ui.Name))
                    {
                        uiName = ui.Name;
                    }
                }
                catch { }
                return uiName.StartsWith("zh", StringComparison.OrdinalIgnoreCase) ? "zh" : "en";
            }
        }

        public static bool IsZhUi
        {
            get { return string.Equals(EffectiveLang, "zh", StringComparison.Ordinal); }
        }

        public static bool IsTraditionalZhUi
        {
            get
            {
                if (!IsZhUi) return false;
                string raw;
                lock (_langLock) { raw = _explicitLangRaw; }
                if (string.IsNullOrEmpty(raw)) raw = Environment.GetEnvironmentVariable("AG_PRISM_LANG");
                if (string.IsNullOrEmpty(raw))
                {
                    try { raw = CultureInfo.CurrentUICulture != null ? CultureInfo.CurrentUICulture.Name : ""; } catch { raw = ""; }
                }
                if (string.IsNullOrEmpty(raw)) return false;
                string s = raw.Trim().ToLowerInvariant().Replace('_', '-');
                return s.StartsWith("zh-tw", StringComparison.Ordinal) ||
                       s.StartsWith("zh-hk", StringComparison.Ordinal) ||
                       s.StartsWith("zh-mo", StringComparison.Ordinal) ||
                       s.StartsWith("zh-hant", StringComparison.Ordinal);
            }
        }

        public static string Tr(string zh, string en)
        {
            return IsZhUi ? (zh ?? "") : (en ?? "");
        }

        public static string TrFormat(string zhFormat, string enFormat, params object[] args)
        {
            string fmt = IsZhUi ? (zhFormat ?? "") : (enFormat ?? "");
            if (args == null || args.Length == 0) return fmt;
            return string.Format(CultureInfo.InvariantCulture, fmt, args);
        }

        public static bool TryParseLangArg(string[] args, ref int index, out string lang)
        {
            lang = null;
            if (args == null || index < 0 || index >= args.Length) return false;
            string a = args[index];
            if (string.IsNullOrEmpty(a)) return false;
            if (string.Equals(a, "--lang", StringComparison.OrdinalIgnoreCase))
            {
                if (index + 1 < args.Length)
                {
                    lang = args[++index];
                    return true;
                }
                return false;
            }
            if (a.StartsWith("--lang=", StringComparison.OrdinalIgnoreCase))
            {
                lang = a.Substring(7);
                return true;
            }
            return false;
        }
    }

    public class BareHostProcessInfo
    {
        public int Pid;
        public string ExePath;
        public long StartTimeMs;
        public long UptimeMs;
    }
    public class CdpPageInfo
    {
        public string Id;
        public string Title;
        public string Url;
        public string WebSocketDebuggerUrl;
    }

    public class ActivePortProbeResult
    {
        public int? RawPort;
        public int? LivePort;
        public List<CdpPageInfo> Pages;
        public bool IsStalePort;
        public bool IsConnectionRefused;
        public bool IsTransientTimeout;
        public int ConsecutiveFailures;
    }

    public class PluginManifest
    {
        public string Version;
        public string StyleId;
        public string SettingBinding;
        public List<string> Parts;
        public Dictionary<string, object> DefaultConfig;
        public Dictionary<string, object> Validators;
        public string RemoveExpression;

        public static PluginManifest Load(string baseDir)
        {
            string manifestPath = Path.Combine(baseDir, "manifest.json");
            Dictionary<string, object> raw = MiniJson.ParseObject(File.ReadAllText(manifestPath, Encoding.UTF8));
            PluginManifest m = new PluginManifest();
            m.Version = GetString(raw, "version", "1.1.1");
            m.StyleId = GetString(raw, "styleId", "ag-prism-css");
            m.SettingBinding = GetString(raw, "settingBinding", "__agPrismSetting");
            m.RemoveExpression = GetString(raw, "removeExpression", "");
            m.Parts = new List<string>();
            List<object> partsObj = raw.ContainsKey("parts") ? raw["parts"] as List<object> : null;
            if (partsObj != null)
            {
                for (int i = 0; i < partsObj.Count; i++)
                {
                    string s = partsObj[i] as string;
                    if (!string.IsNullOrEmpty(s)) m.Parts.Add(s);
                }
            }
            Dictionary<string, object> defaults = CdpHelper.CreateDefaultConfig();
            Dictionary<string, object> rawDefaults = raw.ContainsKey("defaultConfig") ? raw["defaultConfig"] as Dictionary<string, object> : null;
            if (rawDefaults != null)
            {
                foreach (KeyValuePair<string, object> kv in rawDefaults)
                {
                    if (kv.Value != null) defaults[kv.Key] = kv.Value;
                }
            }
            m.DefaultConfig = defaults;
            Dictionary<string, object> validators = CdpHelper.CreateDefaultValidators();
            Dictionary<string, object> rawValidators = raw.ContainsKey("validators") ? raw["validators"] as Dictionary<string, object> : null;
            if (rawValidators != null)
            {
                foreach (KeyValuePair<string, object> kv in rawValidators)
                {
                    if (kv.Value != null) validators[kv.Key] = kv.Value;
                }
            }
            m.Validators = validators;
            return m;
        }

        private static string GetString(Dictionary<string, object> d, string k, string fallback)
        {
            object v;
            if (d.TryGetValue(k, out v) && v is string) return (string)v;
            return fallback;
        }
    }

    public sealed class CdpSession : IDisposable
    {
        private readonly ClientWebSocket _ws;
        private readonly SemaphoreSlim _sendLock = new SemaphoreSlim(1, 1);
        private readonly ConcurrentDictionary<int, TaskCompletionSource<Dictionary<string, object>>> _pending =
            new ConcurrentDictionary<int, TaskCompletionSource<Dictionary<string, object>>>();
        private readonly Dictionary<string, List<Action<Dictionary<string, object>>>> _listeners =
            new Dictionary<string, List<Action<Dictionary<string, object>>>>(StringComparer.Ordinal);
        private readonly object _listenerLock = new object();
        private readonly CancellationTokenSource _cts = new CancellationTokenSource();
        private int _nextId = 0;
        private volatile bool _closed = false;

        public bool IsClosed
        {
            get { return _closed; }
        }

        public Action OnClose;

        private CdpSession(ClientWebSocket ws)
        {
            _ws = ws;
        }

        public static async Task<CdpSession> ConnectAsync(string wsUrl, int timeoutMs)
        {
            ClientWebSocket ws = new ClientWebSocket();
            CancellationTokenSource cts = new CancellationTokenSource(timeoutMs);
            try
            {
                await ws.ConnectAsync(new Uri(wsUrl), cts.Token).ConfigureAwait(false);
                CdpSession session = new CdpSession(ws);
                session.StartReceiveLoop();
                return session;
            }
            catch
            {
                try { ws.Dispose(); } catch { }
                throw;
            }
            finally
            {
                cts.Dispose();
            }
        }

        public void On(string method, Action<Dictionary<string, object>> callback)
        {
            lock (_listenerLock)
            {
                List<Action<Dictionary<string, object>>> list;
                if (!_listeners.TryGetValue(method, out list))
                {
                    list = new List<Action<Dictionary<string, object>>>();
                    _listeners[method] = list;
                }
                list.Add(callback);
            }
        }

        public async Task<Dictionary<string, object>> SendAsync(string method, Dictionary<string, object> parameters, int timeoutMs)
        {
            if (_closed) throw new InvalidOperationException("CDP connection closed");
            int id = Interlocked.Increment(ref _nextId);
            Dictionary<string, object> payload = new Dictionary<string, object>(StringComparer.Ordinal);
            payload["id"] = id;
            payload["method"] = method;
            payload["params"] = parameters ?? new Dictionary<string, object>(StringComparer.Ordinal);
            string json = MiniJson.Stringify(payload, false);
            byte[] bytes = Encoding.UTF8.GetBytes(json);

            TaskCompletionSource<Dictionary<string, object>> tcs =
                new TaskCompletionSource<Dictionary<string, object>>(TaskCreationOptions.RunContinuationsAsynchronously);
            _pending[id] = tcs;

            try
            {
                await _sendLock.WaitAsync(_cts.Token).ConfigureAwait(false);
                try
                {
                    if (_closed) throw new InvalidOperationException("CDP connection closed");
                    const int chunkSize = 65536;
                    int offset = 0;
                    while (offset < bytes.Length)
                    {
                        int count = Math.Min(chunkSize, bytes.Length - offset);
                        bool endOfMessage = (offset + count) >= bytes.Length;
                        await _ws.SendAsync(
                            new ArraySegment<byte>(bytes, offset, count),
                            WebSocketMessageType.Text,
                            endOfMessage,
                            _cts.Token
                        ).ConfigureAwait(false);
                        offset += count;
                    }
                }
                finally
                {
                    _sendLock.Release();
                }

                using (CancellationTokenSource delayCts = CancellationTokenSource.CreateLinkedTokenSource(_cts.Token))
                {
                    Task delayTask = Task.Delay(timeoutMs, delayCts.Token);
                    Task completed = await Task.WhenAny(tcs.Task, delayTask).ConfigureAwait(false);
                    if (completed == tcs.Task)
                    {
                        delayCts.Cancel();
                        return await tcs.Task.ConfigureAwait(false);
                    }
                }
                TaskCompletionSource<Dictionary<string, object>> removed;
                _pending.TryRemove(id, out removed);
                if (_closed) throw new InvalidOperationException("CDP connection closed");
                throw new TimeoutException("CDP " + method + " timeout");
            }
            catch
            {
                TaskCompletionSource<Dictionary<string, object>> removed;
                _pending.TryRemove(id, out removed);
                throw;
            }
        }

        public async Task<object> EvaluateAsync(string expression, bool awaitPromise)
        {
            Dictionary<string, object> parameters = new Dictionary<string, object>(StringComparer.Ordinal);
            parameters["expression"] = expression;
            parameters["returnByValue"] = true;
            parameters["awaitPromise"] = awaitPromise;
            Dictionary<string, object> res = await SendAsync("Runtime.evaluate", parameters, 15000).ConfigureAwait(false);

            object exObj;
            if (res.TryGetValue("exceptionDetails", out exObj) && exObj is Dictionary<string, object>)
            {
                Dictionary<string, object> exDetails = (Dictionary<string, object>)exObj;
                string msg = null;
                object innerEx;
                if (exDetails.TryGetValue("exception", out innerEx) && innerEx is Dictionary<string, object>)
                {
                    object desc;
                    if (((Dictionary<string, object>)innerEx).TryGetValue("description", out desc) && desc is string)
                    {
                        msg = (string)desc;
                    }
                }
                if (string.IsNullOrEmpty(msg))
                {
                    object text;
                    if (exDetails.TryGetValue("text", out text) && text is string) msg = (string)text;
                }
                throw new Exception(msg ?? "Runtime.evaluate exception");
            }

            object resultObj;
            if (res.TryGetValue("result", out resultObj) && resultObj is Dictionary<string, object>)
            {
                object val;
                if (((Dictionary<string, object>)resultObj).TryGetValue("value", out val)) return val;
            }
            return null;
        }

        private void StartReceiveLoop()
        {
            Task.Run(async () =>
            {
                byte[] buffer = new byte[65536];
                MemoryStream ms = new MemoryStream();
                try
                {
                    while (!_cts.IsCancellationRequested && _ws.State == WebSocketState.Open)
                    {
                        ms.SetLength(0);
                        WebSocketReceiveResult result;
                        do
                        {
                            result = await _ws.ReceiveAsync(new ArraySegment<byte>(buffer), _cts.Token).ConfigureAwait(false);
                            if (result.MessageType == WebSocketMessageType.Close)
                            {
                                return;
                            }
                            if (result.Count > 0)
                            {
                                ms.Write(buffer, 0, result.Count);
                            }
                        } while (!result.EndOfMessage);

                        if (result.MessageType == WebSocketMessageType.Text && ms.Length > 0)
                        {
                            string text = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
                            HandleMessage(text);
                        }
                    }
                }
                catch
                {
                }
                finally
                {
                    ms.Dispose();
                    MarkClosed();
                }
            });
        }

        private void HandleMessage(string text)
        {
            Dictionary<string, object> msg;
            try
            {
                msg = MiniJson.ParseObject(text);
            }
            catch
            {
                return;
            }

            object methodObj;
            if (msg.TryGetValue("method", out methodObj) && methodObj is string)
            {
                string method = (string)methodObj;
                Dictionary<string, object> p = msg.ContainsKey("params") && msg["params"] is Dictionary<string, object>
                    ? (Dictionary<string, object>)msg["params"]
                    : new Dictionary<string, object>(StringComparer.Ordinal);
                List<Action<Dictionary<string, object>>> snapshot = null;
                lock (_listenerLock)
                {
                    List<Action<Dictionary<string, object>>> list;
                    if (_listeners.TryGetValue(method, out list) && list.Count > 0)
                    {
                        snapshot = new List<Action<Dictionary<string, object>>>(list);
                    }
                }
                if (snapshot != null)
                {
                    for (int i = 0; i < snapshot.Count; i++)
                    {
                        try { snapshot[i](p); } catch { }
                    }
                }
                return;
            }

            object idObj;
            if (msg.TryGetValue("id", out idObj) && idObj != null)
            {
                int id = Convert.ToInt32(idObj);
                TaskCompletionSource<Dictionary<string, object>> tcs;
                if (_pending.TryRemove(id, out tcs))
                {
                    object errObj;
                    if (msg.TryGetValue("error", out errObj) && errObj != null)
                    {
                        string errMsg = null;
                        Dictionary<string, object> errDict = errObj as Dictionary<string, object>;
                        if (errDict != null && errDict.ContainsKey("message")) errMsg = errDict["message"] as string;
                        if (string.IsNullOrEmpty(errMsg)) errMsg = MiniJson.Stringify(errObj, false);
                        tcs.TrySetException(new Exception(errMsg));
                    }
                    else
                    {
                        Dictionary<string, object> resDict = msg.ContainsKey("result") && msg["result"] is Dictionary<string, object>
                            ? (Dictionary<string, object>)msg["result"]
                            : new Dictionary<string, object>(StringComparer.Ordinal);
                        tcs.TrySetResult(resDict);
                    }
                }
            }
        }

        private void MarkClosed()
        {
            if (_closed) return;
            _closed = true;
            foreach (KeyValuePair<int, TaskCompletionSource<Dictionary<string, object>>> kv in _pending)
            {
                TaskCompletionSource<Dictionary<string, object>> tcs;
                if (_pending.TryRemove(kv.Key, out tcs))
                {
                    tcs.TrySetException(new Exception("CDP connection closed"));
                }
            }
            Action cb = OnClose;
            if (cb != null)
            {
                try { cb(); } catch { }
            }
        }

        public void Close()
        {
            MarkClosed();
            try { _cts.Cancel(); } catch { }
            try
            {
                if (_ws.State == WebSocketState.Open)
                {
                    _ws.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", CancellationToken.None).Wait(300);
                }
            }
            catch { }
            try { _ws.Dispose(); } catch { }
        }

        public void Dispose()
        {
            Close();
            try { _cts.Dispose(); } catch { }
            try { _sendLock.Dispose(); } catch { }
        }
    }

    public static class CdpHelper
    {
        private static readonly HttpClient SharedHttp = CreateSharedHttpClient();

        private static HttpClient CreateSharedHttpClient()
        {
            HttpClientHandler handler = new HttpClientHandler();
            handler.UseProxy = false;
            HttpClient client = new HttpClient(handler);
            // 高于 Windows loopback TCP SYN 重传(~2.1s)，以捕获 ConnectionRefused
            client.Timeout = TimeSpan.FromMilliseconds(3000);
            return client;
        }

        public static string GetPortFilePath()
        {
            string appData = Environment.GetEnvironmentVariable("APPDATA");
            if (string.IsNullOrEmpty(appData))
            {
                appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            }
            return Path.Combine(appData, "Antigravity", "DevToolsActivePort");
        }

        public static int? ReadPort(int? overridePort)
        {
            if (overridePort.HasValue && overridePort.Value > 0) return overridePort.Value;
            string envPort = Environment.GetEnvironmentVariable("AG_CDP_PORT");
            if (!string.IsNullOrEmpty(envPort))
            {
                int p;
                if (int.TryParse(envPort.Trim(), out p) && p > 0) return p;
            }
            try
            {
                string portFile = GetPortFilePath();
                if (!File.Exists(portFile)) return null;
                string[] lines = File.ReadAllLines(portFile, Encoding.UTF8);
                if (lines.Length == 0) return null;
                int p;
                if (int.TryParse(lines[0].Trim(), out p) && p > 0) return p;
            }
            catch { }
            return null;
        }

        public static async Task<bool> IsPortAliveAsync(int port, int timeoutMs = 1200)
        {
            if (port <= 0 || port > 65535) return false;
            int effectiveMs = timeoutMs > 100 ? timeoutMs : 1200;
            using (CancellationTokenSource cts = new CancellationTokenSource(effectiveMs))
            {
                try
                {
                    string url = string.Format("http://127.0.0.1:{0}/json/list", port);
                    using (HttpResponseMessage resp = await SharedHttp.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, cts.Token).ConfigureAwait(false))
                    {
                        return resp.IsSuccessStatusCode;
                    }
                }
                catch
                {
                    return false;
                }
            }
        }

        private static bool IsConnectionRefusedException(Exception ex)
        {
            if (ex == null) return false;
            Queue<Exception> q = new Queue<Exception>();
            q.Enqueue(ex);
            while (q.Count > 0)
            {
                Exception cur = q.Dequeue();
                if (cur == null) continue;
                SocketException sex = cur as SocketException;
                if (sex != null && sex.SocketErrorCode == SocketError.ConnectionRefused)
                {
                    return true;
                }
                AggregateException agg = cur as AggregateException;
                if (agg != null && agg.InnerExceptions != null)
                {
                    for (int i = 0; i < agg.InnerExceptions.Count; i++) q.Enqueue(agg.InnerExceptions[i]);
                }
                if (cur.InnerException != null) q.Enqueue(cur.InnerException);
            }
            return false;
        }

        private static bool IsTransientTimeoutException(Exception ex)
        {
            if (ex == null) return false;
            Queue<Exception> q = new Queue<Exception>();
            q.Enqueue(ex);
            while (q.Count > 0)
            {
                Exception cur = q.Dequeue();
                if (cur == null) continue;
                if (cur is TaskCanceledException || cur is OperationCanceledException || cur is TimeoutException)
                {
                    return true;
                }
                WebException wex = cur as WebException;
                if (wex != null && wex.Status == WebExceptionStatus.Timeout)
                {
                    return true;
                }
                SocketException sex = cur as SocketException;
                if (sex != null && sex.SocketErrorCode == SocketError.TimedOut)
                {
                    return true;
                }
                AggregateException agg = cur as AggregateException;
                if (agg != null && agg.InnerExceptions != null)
                {
                    for (int i = 0; i < agg.InnerExceptions.Count; i++) q.Enqueue(agg.InnerExceptions[i]);
                }
                if (cur.InnerException != null) q.Enqueue(cur.InnerException);
            }
            return false;
        }

        public static Task<ActivePortProbeResult> ProbeActivePortAsync(int? overridePort)
        {
            return ProbeActivePortAsync(overridePort, false, 0);
        }

        public static async Task<ActivePortProbeResult> ProbeActivePortAsync(
            int? overridePort,
            bool hasActiveAttachedSession,
            int consecutiveTimeoutFailures
        )
        {
            ActivePortProbeResult res = new ActivePortProbeResult();
            int? rawPort = ReadPort(overridePort);
            res.RawPort = rawPort;
            if (!rawPort.HasValue)
            {
                res.LivePort = null;
                res.Pages = null;
                res.IsStalePort = false;
                res.IsConnectionRefused = false;
                res.IsTransientTimeout = false;
                res.ConsecutiveFailures = 0;
                return res;
            }
            try
            {
                List<CdpPageInfo> pages = await ListPagesAsync(rawPort.Value).ConfigureAwait(false);
                if (pages != null)
                {
                    res.LivePort = rawPort;
                    res.Pages = pages;
                    res.IsStalePort = false;
                    res.IsConnectionRefused = false;
                    res.IsTransientTimeout = false;
                    res.ConsecutiveFailures = 0;
                    return res;
                }
                res.LivePort = null;
                res.Pages = null;
                res.IsStalePort = true;
                res.ConsecutiveFailures = (consecutiveTimeoutFailures > 0 ? consecutiveTimeoutFailures : 0) + 1;
                return res;
            }
            catch (Exception ex)
            {
                bool isRefused = IsConnectionRefusedException(ex);
                bool isTimeout = !isRefused && IsTransientTimeoutException(ex);
                int nextFailures = (consecutiveTimeoutFailures > 0 ? consecutiveTimeoutFailures : 0) + 1;
                res.LivePort = null;
                res.Pages = null;
                res.IsConnectionRefused = isRefused;
                res.IsTransientTimeout = isTimeout;
                res.ConsecutiveFailures = nextFailures;
                // 活跃会话：Refused 立即判死，瞬态超时连败 2 次判死
                if (isRefused)
                {
                    res.IsStalePort = true;
                }
                else if (hasActiveAttachedSession && isTimeout && nextFailures < 2)
                {
                    res.IsStalePort = false;
                }
                else
                {
                    res.IsStalePort = true;
                }
                return res;
            }
        }

        public static bool IsBareAuxiliaryTarget(string title, string pageUrl)
        {
            string ttl = (title ?? "").Trim();
            if (string.Equals(ttl, "Untitled", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(ttl, "launchpad", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
            string rawUrl = (pageUrl ?? "").Trim();
            int qIdx = rawUrl.IndexOfAny(new char[] { '?', '#' });
            string cleanUrl = (qIdx >= 0 ? rawUrl.Substring(0, qIdx) : rawUrl).TrimEnd('/');
            if (string.Equals(cleanUrl, "launchpad", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(cleanUrl, "launchpad.html", StringComparison.OrdinalIgnoreCase) ||
                cleanUrl.EndsWith("/launchpad", StringComparison.OrdinalIgnoreCase) ||
                cleanUrl.EndsWith("/launchpad.html", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
            return false;
        }

        public static bool IsEligibleTarget(string type, string wsUrl, string title, string pageUrl)
        {
            if (type != "page" || string.IsNullOrEmpty(wsUrl)) return false;
            string url = (pageUrl ?? "").Trim();
            string ttl = (title ?? "").Trim();
            if (url.Length == 0) return false;
            if (url.StartsWith("devtools://", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("data:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("about:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("chrome:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("chrome-extension:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("edge:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("blob:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("plugin:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("agy-mcp-app:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("agy-browser-stream:", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("agy-favicon:", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }
            if (IsBareAuxiliaryTarget(ttl, url))
            {
                return false;
            }
            if (url.StartsWith("vscode-file://", StringComparison.OrdinalIgnoreCase) ||
                url.StartsWith("app://", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
            if (url.StartsWith("file://", StringComparison.OrdinalIgnoreCase))
            {
                return url.IndexOf("workbench", StringComparison.OrdinalIgnoreCase) >= 0 ||
                       url.IndexOf("antigravity", StringComparison.OrdinalIgnoreCase) >= 0 ||
                       ttl.IndexOf("antigravity", StringComparison.OrdinalIgnoreCase) >= 0;
            }
            Uri uri;
            if (!Uri.TryCreate(url, UriKind.Absolute, out uri)) return false;
            string scheme = (uri.Scheme ?? "").ToLowerInvariant();
            if (scheme != "http" && scheme != "https") return false;
            string host = (uri.Host ?? "").ToLowerInvariant();
            if (host != "127.0.0.1" && host != "localhost" && host != "::1" && host != "[::1]") return false;
            string absPath = (uri.AbsolutePath ?? "/").ToLowerInvariant();
            if (absPath == "/viewer" || absPath.StartsWith("/viewer/", StringComparison.Ordinal) ||
                absPath == "/sandbox" || absPath.StartsWith("/sandbox/", StringComparison.Ordinal) ||
                absPath == "/stream" || absPath.StartsWith("/stream/", StringComparison.Ordinal) ||
                absPath == "/api" || absPath.StartsWith("/api/", StringComparison.Ordinal))
            {
                return false;
            }
            if (ttl.IndexOf("antigravity", StringComparison.OrdinalIgnoreCase) >= 0) return true;
            if (scheme == "https" && (ttl.Length == 0 || ttl.StartsWith("127.0.0.1", StringComparison.OrdinalIgnoreCase)))
            {
                return true;
            }
            return false;
        }

        public static async Task<List<CdpPageInfo>> ListPagesAsync(int port)
        {
            string url = string.Format("http://127.0.0.1:{0}/json/list", port);
            string json = await SharedHttp.GetStringAsync(url).ConfigureAwait(false);
            List<object> targets = MiniJson.ParseArray(json);
            List<CdpPageInfo> pages = new List<CdpPageInfo>();
            for (int i = 0; i < targets.Count; i++)
            {
                Dictionary<string, object> t = targets[i] as Dictionary<string, object>;
                if (t == null) continue;
                string type = GetStr(t, "type");
                string wsUrl = GetStr(t, "webSocketDebuggerUrl");
                string title = GetStr(t, "title") ?? "";
                string pageUrl = GetStr(t, "url") ?? "";
                if (IsEligibleTarget(type, wsUrl, title, pageUrl))
                {
                    CdpPageInfo info = new CdpPageInfo();
                    info.Id = GetStr(t, "id") ?? wsUrl;
                    info.Title = title;
                    info.Url = pageUrl;
                    info.WebSocketDebuggerUrl = wsUrl;
                    pages.Add(info);
                }
            }
            return pages;
        }

        private static readonly string[] CanonicalLangValues = new string[]{"auto","zh-CN","zh-TW","en","ja","ko","es","fr","de","tr","vi","pt-BR"};
        private static readonly string[] OnOffValues = new string[]{"on","off"};
        private static readonly string[] AutoOnOffValues = new string[]{"auto","on","off"};
        private static readonly string[] StrictOnBoolKeys = new string[]{"ignoreReducedMotion","sidebarCompact","codeLigatures","autoArchiveOnExit","prismDockPinned","telemetrySpeedCard"};
        private static readonly string[] NotOffBoolKeys = new string[]{"homeGlow","smoothCaret","contextMenu","showDownloadableContent","telemetryPassiveQuotaOnly","themeAutoUpdate"};
        private static readonly string[] BoolToOnOffKeys = new string[]{"telemetryModule","effortSliderModule","effortMemory","sidebarNavFold","projectPartitions","omniModule","sidebarStudio","autoUpdate","sidePanelVerticalTabs","customCss","promptEnhancer","contextGuard","storageGuard","hostPerf","composerDrafts","inlineDiff","strictInputFocus","batterySaver","codexFlow","sideStage","sideStageMiniPod","nativeSkin"};

        // Schema (88)
        private static readonly string[,] EnumSchemaSpecs = new string[,]
        {
            {"borealisHomePreset","terracotta","terracotta,porcelain,lilac_mint,deep_night"},
            {"language","auto","L"},{"lang","auto","L"},{"palette","obsidian","host,obsidian,warm,claude"},{"preAstraPalette","",",obsidian,warm,claude"},{"themeOverride","auto","auto,dark,light"},{"lightPreset","crystal","crystal,alabaster"},{"darkAuraStyle","prism","prism,neon"},
            {"motionLevel","ultra","off,subtle,standard,ultra"},{"performanceMode","balanced","balanced,performance,quality,auto,eco"},{"targetFps","180","60,120,180,native"},{"telemetryModule","auto","A"},{"telemetryQuotaMode","compact","compact,both"},{"telemetryVialMode","vial","vial,bar"},
            {"effortSliderModule","auto","A"},{"effortMemory","on","O"},{"periodicModelPicker","standard","standard,keyboard3d,off"},{"thoughtTranslate","off","off,machine,ai"},{"thoughtTrigger","preload","preload,expand"},
            {"homeLayout","studio","studio,classic,off"},{"homeMode","studio","studio,classic,off"},{"convRipple","off","off,subtle,medium,full"},{"ripple","on","O"},{"composer","on","O"},{"placeholderStyle","studio","studio,host"},{"promptStyle","studio","studio,host"},
            {"mascot","crab","crab,minis,quad,quad-minis,dual,off"},{"logoInk","accent","accent,foreground"},{"sidebar","on","O"},{"sidebarNavFold","off","off,on"},{"projectPartitions","off","O"},{"scrollBottomMotion","smooth","smooth,instant"},
            {"accentTone","follow","follow,cobalt,iris,amber,mono"},{"userBubbleStyle","classic","classic,prism,aura"},{"permissionIconTone","off","off,duotone"},{"cornerStyle","balanced","sharp,balanced,soft"},
            {"chatFont","default","default,system-sans,noto-sans,inter,harmony,custom"},{"uiFontSize","default","default,12px,14px,16px"},{"codeFont","default","default,jetbrains,cascadia,sfmono,custom"},{"ambientIntensity","100","0,35,70,100"},
            {"darkAura","subtle","subtle,balanced,vivid"},{"thoughtView","immersive","immersive,bilingual"},{"omniModule","on","O"},{"linkTarget","builtin","builtin,external"},{"sidebarStudio","off","O"},{"hostLocalization","auto","A"},
            {"autoUpdate","off","O"},{"updateChannel","stable","stable,beta"},{"sidePanelVerticalTabs","off","O"},{"customCss","off","O"},{"uiFont","default","default,system-sans,noto-sans,inter,harmony,custom"},
            {"terminalFont","default","default,jetbrains,cascadia,sfmono,nerd-mono,custom"},{"promptEnhancer","off","O"},{"contextGuard","off","O"},{"compactThreshold","80","off,75,80,85,90"},{"storageGuard","on","O"},{"hostPerf","on","O"},{"composerDrafts","off","O"},{"inlineDiff","on","O"},{"strictInputFocus","on","O"},{"batterySaver","off","O"},{"codexFlow","on","O"},{"sideStage","on","O"},{"sideStageMiniPod","off","O"},{"nativeSkin","on","O"}
        };
        private static readonly string[] BoolSchemaDefaultTrueKeys = new string[]{"homeRipple","homeGlow","composerRestyle","sidebarRestyle","smoothCaret","contextMenu","showDownloadableContent","themeAutoUpdate"};
        private static readonly string[] BoolSchemaDefaultFalseKeys = new string[]{"ignoreReducedMotion","sidebarCompact","codeLigatures","autoArchiveOnExit","prismDockPinned","telemetrySpeedCard","telemetryPassiveQuotaOnly"};
        private static readonly string[] StringSchemaKeys = new string[]{"chatFontCustom","codeFontCustom","themeId","hiddenDockTabs","uiFontCustom","terminalFontCustom","telemetryMetrics","telemetryCardOrder"};

        private static List<object> ExpandEnumSpec(string spec)
        {
            string[] items = spec == "L" ? CanonicalLangValues : (spec == "A" ? AutoOnOffValues : (spec == "O" ? OnOffValues : spec.Split(',')));
            List<object> list = new List<object>(items.Length);
            for (int i = 0; i < items.Length; i++) list.Add(items[i]);
            return list;
        }

        public static Dictionary<string, object> CreateDefaultConfig()
        {
            Dictionary<string, object> d = new Dictionary<string, object>(StringComparer.Ordinal);
            for (int i = 0; i < EnumSchemaSpecs.GetLength(0); i++) d[EnumSchemaSpecs[i, 0]] = EnumSchemaSpecs[i, 1];
            for (int i = 0; i < BoolSchemaDefaultTrueKeys.Length; i++) d[BoolSchemaDefaultTrueKeys[i]] = true;
            for (int i = 0; i < BoolSchemaDefaultFalseKeys.Length; i++) d[BoolSchemaDefaultFalseKeys[i]] = false;
            for (int i = 0; i < StringSchemaKeys.Length; i++) d[StringSchemaKeys[i]] = "";
            d["themeId"] = "classic";
            d["pollIntervalMs"] = 2500L;
            d["configVersion"] = 1L;
            return d;
        }
        public static Dictionary<string, object> CreateFreshInstallConfig()
        {
            Dictionary<string, object> d = CreateDefaultConfig();
            d["configVersion"] = 2L; d["compatSeeded"] = false; d["mascot"] = "off"; d["homeGlow"] = false; d["homeRipple"] = false; d["ripple"] = "off";
            d["convRipple"] = "off"; d["hiddenDockTabs"] = "wallpaper,mascot,ai";
            d["features"] = new Dictionary<string, object>(StringComparer.Ordinal) { { "wallpaper", false }, { "mascot", false }, { "ai", false } };
            return d;
        }

        public static Dictionary<string, object> CreateDefaultValidators()
        {
            Dictionary<string, object> v = new Dictionary<string, object>(StringComparer.Ordinal);
            for (int i = 0; i < EnumSchemaSpecs.GetLength(0); i++) v[EnumSchemaSpecs[i, 0]] = ExpandEnumSpec(EnumSchemaSpecs[i, 2]);
            for (int i = 0; i < BoolSchemaDefaultTrueKeys.Length; i++) v[BoolSchemaDefaultTrueKeys[i]] = "boolean";
            for (int i = 0; i < BoolSchemaDefaultFalseKeys.Length; i++) v[BoolSchemaDefaultFalseKeys[i]] = "boolean";
            for (int i = 0; i < StringSchemaKeys.Length; i++) v[StringSchemaKeys[i]] = "string";
            return v;
        }

        private static readonly Dictionary<string, object> BuiltinValidators = CreateDefaultValidators();

        public static string NormalizeMascotConfigValue(string raw)
        {
            if (raw == null) return null;
            if (raw == "dual") return "crab";
            if (raw == "off" || raw == "crab" || raw == "minis" || raw == "quad" || raw == "quad-minis") return raw;
            if (!raw.StartsWith("r:", StringComparison.Ordinal) || raw.Length <= 2) return null;
            string body = raw.Substring(2);
            bool minis = body.EndsWith("+m", StringComparison.Ordinal);
            if (minis) body = body.Substring(0, body.Length - 2);
            int[] counts = new int[4];
            bool[] seen = new bool[4];
            int rawTotal = 0;
            int total = 0;
            if (body.Length > 0)
            {
                string[] tokens = body.Split(',');
                for (int i = 0; i < tokens.Length; i++)
                {
                    string tok = tokens[i];
                    if (tok.Length != 2) return null;
                    int idx = tok[0] == 'c' ? 0 : (tok[0] == 'k' ? 1 : (tok[0] == 'd' ? 2 : (tok[0] == 'w' ? 3 : -1)));
                    int cnt = tok[1] - '0';
                    if (idx < 0 || seen[idx] || cnt < 0 || cnt > 4) return null;
                    seen[idx] = true;
                    rawTotal += cnt;
                    int clamped = cnt > 0 ? 1 : 0;
                    counts[idx] = clamped;
                    total += clamped;
                }
            }
            if (rawTotal > 6 || total > 4) return null;
            if (total == 0 && !minis) return "off";
            if (counts[0] == 1 && counts[1] == 1 && counts[2] == 0 && counts[3] == 0) return minis ? "minis" : "crab";
            if (counts[0] == 1 && counts[1] == 1 && counts[2] == 1 && counts[3] == 1) return minis ? "quad-minis" : "quad";
            char[] species = new char[] { 'c', 'k', 'd', 'w' };
            List<string> parts = new List<string>(4);
            for (int i = 0; i < 4; i++)
            {
                if (counts[i] > 0) parts.Add(species[i].ToString() + counts[i].ToString(CultureInfo.InvariantCulture));
            }
            return "r:" + string.Join(",", parts.ToArray()) + (minis ? "+m" : "");
        }

        public static bool TryGetSchemaInteger(object value, out long intVal)
        {
            intVal = 0L;
            if (value is int) { intVal = (int)value; return true; }
            if (value is long) { intVal = (long)value; return true; }
            if (value is short) { intVal = (short)value; return true; }
            if (value is byte) { intVal = (byte)value; return true; }
            if (value is double)
            {
                double d = (double)value;
                if (!double.IsNaN(d) && !double.IsInfinity(d) && Math.Truncate(d) == d && d >= -9007199254740991.0 && d <= 9007199254740991.0)
                {
                    intVal = (long)d;
                    return true;
                }
            }
            return false;
        }

        private static string SanitizeCustomFont(object v) {
            string s = v as string;
            if (s == null) return "";
            string c = s.Replace("\0", "").Replace("\r", "").Replace("\n", "");
            return c.Length > 160 ? c.Substring(0, 160) : c;
        }
        private static string NormalizeListStr(object v) {
            if (v is string) return SanitizeCustomFont(v);
            List<object> a = v as List<object>;
            if (a == null) return "";
            List<string> p = new List<string>(a.Count);
            foreach (object x in a) {
                if (x == null || (x is bool && !(bool)x) || (x is long && (long)x == 0L) || (x is int && (int)x == 0) || (x is double && (double)x == 0.0)) continue;
                string t = Convert.ToString(x, CultureInfo.InvariantCulture).Trim().ToLowerInvariant();
                if (t.Length > 0) p.Add(t);
            }
            return SanitizeCustomFont(string.Join(",", p.ToArray()));
        }
        public static bool IsValidThemeId(string s) {
            if (string.IsNullOrEmpty(s) || s.Length > 64) return false;
            for (int i = 0; i < s.Length; i++) {
                char c = s[i];
                bool an = (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
                if (i == 0 ? !an : (!an && c != '-')) return false;
            }
            return true;
        }
        public static string NormalizeHiddenDockTabs(object raw) {
            char[] bad = new char[] { '\0', '\r', '\n' };
            List<string> parts = new List<string>();
            if (raw is List<object>) {
                List<object> a = (List<object>)raw;
                if (a.Count > 16) return null;
                foreach (object x in a) {
                    string s = x as string;
                    if (s == null || s.Length > 64 || s.IndexOfAny(bad) >= 0) return null;
                    parts.Add(s);
                }
            } else if (raw is string) {
                string s = (string)raw;
                if (s.Length > 64 || s.IndexOfAny(bad) >= 0) return null;
                string t = s.Trim();
                if (t.Length == 0) return "";
                parts.AddRange(t.Split(','));
            } else return null;
            if (parts.Count == 0) return "";
            string[] order = new string[] { "wallpaper", "mascot", "ai" };
            bool[] seen = new bool[3];
            foreach (string p in parts) {
                int idx = Array.IndexOf(order, p.Trim());
                if (idx < 0) return null;
                seen[idx] = true;
            }
            List<string> o = new List<string>(3);
            for (int i = 0; i < 3; i++) if (seen[i]) o.Add(order[i]);
            return string.Join(",", o.ToArray());
        }

        private static bool TryNormalizeFeaturesValue(object value, out Dictionary<string, object> normalized) {
            normalized = null;
            Dictionary<string, object> src = value as Dictionary<string, object>;
            if (src == null) return false;
            Dictionary<string, object> dst = new Dictionary<string, object>(StringComparer.Ordinal);
            foreach (KeyValuePair<string, object> kv in src) {
                if (kv.Key == "__proto__" || kv.Key == "constructor" || kv.Key == "prototype") return false;
                if (kv.Key == "wallpaper") {
                    if (kv.Value is bool) dst["wallpaper"] = kv.Value;
                    else {
                        string ws = kv.Value as string;
                        if (ws == "on" || ws == "true") dst["wallpaper"] = true;
                        else if (ws == "off" || ws == "false") dst["wallpaper"] = false;
                        else return false;
                    }
                } else if (kv.Key == "dockWidthPx") {
                    long dw;
                    if (!TryGetSchemaInteger(kv.Value, out dw) || dw < 380L || dw > 560L) return false;
                    dst["dockWidthPx"] = dw;
                } else if (kv.Value is bool) {
                    dst[kv.Key] = kv.Value;
                } else return false;
            }
            normalized = dst;
            return true;
        }

        private static bool ToBoolOnOff(object v)
        {
            if (v is bool) return (bool)v;
            string s = v as string;
            return s != null && !string.Equals(s, "off", StringComparison.OrdinalIgnoreCase) && !string.Equals(s, "false", StringComparison.OrdinalIgnoreCase);
        }

        private static bool ToStrictOnBool(object v)
        {
            if (v is bool) return (bool)v;
            string s = v as string;
            return s != null && (string.Equals(s, "on", StringComparison.OrdinalIgnoreCase) || string.Equals(s, "true", StringComparison.OrdinalIgnoreCase));
        }

        public static Dictionary<string, object> ReconcileConfigAliases(Dictionary<string, object> raw) {
            var res = raw != null ? new Dictionary<string, object>(raw, StringComparer.Ordinal) : new Dictionary<string, object>(StringComparer.Ordinal);
            object o;
            if (res.TryGetValue("features", out o) && o is Dictionary<string, object>) {
                var fc = new Dictionary<string, object>((Dictionary<string, object>)o, StringComparer.Ordinal);
                object wp;
                if (fc.TryGetValue("wallpaper", out wp) && wp is string) {
                    string ws = ((string)wp).Trim().ToLowerInvariant();
                    if (ws == "on" || ws == "true") fc["wallpaper"] = true;
                    else if (ws == "off" || ws == "false") fc["wallpaper"] = false;
                }
                res["features"] = fc;
            }
            if (res.ContainsKey("language")) res["lang"] = res["language"]; else if (res.ContainsKey("lang")) res["language"] = res["lang"];
            if (res.TryGetValue("language", out o) && o is string) {
                string ll = ((string)o).Trim().ToLowerInvariant().Replace('_', '-');
                if (ll == "yue" || ll.StartsWith("yue-", StringComparison.Ordinal) || ll == "zh-yue" || ll.IndexOf("cantonese", StringComparison.Ordinal) >= 0) { res["language"] = "zh-CN"; res["lang"] = "zh-CN"; }
            }
            if (res.ContainsKey("homeLayout")) res["homeMode"] = res["homeLayout"]; else if (res.ContainsKey("homeMode")) res["homeLayout"] = res["homeMode"];
            foreach (string[] bp in new[]{new[]{"homeRipple","ripple"},new[]{"composerRestyle","composer"},new[]{"sidebarRestyle","sidebar"}}) {
                if (res.ContainsKey(bp[0]) || res.ContainsKey(bp[1])) { bool on = ToBoolOnOff(res.ContainsKey(bp[0]) ? res[bp[0]] : res[bp[1]]); res[bp[0]] = on; res[bp[1]] = on ? "on" : "off"; }
            }
            if (res.ContainsKey("placeholderStyle")) res["promptStyle"] = res["placeholderStyle"]; else if (res.ContainsKey("promptStyle")) res["placeholderStyle"] = res["promptStyle"];
            if (res.TryGetValue("convRipple", out o)) {
                if (o is bool) res["convRipple"] = (bool)o ? "medium" : "off";
                else if (o is string) { string lc = ((string)o).Trim().ToLowerInvariant(); if (lc == "on" || lc == "true") res["convRipple"] = "medium"; else if (lc == "off" || lc == "false") res["convRipple"] = "off"; else if (lc == "subtle" || lc == "medium" || lc == "full") res["convRipple"] = lc; }
            }
            if (res.TryGetValue("periodicModelPicker", out o)) {
                if (o is bool) res["periodicModelPicker"] = (bool)o ? "standard" : "off";
                else if (o is string) { string lp = ((string)o).Trim().ToLowerInvariant(); if (lp == "on" || lp == "true" || lp == "2d" || lp == "lowpower" || lp == "standard") res["periodicModelPicker"] = "standard"; else if (lp == "3d" || lp == "keyboard3d") res["periodicModelPicker"] = "keyboard3d"; else if (lp == "off" || lp == "false") res["periodicModelPicker"] = "off"; }
            }
            for (int i = 0; i < StrictOnBoolKeys.Length; i++) if (res.TryGetValue(StrictOnBoolKeys[i], out o) && (o is bool || o is string)) res[StrictOnBoolKeys[i]] = ToStrictOnBool(o);
            for (int i = 0; i < NotOffBoolKeys.Length; i++) if (res.TryGetValue(NotOffBoolKeys[i], out o) && (o is bool || o is string)) res[NotOffBoolKeys[i]] = ToBoolOnOff(o);
            for (int i = 0; i < BoolToOnOffKeys.Length; i++) if (res.TryGetValue(BoolToOnOffKeys[i], out o) && o is bool) res[BoolToOnOffKeys[i]] = (bool)o ? "on" : "off";
            foreach (string pk in new[]{"palette","preAstraPalette"}) if (res.TryGetValue(pk, out o) && string.Equals(o as string, "claude", StringComparison.Ordinal)) res[pk] = "warm";
            if (res.TryGetValue("performanceMode", out o) && o is string) { string ps = (string)o; if (ps == "auto") res["performanceMode"] = "balanced"; else if (ps == "eco") res["performanceMode"] = "performance"; }
            if (res.TryGetValue("mascot", out o) && o is string) {
                string ms = (string)o;
                if (string.Equals(ms, "dual", StringComparison.Ordinal)) res["mascot"] = "crab";
                else { string nm = NormalizeMascotConfigValue(ms); if (nm != null) res["mascot"] = nm; }
            }
            foreach (string fk in new[]{"chatFontCustom","codeFontCustom","uiFontCustom","terminalFontCustom"}) if (res.ContainsKey(fk)) res[fk] = SanitizeCustomFont(res[fk]);
            foreach (string lk in new[]{"telemetryMetrics","telemetryCardOrder"}) if (res.ContainsKey(lk)) res[lk] = NormalizeListStr(res[lk]);
            string nt; if (res.TryGetValue("hiddenDockTabs", out o) && (nt = NormalizeHiddenDockTabs(o)) != null) res["hiddenDockTabs"] = nt;
            long iv;
            if (res.TryGetValue("pollIntervalMs", out o) && TryGetSchemaInteger(o, out iv)) res["pollIntervalMs"] = iv;
            if (res.TryGetValue("configVersion", out o) && TryGetSchemaInteger(o, out iv)) res["configVersion"] = iv;
            return res;
        }

        public static Dictionary<string, object> ReadConfig(string baseDir, PluginManifest manifest)
        {
            string cfgPath = Path.Combine(baseDir, "config.json");
            if (!File.Exists(cfgPath)) return CreateFreshInstallConfig();
            Dictionary<string, object> cfg = CreateDefaultConfig();
            if (manifest != null && manifest.DefaultConfig != null)
            {
                foreach (KeyValuePair<string, object> kv in manifest.DefaultConfig)
                {
                    if (kv.Value != null) cfg[kv.Key] = kv.Value;
                }
            }
            try
            {
                if (File.Exists(cfgPath))
                {
                    Dictionary<string, object> userCfg = ReconcileConfigAliases(MiniJson.ParseObject(File.ReadAllText(cfgPath, Encoding.UTF8)));
                    object hrVal;
                    if (!userCfg.ContainsKey("homeGlow") && userCfg.TryGetValue("homeRipple", out hrVal) && hrVal is bool && !(bool)hrVal)
                    {
                        userCfg["homeGlow"] = false;
                    }
                    foreach (KeyValuePair<string, object> kv in userCfg)
                    {
                        if (kv.Value == null) continue;
                        if (kv.Key == "pollIntervalMs")
                        {
                            long iv;
                            if (TryGetSchemaInteger(kv.Value, out iv) && iv >= 500L && iv <= 60000L) cfg[kv.Key] = iv;
                            continue;
                        }
                        if (kv.Key == "configVersion") { long iv; if (TryGetSchemaInteger(kv.Value, out iv) && iv >= 1L && iv <= 10L) cfg[kv.Key] = iv; continue; }
                        if (kv.Key == "autoPromptCdpRelaunch" || kv.Key == "autoRelaunchOnBareLaunch")
                        {
                            if (kv.Value is bool) cfg[kv.Key] = kv.Value;
                            continue;
                        }
                        if (kv.Key == "compatSeeded") { if (kv.Value is bool) cfg[kv.Key] = kv.Value; continue; }
                        if (kv.Key == "features")
                        {
                            Dictionary<string, object> normFeat;
                            if (TryNormalizeFeaturesValue(kv.Value, out normFeat)) cfg["features"] = normFeat;
                            continue;
                        }
                        bool isKnown = BuiltinValidators.ContainsKey(kv.Key) || (manifest != null && manifest.Validators != null && manifest.Validators.ContainsKey(kv.Key));
                        if (!isKnown || ValidateConfigEntry(manifest, kv.Key, kv.Value))
                        {
                            cfg[kv.Key] = kv.Value;
                        }
                    }
                }
            }
            catch { }
            return ReconcileConfigAliases(cfg);
        }

        public static int ResolvePerfModeAutoTag(string baseDir)
        {
            try
            {
                string cfgPath = Path.Combine(baseDir, "config.json");
                if (!File.Exists(cfgPath)) return 1;
                Dictionary<string, object> raw = MiniJson.ParseObject(File.ReadAllText(cfgPath, Encoding.UTF8));
                object pmObj;
                if (raw == null || !raw.TryGetValue("performanceMode", out pmObj) || !(pmObj is string)) return 1;
                string norm = ((string)pmObj).Trim().ToLowerInvariant();
                if (norm == "performance" || norm == "eco" || norm == "balanced" || norm == "quality") return 0;
                return norm == "auto" ? 2 : 1;
            }
            catch { return 1; }
        }

        public static bool ValidateConfigEntry(PluginManifest manifest, string key, object value) {
            if (string.IsNullOrEmpty(key)) return false;
            if (key == "features") { Dictionary<string, object> normFeat; return TryNormalizeFeaturesValue(value, out normFeat); }
            if (key == "mascot") return value is string && NormalizeMascotConfigValue((string)value) != null;
            if (key == "themeId") return value is string && IsValidThemeId((string)value);
            if (key == "hiddenDockTabs") return NormalizeHiddenDockTabs(value) != null;
            if (key == "pollIntervalMs") { long iv; return TryGetSchemaInteger(value, out iv) && iv >= 500L && iv <= 60000L; }
            if (key == "configVersion") { long iv; return TryGetSchemaInteger(value, out iv) && iv >= 1L && iv <= 10L; }
            if (key == "autoPromptCdpRelaunch" || key == "autoRelaunchOnBareLaunch") return value is bool;
            if (key == "compatSeeded") return value is bool;
            object rule = null;
            if ((manifest == null || manifest.Validators == null || !manifest.Validators.TryGetValue(key, out rule)) && !BuiltinValidators.TryGetValue(key, out rule)) return false;
            string ruleStr = rule as string;
            if (ruleStr == "boolean") {
                if (!(value is bool)) { string sv = value as string; if (sv != "on" && sv != "off") return false; }
                return true;
            }
            if (ruleStr == "string") {
                string sv = value as string;
                return sv != null && sv.Length <= 160 && sv.IndexOfAny(new char[] { '\0', '\r', '\n' }) < 0;
            }
            if (rule is List<object>) {
                string strVal = value as string;
                if (strVal == null) return false;
                foreach (object item in (List<object>)rule) if (string.Equals(item as string, strVal, StringComparison.Ordinal)) return true;
            }
            return false;
        }

        private const uint IO_REPARSE_TAG_MOUNT_POINT = 0xA0000003u;
        private const uint IO_REPARSE_TAG_SYMLINK = 0xA000000Cu;
        private const uint IO_REPARSE_TAG_LX_SYMLINK = 0xA000001Du;
        private const uint IO_REPARSE_TAG_WOF = 0x80000017u;
        private const uint IO_REPARSE_TAG_DEDUP = 0x80000013u;
        private const uint IO_REPARSE_TAG_ONEDRIVE = 0x80000021u;
        private const uint IO_REPARSE_TAG_CLOUD_BASE = 0x9000001Au;
        private const uint IO_REPARSE_TAG_CLOUD_MASK = 0xFFFF0FFFu;
        private const int ERROR_FILE_NOT_FOUND = 2;
        private const int ERROR_PATH_NOT_FOUND = 3;
        private static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);
        private static int _atomicWriteSeq = 0;

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct WIN32_FIND_DATAW
        {
            public uint dwFileAttributes;
            public System.Runtime.InteropServices.ComTypes.FILETIME ftCreationTime;
            public System.Runtime.InteropServices.ComTypes.FILETIME ftLastAccessTime;
            public System.Runtime.InteropServices.ComTypes.FILETIME ftLastWriteTime;
            public uint nFileSizeHigh;
            public uint nFileSizeLow;
            public uint dwReserved0;
            public uint dwReserved1;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
            public string cFileName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 14)]
            public string cAlternateFileName;
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr FindFirstFileW(string lpFileName, out WIN32_FIND_DATAW lpFindFileData);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool FindClose(IntPtr hFindFile);

        // 放行 WOF/OneDrive/Dedup 非重定向标签，其余 Fail-Closed
        public static bool IsSafeNonRedirectReparseTag(uint tag)
        {
            if (tag == IO_REPARSE_TAG_WOF ||
                tag == IO_REPARSE_TAG_DEDUP ||
                tag == IO_REPARSE_TAG_ONEDRIVE)
            {
                return true;
            }
            if ((tag & IO_REPARSE_TAG_CLOUD_MASK) == IO_REPARSE_TAG_CLOUD_BASE)
            {
                return true;
            }
            return false;
        }

        public static string DescribeReparseTag(uint tag)
        {
            if (tag == IO_REPARSE_TAG_SYMLINK) return "Symlink (0xA000000C)";
            if (tag == IO_REPARSE_TAG_MOUNT_POINT) return "Junction/MountPoint (0xA0000003)";
            if (tag == IO_REPARSE_TAG_LX_SYMLINK) return "WSL Symlink (0xA000001D)";
            if (tag == IO_REPARSE_TAG_WOF) return "WOF CompactOS (0x80000017)";
            if (tag == IO_REPARSE_TAG_DEDUP) return "NTFS Dedup (0x80000013)";
            if (tag == IO_REPARSE_TAG_ONEDRIVE || (tag & IO_REPARSE_TAG_CLOUD_MASK) == IO_REPARSE_TAG_CLOUD_BASE)
            {
                return string.Format("Cloud/OneDrive (0x{0:X8})", tag);
            }
            if (tag == 0u) return "Unknown ReparsePoint";
            return string.Format("ReparsePoint (0x{0:X8})", tag);
        }

        private static bool TryBuildFindFirstQuery(string path, out string query, out bool isDriveRoot)
        {
            query = null;
            isDriveRoot = false;
            if (string.IsNullOrEmpty(path)) return false;

            bool hasExtendedPrefix = path.StartsWith(@"\\?\", StringComparison.Ordinal);
            string wildcardCheckSlice = hasExtendedPrefix ? path.Substring(4) : path;
            if (wildcardCheckSlice.IndexOf('*') >= 0 || wildcardCheckSlice.IndexOf('?') >= 0)
            {
                return false;
            }

            string normalized = hasExtendedPrefix ? path : path.Replace('/', '\\');
            if (!hasExtendedPrefix &&
                (normalized.EndsWith(@"\.", StringComparison.Ordinal) ||
                 normalized.EndsWith(@"\..", StringComparison.Ordinal) ||
                 normalized == "." ||
                 normalized == ".."))
            {
                normalized = Path.GetFullPath(normalized);
            }

            string trimmed = normalized.TrimEnd('\\');
            if (string.IsNullOrEmpty(trimmed))
            {
                return false;
            }

            if (hasExtendedPrefix)
            {
                if (trimmed.Length == 6 && char.IsLetter(trimmed[4]) && trimmed[5] == ':')
                {
                    isDriveRoot = true;
                    return true;
                }
                query = trimmed;
                return true;
            }

            if (trimmed.Length == 2 && char.IsLetter(trimmed[0]) && trimmed[1] == ':')
            {
                isDriveRoot = true;
                return true;
            }

            if (trimmed.Length >= 248)
            {
                string abs = trimmed;
                bool isUnc = abs.StartsWith(@"\\", StringComparison.Ordinal) && !abs.StartsWith(@"\\.\", StringComparison.Ordinal);
                bool isDriveAbs = abs.Length >= 3 && char.IsLetter(abs[0]) && abs[1] == ':' && abs[2] == '\\';
                if (!isUnc && !isDriveAbs)
                {
                    abs = Path.GetFullPath(abs).TrimEnd('\\');
                    isUnc = abs.StartsWith(@"\\", StringComparison.Ordinal) && !abs.StartsWith(@"\\.\", StringComparison.Ordinal);
                }
                if (abs.Length == 2 && char.IsLetter(abs[0]) && abs[1] == ':')
                {
                    isDriveRoot = true;
                    return true;
                }
                query = isUnc ? (@"\\?\UNC\" + abs.Substring(2)) : (@"\\?\" + abs);
                return true;
            }

            query = trimmed;
            return true;
        }

        public static bool TryGetReparseTag(string path, out uint reparseTag)
        {
            reparseTag = 0u;
            if (string.IsNullOrEmpty(path)) return false;
            try
            {
                string query;
                bool isDriveRoot;
                if (!TryBuildFindFirstQuery(path, out query, out isDriveRoot) || isDriveRoot)
                {
                    return false;
                }
                WIN32_FIND_DATAW data;
                IntPtr handle = FindFirstFileW(query, out data);
                if (handle == INVALID_HANDLE_VALUE)
                {
                    return false;
                }
                try
                {
                    if ((data.dwFileAttributes & (uint)FileAttributes.ReparsePoint) != 0u)
                    {
                        reparseTag = data.dwReserved0;
                        return true;
                    }
                    return false;
                }
                finally
                {
                    FindClose(handle);
                }
            }
            catch
            {
                return false;
            }
        }

        public static bool IsUnsafeReparsePoint(string path)
        {
            uint tag;
            return IsUnsafeReparsePoint(path, out tag);
        }

        // FindFirstFileW 判定不安全重解析点（非 NotFound 错误一律 Fail-Closed）
        public static bool IsUnsafeReparsePoint(string path, out uint reparseTag)
        {
            reparseTag = 0u;
            if (string.IsNullOrEmpty(path)) return false;
            try
            {
                string query;
                bool isDriveRoot;
                if (!TryBuildFindFirstQuery(path, out query, out isDriveRoot))
                {
                    return true;
                }
                if (isDriveRoot)
                {
                    return false;
                }
                WIN32_FIND_DATAW data;
                IntPtr handle = FindFirstFileW(query, out data);
                if (handle == INVALID_HANDLE_VALUE)
                {
                    int err = Marshal.GetLastWin32Error();
                    if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND)
                    {
                        return false;
                    }
                    return true;
                }
                try
                {
                    if ((data.dwFileAttributes & (uint)FileAttributes.ReparsePoint) == 0u)
                    {
                        return false;
                    }
                    reparseTag = data.dwReserved0;
                    return !IsSafeNonRedirectReparseTag(reparseTag);
                }
                finally
                {
                    FindClose(handle);
                }
            }
            catch
            {
                return true;
            }
        }

        private static string NormalizeChainPath(string rawPath)
        {
            if (string.IsNullOrEmpty(rawPath)) return "";
            string full = Path.GetFullPath(rawPath);
            string root = Path.GetPathRoot(full);
            if (!string.IsNullOrEmpty(root) &&
                string.Equals(full.TrimEnd('\\', '/'), root.TrimEnd('\\', '/'), StringComparison.OrdinalIgnoreCase))
            {
                return root;
            }
            return full.TrimEnd('\\', '/');
        }

        // 检查目录祖先链不安全重解析点（异常 Fail-Closed）
        public static bool HasUnsafeReparsePointInChain(string dirPath, out string unsafePath, out uint reparseTag)
        {
            unsafePath = dirPath ?? "";
            reparseTag = 0u;
            if (string.IsNullOrEmpty(dirPath)) return false;
            try
            {
                string probeQuery;
                bool probeIsRoot;
                if (!TryBuildFindFirstQuery(dirPath, out probeQuery, out probeIsRoot))
                {
                    unsafePath = dirPath;
                    return true;
                }
                string cur = NormalizeChainPath(dirPath);
                if (string.IsNullOrEmpty(cur)) return true;

                string stopRoot = null;
                string userHome = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                if (string.IsNullOrEmpty(userHome)) userHome = Environment.GetEnvironmentVariable("USERPROFILE");
                if (!string.IsNullOrEmpty(userHome))
                {
                    string defaultGemini = NormalizeChainPath(Path.Combine(userHome, ".gemini"));
                    string defaultGeminiPrefix = defaultGemini.TrimEnd('\\', '/') + Path.DirectorySeparatorChar;
                    if (string.Equals(cur, defaultGemini, StringComparison.OrdinalIgnoreCase) ||
                        cur.StartsWith(defaultGeminiPrefix, StringComparison.OrdinalIgnoreCase))
                    {
                        stopRoot = defaultGemini;
                    }
                }
                if (string.IsNullOrEmpty(stopRoot))
                {
                    string scan = cur;
                    for (int depth = 0; depth < 64 && !string.IsNullOrEmpty(scan); depth++)
                    {
                        if (string.Equals(Path.GetFileName(scan), ".gemini", StringComparison.OrdinalIgnoreCase))
                        {
                            stopRoot = scan;
                            break;
                        }
                        string up = Path.GetDirectoryName(scan);
                        if (string.IsNullOrEmpty(up) || string.Equals(up, scan, StringComparison.OrdinalIgnoreCase)) break;
                        scan = NormalizeChainPath(up);
                    }
                }
                if (string.IsNullOrEmpty(stopRoot))
                {
                    stopRoot = cur;
                }

                string walk = cur;
                bool reachedStop = false;
                for (int step = 0; step < 64 && !string.IsNullOrEmpty(walk); step++)
                {
                    uint tag;
                    if (IsUnsafeReparsePoint(walk, out tag))
                    {
                        unsafePath = walk;
                        reparseTag = tag;
                        return true;
                    }
                    if (string.Equals(walk, stopRoot, StringComparison.OrdinalIgnoreCase))
                    {
                        reachedStop = true;
                        break;
                    }
                    string parent = Path.GetDirectoryName(walk);
                    if (string.IsNullOrEmpty(parent) || string.Equals(parent, walk, StringComparison.OrdinalIgnoreCase))
                    {
                        break;
                    }
                    walk = NormalizeChainPath(parent);
                }
                if (!reachedStop)
                {
                    unsafePath = dirPath;
                    return true;
                }
                return false;
            }
            catch
            {
                unsafePath = dirPath;
                reparseTag = 0u;
                return true;
            }
        }

        public static void ClearReadOnlyAndHiddenAttributes(string path)
        {
            if (string.IsNullOrEmpty(path)) return;
            try
            {
                if (IsUnsafeReparsePoint(path)) return;
                if (!File.Exists(path) && !Directory.Exists(path)) return;
                FileAttributes attrs = File.GetAttributes(path);
                FileAttributes toStrip = FileAttributes.ReadOnly | FileAttributes.Hidden | FileAttributes.System;
                if ((attrs & toStrip) != 0)
                {
                    FileAttributes next = attrs & ~toStrip;
                    File.SetAttributes(path, next == 0 ? FileAttributes.Normal : next);
                }
            }
            catch { }
        }

        private static void AssertSafeJsonWriteTarget(string parentDir, string cfgPath, bool isFallback)
        {
            if (!string.IsNullOrEmpty(parentDir))
            {
                string badDir;
                uint badTag;
                if (HasUnsafeReparsePointInChain(parentDir, out badDir, out badTag))
                {
                    throw new InvalidOperationException(InstallerI18n.TrFormat(
                        isFallback ? "目标目录链路包含符号链接或重解析点 [{0}]，已拒绝回退写入: {1}" : "目标目录链路包含符号链接或重解析点 [{0}]，已拒绝写入: {1}",
                        isFallback ? "Target directory chain contains a symbolic link or reparse point [{0}]; fallback write refused: {1}" : "Target directory chain contains a symbolic link or reparse point [{0}]; write refused: {1}",
                        DescribeReparseTag(badTag),
                        badDir
                    ));
                }
            }
            if (IsUnsafeReparsePoint(cfgPath))
            {
                throw new InvalidOperationException(InstallerI18n.TrFormat(
                    isFallback ? "目标文件为符号链接或重解析点，已拒绝回退覆盖: {0}" : "目标文件为符号链接或重解析点，已拒绝覆盖: {0}",
                    isFallback ? "Target file is a symbolic link or reparse point; fallback overwrite refused: {0}" : "Target file is a symbolic link or reparse point; overwrite refused: {0}",
                    cfgPath
                ));
            }
        }

        private static void AtomicWriteJson(string cfgPath, Dictionary<string, object> next)
        {
            if (string.IsNullOrEmpty(cfgPath)) return;
            string parentDir = Path.GetDirectoryName(cfgPath);
            AssertSafeJsonWriteTarget(parentDir, cfgPath, false);
            int seq = Interlocked.Increment(ref _atomicWriteSeq);
            string tmpPath = cfgPath + ".tmp." + Process.GetCurrentProcess().Id + "." + seq;
            string content = MiniJson.Stringify(next, true) + "\n";
            byte[] utf8Bytes = new UTF8Encoding(false).GetBytes(content);
            int[] backoffs = new int[] { 50, 100, 200, 350 };
            Exception lastErr = null;
            for (int attempt = 0; attempt <= backoffs.Length; attempt++)
            {
                try
                {
                    AssertSafeJsonWriteTarget(parentDir, cfgPath, false);
                    if (IsUnsafeReparsePoint(tmpPath))
                    {
                        throw new InvalidOperationException(InstallerI18n.TrFormat(
                            "临时文件为符号链接或重解析点，已拒绝写入: {0}",
                            "Temporary file is a symbolic link or reparse point; write refused: {0}",
                            tmpPath
                        ));
                    }
                    if (File.Exists(tmpPath)) File.Delete(tmpPath);
                    using (FileStream tmpFs = new FileStream(tmpPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    {
                        tmpFs.Write(utf8Bytes, 0, utf8Bytes.Length);
                    }
                    if (File.Exists(cfgPath))
                    {
                        ClearReadOnlyAndHiddenAttributes(cfgPath);
                        try
                        {
                            AtomicReplaceFile(tmpPath, cfgPath);
                        }
                        catch (Exception replaceEx)
                        {
                            if ((!(replaceEx is IOException) && !(replaceEx is UnauthorizedAccessException)) || attempt < backoffs.Length) throw;
                            AssertSafeJsonWriteTarget(parentDir, cfgPath, true);
                            ClearReadOnlyAndHiddenAttributes(cfgPath);
                            using (FileStream fs = new FileStream(cfgPath, FileMode.Create, FileAccess.Write, FileShare.ReadWrite))
                            {
                                fs.Write(utf8Bytes, 0, utf8Bytes.Length);
                            }
                            try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                        }
                    }
                    else
                    {
                        AssertSafeJsonWriteTarget(null, cfgPath, false);
                        File.Move(tmpPath, cfgPath);
                    }
                    return;
                }
                catch (IOException ioEx)
                {
                    lastErr = ioEx;
                    try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                    if (attempt < backoffs.Length) Thread.Sleep(backoffs[attempt]);
                }
                catch (UnauthorizedAccessException uaEx)
                {
                    lastErr = uaEx;
                    try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                    if (attempt < backoffs.Length) Thread.Sleep(backoffs[attempt]);
                }
                catch
                {
                    try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                    throw;
                }
            }
            if (lastErr != null) throw lastErr;
        }

        public static bool UpdateConfigBatch(string baseDir, PluginManifest manifest, Dictionary<string, object> entries)
        {
            if (entries == null || entries.Count == 0) return false;
            var validPatch = new Dictionary<string, object>(StringComparer.Ordinal);
            foreach (var kv in entries)
            {
                if (ValidateConfigEntry(manifest, kv.Key, kv.Value)) validPatch[kv.Key] = kv.Value;
            }
            if (validPatch.Count == 0) return false;
            var reconciledPatch = ReconcileConfigAliases(validPatch);
            var next = ReadConfig(baseDir, manifest);
            object sv, cv;
            if (reconciledPatch.TryGetValue("compatSeeded", out sv) && sv is bool && (bool)sv && !(next.TryGetValue("compatSeeded", out cv) && cv is bool && !(bool)cv)) return true;
            foreach (var kv in reconciledPatch) next[kv.Key] = kv.Value;
            next = ReconcileConfigAliases(next);
            AtomicWriteJson(Path.Combine(baseDir, "config.json"), next);
            return true;
        }

        public static bool UpdateConfigSetting(string baseDir, PluginManifest manifest, string key, object value)
        {
            Dictionary<string, object> single = new Dictionary<string, object>(StringComparer.Ordinal);
            single[key] = value;
            return UpdateConfigBatch(baseDir, manifest, single);
        }

        public static string GetDefaultNativePluginDir()
        {
            string envOverride = Environment.GetEnvironmentVariable("AG_PRISM_PLUGIN_DIR");
            if (!string.IsNullOrEmpty(envOverride) && !string.IsNullOrEmpty(envOverride.Trim()))
            {
                return Path.GetFullPath(envOverride.Trim()).TrimEnd('\\', '/');
            }
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (string.IsNullOrEmpty(home))
            {
                home = Environment.GetEnvironmentVariable("USERPROFILE");
            }
            if (string.IsNullOrEmpty(home))
            {
                string hd = Environment.GetEnvironmentVariable("HOMEDRIVE");
                string hp = Environment.GetEnvironmentVariable("HOMEPATH");
                if (!string.IsNullOrEmpty(hd) && !string.IsNullOrEmpty(hp))
                {
                    home = hd + hp;
                }
            }
            return Path.Combine(home ?? "", ".gemini", "config", "plugins", "obsidian-prism");
        }

        public static int? ReadNativeDaemonPid(string pluginDir)
        {
            if (string.IsNullOrEmpty(pluginDir)) return null;
            try
            {
                string pidPath = Path.Combine(pluginDir, ".daemon.pid");
                if (!File.Exists(pidPath)) return null;
                string raw = File.ReadAllText(pidPath, Encoding.UTF8).Trim();
                if (string.IsNullOrEmpty(raw)) return null;
                int plainPid;
                if (int.TryParse(raw, out plainPid) && plainPid > 0) return plainPid;
                if (raw.StartsWith("{", StringComparison.Ordinal))
                {
                    Dictionary<string, object> obj = MiniJson.ParseObject(raw);
                    object pidVal;
                    if (obj != null && obj.TryGetValue("pid", out pidVal) && pidVal != null)
                    {
                        int parsed = Convert.ToInt32(pidVal);
                        if (parsed > 0) return parsed;
                    }
                }
            }
            catch { }
            return null;
        }

        private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
        private const int ProcessCommandLineInformation = 60;
        private const int ERROR_ACCESS_DENIED = 5;
        private const int ERROR_INVALID_PARAMETER = 87;
        private const int STATUS_ACCESS_DENIED = unchecked((int)0xC0000022);
        private const int STATUS_PRIVILEGE_NOT_HELD = unchecked((int)0xC0000061);
        private const int STATUS_PROCESS_IS_TERMINATING = unchecked((int)0xC000010A);

        [StructLayout(LayoutKind.Sequential)]
        private struct UNICODE_STRING
        {
            public ushort Length;
            public ushort MaximumLength;
            public IntPtr Buffer;
        }

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, int dwProcessId);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);

        private const uint MOVEFILE_REPLACE_EXISTING = 0x00000001;

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool MoveFileExW(string lpExistingFileName, string lpNewFileName, uint dwFlags);

        public static void AtomicReplaceFile(string sourceTempPath, string destPath)
        {
            if (string.IsNullOrEmpty(sourceTempPath) || string.IsNullOrEmpty(destPath))
            {
                throw new ArgumentException("Source or destination path is empty");
            }
            if (!MoveFileExW(sourceTempPath, destPath, MOVEFILE_REPLACE_EXISTING))
            {
                int err = Marshal.GetLastWin32Error();
                if (err == ERROR_ACCESS_DENIED)
                {
                    throw new UnauthorizedAccessException("Access denied replacing file (Win32 error 5): " + destPath);
                }
                throw new IOException(
                    "Failed to atomically replace file (Win32 error " + err + "): " + destPath,
                    Marshal.GetHRForLastWin32Error()
                );
            }
        }

        [DllImport("ntdll.dll")]
        private static extern int NtQueryInformationProcess(
            IntPtr processHandle,
            int processInformationClass,
            IntPtr processInformation,
            int processInformationLength,
            out int returnLength
        );

        private static readonly object _daemonCacheLock = new object();
        private static int _verifiedDaemonPid = 0;
        private static long _verifiedStartTicks = 0L;

        public static string QueryProcessCommandLineFast(int pid, out bool accessDenied)
        {
            bool notFound;
            return QueryProcessCommandLineFast(pid, out accessDenied, out notFound);
        }

        private static string QueryProcessCommandLineFast(int pid, out bool accessDenied, out bool notFound)
        {
            accessDenied = false;
            notFound = false;
            if (pid <= 0)
            {
                notFound = true;
                return "";
            }
            IntPtr hProc = IntPtr.Zero;
            IntPtr buf = IntPtr.Zero;
            try
            {
                hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
                if (hProc == IntPtr.Zero)
                {
                    int lastErr = Marshal.GetLastWin32Error();
                    if (lastErr == ERROR_ACCESS_DENIED)
                    {
                        accessDenied = true;
                    }
                    else if (lastErr == ERROR_INVALID_PARAMETER)
                    {
                        notFound = true;
                    }
                    return "";
                }
                int allocSize = 2048;
                buf = Marshal.AllocHGlobal(allocSize);
                int reqLen = 0;
                int status = NtQueryInformationProcess(hProc, ProcessCommandLineInformation, buf, allocSize, out reqLen);
                if (status != 0 && reqLen > allocSize && reqLen <= 262144)
                {
                    Marshal.FreeHGlobal(buf);
                    allocSize = reqLen + 64;
                    buf = Marshal.AllocHGlobal(allocSize);
                    status = NtQueryInformationProcess(hProc, ProcessCommandLineInformation, buf, allocSize, out reqLen);
                }
                if (status == 0)
                {
                    UNICODE_STRING us = (UNICODE_STRING)Marshal.PtrToStructure(buf, typeof(UNICODE_STRING));
                    if (us.Buffer != IntPtr.Zero && us.Length > 0 && (us.Length % 2) == 0)
                    {
                        long bufStart = buf.ToInt64();
                        long bufEnd = bufStart + allocSize;
                        long strStart = us.Buffer.ToInt64();
                        long strEnd = strStart + us.Length;
                        if (strStart >= bufStart && strEnd <= bufEnd)
                        {
                            return Marshal.PtrToStringUni(us.Buffer, us.Length / 2) ?? "";
                        }
                    }
                }
                else if (status == STATUS_ACCESS_DENIED || status == STATUS_PRIVILEGE_NOT_HELD)
                {
                    accessDenied = true;
                }
                else if (status == STATUS_PROCESS_IS_TERMINATING)
                {
                    notFound = true;
                }
            }
            catch { }
            finally
            {
                if (buf != IntPtr.Zero) Marshal.FreeHGlobal(buf);
                if (hProc != IntPtr.Zero) CloseHandle(hProc);
            }
            return "";
        }

        private static string QueryWindowsProcessCommandLine(int pid)
        {
            bool accessDenied;
            return QueryWindowsProcessCommandLine(pid, true, out accessDenied);
        }

        public static string QueryWindowsProcessCommandLine(int pid, bool allowRetry, out bool accessDenied)
        {
            accessDenied = false;
            if (pid <= 0) return "";
            // 纯 PEB 通道：遇拒绝/退出即返，瞬态空串极短重试
            int maxAttempts = 2;
            int retryDelayMs = allowRetry ? 50 : 25;
            for (int attempt = 0; attempt < maxAttempts; attempt++)
            {
                bool denied;
                bool notFound;
                string fastCmd = (QueryProcessCommandLineFast(pid, out denied, out notFound) ?? "").Trim();
                if (!string.IsNullOrEmpty(fastCmd)) return fastCmd;
                if (denied)
                {
                    accessDenied = true;
                    return "";
                }
                if (notFound)
                {
                    return "";
                }
                if (attempt == 0)
                {
                    if (allowRetry)
                    {
                        try
                        {
                            using (Process checkProc = Process.GetProcessById(pid))
                            {
                                if (checkProc.HasExited) return "";
                            }
                        }
                        catch (Win32Exception wex)
                        {
                            if (wex.NativeErrorCode == ERROR_ACCESS_DENIED)
                            {
                                accessDenied = true;
                            }
                            return "";
                        }
                        catch
                        {
                            return "";
                        }
                    }
                    try { Thread.Sleep(retryDelayMs); } catch { }
                }
            }
            return "";
        }

        private static bool MatchesNativeLockFilePid(int pid, string pluginDir, bool requireToken = false)
        {
            if (pid <= 0) return false;
            List<string> dirs = new List<string>();
            if (!string.IsNullOrEmpty(pluginDir)) dirs.Add(pluginDir);
            string defDir = GetDefaultNativePluginDir();
            if (!string.IsNullOrEmpty(defDir) && !dirs.Contains(defDir)) dirs.Add(defDir);
            for (int d = 0; d < dirs.Count; d++)
            {
                try
                {
                    string pidPath = Path.Combine(dirs[d], ".daemon.pid");
                    if (!File.Exists(pidPath) || IsUnsafeReparsePoint(pidPath)) continue;
                    string raw = File.ReadAllText(pidPath, Encoding.UTF8).Trim();
                    if (string.IsNullOrEmpty(raw)) continue;
                    int plainPid;
                    if (!requireToken && int.TryParse(raw, out plainPid) && plainPid == pid) return true;
                    if (raw.StartsWith("{", StringComparison.Ordinal))
                    {
                        Dictionary<string, object> obj = MiniJson.ParseObject(raw);
                        object pidVal;
                        if (obj != null && obj.TryGetValue("pid", out pidVal) && pidVal != null && Convert.ToInt32(pidVal) == pid)
                        {
                            if (!requireToken) return true;
                            object tokVal;
                            if (obj.TryGetValue("token", out tokVal) && tokVal is string && !string.IsNullOrEmpty(((string)tokVal).Trim()))
                            {
                                return true;
                            }
                        }
                    }
                }
                catch { }
            }
            return false;
        }

        private static bool HasPrismOwnerToken(string c) {
            return c.Contains("obsidian-prism") || c.Contains("antigravity-prism") || c.Contains("agy-claude-style");
        }
        private static bool HasDaemonEntryToken(string c, bool slash) {
            return c.Contains("sidecars/daemon/main.mjs") || c.Contains(slash ? "/daemon/boot.mjs" : "daemon/boot.mjs") ||
                c.Contains(slash ? "/daemon/main.mjs" : "daemon/main.mjs") || c.Contains(slash ? "/watch.js" : "watch.js");
        }
        public static bool IsExpectedPrismDaemonProcess(Process proc, string pluginDir = null)
        {
            if (proc == null) return false;
            try
            {
                string name = (proc.ProcessName ?? "").ToLowerInvariant();
                if (string.IsNullOrEmpty(name)) return false;
                if (name == "obsidian-prism-watcher" || name.Contains("obsidian-prism") || name.Contains("agy-claude-style")) return true;
                if (name.Contains("node") || name.Contains("watcher"))
                {
                    bool accessDenied;
                    string cmd = (QueryWindowsProcessCommandLine(proc.Id, false, out accessDenied) ?? "").Replace('\\', '/').ToLowerInvariant();
                    if (string.IsNullOrEmpty(cmd))
                    {
                        if (!accessDenied && MatchesNativeLockFilePid(proc.Id, pluginDir, true))
                        {
                            try {
                                if (proc.MainWindowHandle == IntPtr.Zero && string.Equals(Path.GetFileName(proc.MainModule.FileName ?? ""), "node.exe", StringComparison.OrdinalIgnoreCase)) return true;
                            } catch { }
                        }
                        return false;
                    }
                    if (HasPrismOwnerToken(cmd) || HasDaemonEntryToken(cmd, false)) return true;
                    if (MatchesNativeLockFilePid(proc.Id, pluginDir) && (cmd.Contains("boot.mjs") || cmd.Contains("main.mjs"))) return true;
                    if (!string.IsNullOrEmpty(pluginDir))
                    {
                        string normPlugin = pluginDir.Replace('\\', '/').TrimEnd('/').ToLowerInvariant();
                        if (!string.IsNullOrEmpty(normPlugin) && cmd.Contains(normPlugin)) return true;
                    }
                    return false;
                }
                if (name.Contains("antigravity") || name.Contains("electron") || name == "agy")
                {
                    bool matchedLock = MatchesNativeLockFilePid(proc.Id, pluginDir);
                    bool accessDenied;
                    string cmd = (QueryWindowsProcessCommandLine(proc.Id, true, out accessDenied) ?? "").Replace('\\', '/').ToLowerInvariant();
                    if (string.IsNullOrEmpty(cmd))
                    {
                        if (!accessDenied && MatchesNativeLockFilePid(proc.Id, pluginDir, true))
                        {
                            try {
                                if (proc.MainWindowHandle == IntPtr.Zero) {
                                    string modFile = Path.GetFileName(proc.MainModule.FileName ?? "");
                                    if (string.Equals(modFile, "Antigravity.exe", StringComparison.OrdinalIgnoreCase) || string.Equals(modFile, "electron.exe", StringComparison.OrdinalIgnoreCase) || string.Equals(modFile, "agy.exe", StringComparison.OrdinalIgnoreCase)) return true;
                                }
                            } catch { }
                        }
                        return false;
                    }
                    if (cmd.Contains("--type=")) return false;
                    bool hasPrismOwner = HasPrismOwnerToken(cmd);
                    if (!hasPrismOwner && !string.IsNullOrEmpty(pluginDir))
                    {
                        string normPlugin = pluginDir.Replace('\\', '/').TrimEnd('/').ToLowerInvariant();
                        if (!string.IsNullOrEmpty(normPlugin) && cmd.Contains(normPlugin)) hasPrismOwner = true;
                    }
                    bool hasDaemonEntry = HasDaemonEntryToken(cmd, true);
                    if ((hasPrismOwner || matchedLock) && hasDaemonEntry) return true;
                    if (matchedLock && cmd.Contains("sidecar_sdk/register_loader.js") && (cmd.Contains("boot.mjs") || cmd.Contains("main.mjs"))) return true;
                    return false;
                }
                return false;
            }
            catch { return false; }
        }

        public static string ResolveHostGeminiConfigDir(string pluginDir)
        {
            string envDir = Environment.GetEnvironmentVariable("AG_PRISM_GEMINI_CONFIG_DIR");
            if (!string.IsNullOrEmpty(envDir))
            {
                return Path.GetFullPath(envDir.Trim()).TrimEnd('\\', '/');
            }
            string defPlugin = Path.GetFullPath(GetDefaultNativePluginDir()).TrimEnd('\\', '/');
            string resolvedPlugin = string.IsNullOrEmpty(pluginDir) ? defPlugin : Path.GetFullPath(pluginDir).TrimEnd('\\', '/');
            if (string.Equals(resolvedPlugin, defPlugin, StringComparison.OrdinalIgnoreCase))
            {
                string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                if (string.IsNullOrEmpty(home)) home = Environment.GetEnvironmentVariable("USERPROFILE") ?? "";
                return Path.Combine(home, ".gemini", "config");
            }
            string parent = Path.GetDirectoryName(resolvedPlugin);
            if (!string.IsNullOrEmpty(parent) && string.Equals(Path.GetFileName(parent), "plugins", StringComparison.OrdinalIgnoreCase))
            {
                return Path.GetDirectoryName(parent);
            }
            return null;
        }

        public static bool SyncHostPluginRegistry(string pluginDir, bool enable)
        {
            string ignoredReason;
            return SyncHostPluginRegistry(pluginDir, enable, out ignoredReason);
        }

        public static bool SyncHostPluginRegistry(string pluginDir, bool enable, out string reason)
        {
            reason = null;
            string cfgDir = ResolveHostGeminiConfigDir(pluginDir);
            if (string.IsNullOrEmpty(cfgDir))
            {
                reason = InstallerI18n.Tr(
                    "未解析到宿主 .gemini/config 目录",
                    "Could not resolve host .gemini/config directory"
                );
                return false;
            }
            string cfgPath = Path.Combine(cfgDir, "config.json");
            try
            {
                string badDir;
                uint dirTag;
                if (HasUnsafeReparsePointInChain(cfgDir, out badDir, out dirTag))
                {
                    reason = InstallerI18n.TrFormat(
                        "宿主配置目录链路包含 {0}，已按安全策略跳过自动写入: {1}",
                        "Host config directory chain contains {0}; auto-write skipped by security policy: {1}",
                        DescribeReparseTag(dirTag),
                        badDir
                    );
                    return false;
                }
                uint cfgTag;
                if (IsUnsafeReparsePoint(cfgPath, out cfgTag))
                {
                    reason = InstallerI18n.TrFormat(
                        "宿主 config.json 为 {0}（如 dotfiles 软链接），已保护原链接未覆盖: {1}",
                        "Host config.json is a {0} (e.g. dotfiles symlink); original link preserved without overwriting: {1}",
                        DescribeReparseTag(cfgTag),
                        cfgPath
                    );
                    return false;
                }
                if (enable)
                {
                    Directory.CreateDirectory(cfgDir);
                    if (HasUnsafeReparsePointInChain(cfgDir, out badDir, out dirTag))
                    {
                        reason = InstallerI18n.TrFormat(
                            "宿主配置目录链路包含 {0}，已按安全策略跳过自动写入: {1}",
                            "Host config directory chain contains {0}; auto-write skipped by security policy: {1}",
                            DescribeReparseTag(dirTag),
                            badDir
                        );
                        return false;
                    }
                    if (IsUnsafeReparsePoint(cfgPath, out cfgTag))
                    {
                        reason = InstallerI18n.TrFormat(
                            "宿主 config.json 为 {0}（如 dotfiles 软链接），已保护原链接未覆盖: {1}",
                            "Host config.json is a {0} (e.g. dotfiles symlink); original link preserved without overwriting: {1}",
                            DescribeReparseTag(cfgTag),
                            cfgPath
                        );
                        return false;
                    }
                    Dictionary<string, object> rootObj = new Dictionary<string, object>(StringComparer.Ordinal);
                    if (File.Exists(cfgPath))
                    {
                        string raw = File.ReadAllText(cfgPath, Encoding.UTF8).TrimStart('\uFEFF').Trim();
                        if (raw.Length > 0)
                        {
                            Dictionary<string, object> parsed = MiniJson.ParseObject(raw);
                            if (parsed == null)
                            {
                                reason = InstallerI18n.Tr(
                                    "宿主 config.json JSON 格式异常，已保护原文件未覆盖",
                                    "Host config.json has invalid JSON syntax; original file preserved without overwriting"
                                );
                                return false;
                            }
                            rootObj = parsed;
                        }
                    }
                    Dictionary<string, object> pluginsObj = null;
                    object existingPlugins;
                    if (rootObj.TryGetValue("plugins", out existingPlugins) && existingPlugins is Dictionary<string, object>)
                    {
                        pluginsObj = (Dictionary<string, object>)existingPlugins;
                    }
                    else
                    {
                        pluginsObj = new Dictionary<string, object>(StringComparer.Ordinal);
                        rootObj["plugins"] = pluginsObj;
                    }
                    Dictionary<string, object> entryObj = null;
                    object existingEntry;
                    if (pluginsObj.TryGetValue("obsidian-prism", out existingEntry) && existingEntry is Dictionary<string, object>)
                    {
                        entryObj = (Dictionary<string, object>)existingEntry;
                    }
                    else
                    {
                        entryObj = new Dictionary<string, object>(StringComparer.Ordinal);
                    }
                    entryObj["enabled"] = true;
                    pluginsObj["obsidian-prism"] = entryObj;
                    if (pluginsObj.ContainsKey("antigravity-prism"))
                    {
                        pluginsObj.Remove("antigravity-prism");
                    }
                    AtomicWriteJson(cfgPath, rootObj);
                    return true;
                }

                if (File.Exists(cfgPath))
                {
                    string raw = File.ReadAllText(cfgPath, Encoding.UTF8).TrimStart('\uFEFF').Trim();
                    if (raw.Length > 0)
                    {
                        Dictionary<string, object> parsed = MiniJson.ParseObject(raw);
                        if (parsed != null)
                        {
                            bool changed = false;
                            object pVal;
                            if (parsed.TryGetValue("plugins", out pVal) && pVal is Dictionary<string, object>)
                            {
                                Dictionary<string, object> pDict = (Dictionary<string, object>)pVal;
                                if (pDict.Remove("obsidian-prism")) changed = true;
                                if (pDict.Remove("antigravity-prism")) changed = true;
                            }
                            object sVal;
                            if (parsed.TryGetValue("sidecars", out sVal) && sVal is Dictionary<string, object>)
                            {
                                Dictionary<string, object> sDict = (Dictionary<string, object>)sVal;
                                if (sDict.Remove("obsidian-prism/daemon")) changed = true;
                            }
                            if (changed)
                            {
                                AtomicWriteJson(cfgPath, parsed);
                            }
                        }
                    }
                }
                string cacheFile = Path.Combine(cfgDir, "obsidian-prism-thought-cache.json");
                if (!IsUnsafeReparsePoint(cacheFile) && File.Exists(cacheFile))
                {
                    try
                    {
                        ClearReadOnlyAndHiddenAttributes(cacheFile);
                        File.Delete(cacheFile);
                    }
                    catch { }
                }
                return true;
            }
            catch (Exception ex)
            {
                reason = ex.GetType().Name + ": " + ex.Message;
                return false;
            }
        }

        private static bool IsAntigravityRegistryDisplayName(string disp)
        {
            if (string.IsNullOrEmpty(disp)) return false;
            if (disp.IndexOf("IDE", StringComparison.OrdinalIgnoreCase) >= 0) return false;
            if (disp.IndexOf("Tools", StringComparison.OrdinalIgnoreCase) >= 0) return false;
            return disp.StartsWith("Antigravity", StringComparison.OrdinalIgnoreCase) ||
                   disp.StartsWith("Google Antigravity", StringComparison.OrdinalIgnoreCase);
        }

        private static string TryProbeAntigravityDirCandidate(string dir)
        {
            if (string.IsNullOrEmpty(dir)) return null;
            string cleaned = dir.Trim().Trim('"');
            if (string.IsNullOrEmpty(cleaned)) return null;
            try
            {
                string cand = Path.Combine(cleaned, "Antigravity.exe");
                return File.Exists(cand) ? cand : null;
            }
            catch
            {
                return null;
            }
        }

        private static string TryProbeAntigravityFromCommand(string cmd)
        {
            if (string.IsNullOrEmpty(cmd)) return null;
            string s = cmd.Trim();
            string pathPart = null;
            if (s.StartsWith("\"", StringComparison.Ordinal))
            {
                int end = s.IndexOf('"', 1);
                if (end > 1) pathPart = s.Substring(1, end - 1);
            }
            else
            {
                int exeIdx = s.IndexOf(".exe", StringComparison.OrdinalIgnoreCase);
                if (exeIdx > 0) pathPart = s.Substring(0, exeIdx + 4);
            }
            if (string.IsNullOrEmpty(pathPart)) return null;
            int comma = pathPart.IndexOf(',');
            if (comma > 0) pathPart = pathPart.Substring(0, comma);
            try
            {
                if (string.Equals(Path.GetFileName(pathPart), "Antigravity.exe", StringComparison.OrdinalIgnoreCase) &&
                    File.Exists(pathPart))
                {
                    return pathPart;
                }
                return TryProbeAntigravityDirCandidate(Path.GetDirectoryName(pathPart));
            }
            catch
            {
                return null;
            }
        }

        public static string FindAntigravityExecutable(string preferredExe = null)
        {
            string envExe = Environment.GetEnvironmentVariable("AG_PRISM_ELECTRON_EXE");
            if (!string.IsNullOrEmpty(envExe) && File.Exists(envExe.Trim())) return envExe.Trim();
            if (!string.IsNullOrEmpty(preferredExe) && File.Exists(preferredExe)) return preferredExe;

            string runningExe = null;
            try
            {
                Process[] procs = Process.GetProcessesByName("Antigravity");
                for (int i = 0; i < procs.Length; i++)
                {
                    try
                    {
                        if (runningExe == null)
                        {
                            string p = procs[i].MainModule.FileName;
                            if (!string.IsNullOrEmpty(p) && File.Exists(p)) runningExe = p;
                        }
                    }
                    catch { }
                    finally
                    {
                        try { procs[i].Dispose(); } catch { }
                    }
                }
            }
            catch { }
            if (!string.IsNullOrEmpty(runningExe)) return runningExe;

            string localAppData = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (string.IsNullOrEmpty(localAppData))
            {
                localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            }
            string userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (string.IsNullOrEmpty(userProfile))
            {
                userProfile = Environment.GetEnvironmentVariable("USERPROFILE");
            }
            string progFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string progFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string[] candidates = new string[]
            {
                !string.IsNullOrEmpty(localAppData) ? Path.Combine(localAppData, "Programs", "antigravity", "Antigravity.exe") : null,
                !string.IsNullOrEmpty(localAppData) ? Path.Combine(localAppData, "Antigravity", "Antigravity.exe") : null,
                !string.IsNullOrEmpty(progFiles) ? Path.Combine(progFiles, "Antigravity", "Antigravity.exe") : null,
                !string.IsNullOrEmpty(progFilesX86) ? Path.Combine(progFilesX86, "Antigravity", "Antigravity.exe") : null,
                !string.IsNullOrEmpty(userProfile) ? Path.Combine(userProfile, "scoop", "apps", "antigravity", "current", "Antigravity.exe") : null
            };
            for (int i = 0; i < candidates.Length; i++)
            {
                if (!string.IsNullOrEmpty(candidates[i]) && File.Exists(candidates[i])) return candidates[i];
            }

            try
            {
                RegistryKey[] roots = new RegistryKey[] { Registry.CurrentUser, Registry.LocalMachine };
                string[] subPaths = new string[]
                {
                    @"Software\Microsoft\Windows\CurrentVersion\Uninstall",
                    @"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
                };
                for (int r = 0; r < roots.Length; r++)
                {
                    for (int sp = 0; sp < subPaths.Length; sp++)
                    {
                        try
                        {
                            using (RegistryKey parent = roots[r].OpenSubKey(subPaths[sp]))
                            {
                                if (parent == null) continue;
                                string[] names = parent.GetSubKeyNames();
                                for (int i = 0; i < names.Length; i++)
                                {
                                    try
                                    {
                                        using (RegistryKey item = parent.OpenSubKey(names[i]))
                                        {
                                            if (item == null) continue;
                                            string disp = item.GetValue("DisplayName") as string;
                                            if (!IsAntigravityRegistryDisplayName(disp)) continue;

                                            string exe = TryProbeAntigravityDirCandidate(item.GetValue("InstallLocation") as string);
                                            if (exe != null) return exe;

                                            exe = TryProbeAntigravityFromCommand(item.GetValue("UninstallString") as string);
                                            if (exe != null) return exe;

                                            exe = TryProbeAntigravityFromCommand(item.GetValue("DisplayIcon") as string);
                                            if (exe != null) return exe;
                                        }
                                    }
                                    catch { }
                                }
                            }
                        }
                        catch { }
                    }
                }
            }
            catch { }

            if (!IsTestSandboxEnvironment(null))
            {
                string fromShortcut = TryFindAntigravityExeFromShortcuts();
                if (!string.IsNullOrEmpty(fromShortcut)) return fromShortcut;
            }
            return null;
        }

        private static string TryFindAntigravityExeFromShortcuts()
        {
            try
            {
                List<string> dirs = GetShortcutCandidateDirs(null, null);
                if (dirs.Count == 0) return null;
                List<string> lnks = new List<string>();
                for (int i = 0; i < dirs.Count; i++)
                {
                    CollectLnkFilesBounded(dirs[i], 0, lnks);
                }
                if (lnks.Count == 0) return null;
                for (int i = 0; i < lnks.Count; i++) {
                    try {
                        WindowsLnkInfo info = WindowsLnkCodec.ReadFile(lnks[i]);
                        string t = info == null ? "" : (info.TargetPath ?? "").Trim().Trim('"');
                        if (!string.IsNullOrEmpty(t) && string.Equals(Path.GetFileName(t), "Antigravity.exe", StringComparison.OrdinalIgnoreCase) && File.Exists(t)) return t;
                    } catch { }
                }
            } catch { }
            return null;
        }
        public static string FindFallbackNodeExecutable() {
            foreach (string p in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(new char[] { ';' }, StringSplitOptions.RemoveEmptyEntries)) {
                try { string c = Path.Combine(p.Trim().Trim('"'), "node.exe"); if (File.Exists(c)) return c; } catch { }
            }
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), lad = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), ad = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string[] extra = { string.IsNullOrEmpty(pf) ? "" : Path.Combine(pf, "nodejs", "node.exe"), string.IsNullOrEmpty(lad) ? "" : Path.Combine(lad, "Volta", "bin", "node.exe"), string.IsNullOrEmpty(lad) ? "" : Path.Combine(lad, "Programs", "nodejs", "node.exe") };
            for (int i = 0; i < extra.Length; i++) if (!string.IsNullOrEmpty(extra[i]) && File.Exists(extra[i])) return extra[i];
            if (!string.IsNullOrEmpty(ad)) { string nr = Path.Combine(ad, "nvm"); if (Directory.Exists(nr)) try { string[] ds = Directory.GetDirectories(nr, "v*"); Array.Sort(ds, StringComparer.OrdinalIgnoreCase); for (int i = ds.Length - 1; i >= 0; i--) { string c = Path.Combine(ds[i], "node.exe"); if (File.Exists(c)) return c; } } catch { } }
            return null;
        }
        private static bool IsNodeMajorAtLeast(string exe, int minMajor) {
            if (string.IsNullOrEmpty(exe) || !File.Exists(exe)) return false;
            try { int fm = FileVersionInfo.GetVersionInfo(exe).FileMajorPart; if (fm > 0) return fm >= minMajor; } catch { }
            try {
                using (Process p = Process.Start(new ProcessStartInfo { FileName = exe, Arguments = "-v", UseShellExecute = false, RedirectStandardOutput = true, CreateNoWindow = true })) {
                    if (p == null) return false;
                    string ver = (p.StandardOutput.ReadToEnd() ?? "").Trim().TrimStart('v', 'V');
                    if (!p.WaitForExit(2000) || p.ExitCode != 0) return false;
                    int dot = ver.IndexOf('.'), maj;
                    return int.TryParse(dot > 0 ? ver.Substring(0, dot) : ver, out maj) && maj >= minMajor;
                }
            } catch { return false; }
        }
        private static string HashPluginDirHex(string pluginDir) {
            string norm = (pluginDir ?? "").Trim().TrimEnd('\\', '/').ToLowerInvariant();
            uint h = 2166136261u;
            for (int i = 0; i < norm.Length; i++) { h ^= norm[i]; h *= 16777619u; }
            return h.ToString("x8");
        }
        public static bool EnsureNativeDaemonRunning(string pluginDir, int? cdpPort = null, string preferredAgExe = null, Action<string> log = null) {
            if (string.Equals(Environment.GetEnvironmentVariable("AG_PRISM_NO_NATIVE_DAEMON"), "1", StringComparison.Ordinal) || string.IsNullOrEmpty(pluginDir)) return false;
            string daemonDir = Path.Combine(pluginDir, Path.Combine("sidecars", "daemon"));
            string bootMjs = Path.Combine(daemonDir, "boot.mjs"), mainMjs = Path.Combine(daemonDir, "main.mjs");
            string entryMjs = File.Exists(bootMjs) ? bootMjs : mainMjs;
            if (!File.Exists(entryMjs)) return false;
            if (IsNativeDaemonAlive(pluginDir)) return true;
            Mutex mtx = null; bool own = false;
            try {
                try { mtx = new Mutex(false, "Local\\ObsPrismDaemon_" + HashPluginDirHex(pluginDir)); try { own = mtx.WaitOne(3000); } catch (AbandonedMutexException) { own = true; } } catch { }
                if (!own || IsNativeDaemonAlive(pluginDir)) return IsNativeDaemonAlive(pluginDir);
                string nodeExe = FindFallbackNodeExecutable();
                bool nodeOk = !string.IsNullOrEmpty(nodeExe) && IsNodeMajorAtLeast(nodeExe, 22);
                if (!nodeOk && !string.IsNullOrEmpty(nodeExe) && log != null) log(InstallerI18n.Tr("[!] 检测到系统 Node < 22，回退宿主运行时", "[!] System node < 22; fallback host runtime"));
                string agExe = FindAntigravityExecutable(preferredAgExe);
                for (int pass = 0; pass < 2; pass++) {
                    bool eNode = pass == 1 || !nodeOk; string exe = eNode ? agExe : nodeExe;
                    if (string.IsNullOrEmpty(exe) || !File.Exists(exe)) continue;
                    string args = "--max-old-space-size=768 \"" + entryMjs + "\" --root \"" + pluginDir.TrimEnd('\\', '/') + "\"" + (cdpPort.HasValue && cdpPort.Value > 0 ? " --port " + cdpPort.Value : "");
                    var psi = new ProcessStartInfo { FileName = exe, Arguments = args, WorkingDirectory = Path.GetDirectoryName(entryMjs), UseShellExecute = false, CreateNoWindow = true };
                    if (eNode) psi.EnvironmentVariables["ELECTRON_RUN_AS_NODE"] = "1";
                    Process started = Process.Start(psi); if (started == null) continue;
                    bool exitedEarly = false;
                    var sw = Stopwatch.StartNew();
                    while (sw.ElapsedMilliseconds < 9000) {
                        if (IsNativeDaemonAlive(pluginDir)) { if (log != null) log(InstallerI18n.TrFormat("[✓] 已拉起原生五通道 Sidecar Daemon ({0})", "[✓] Started native 5-channel Sidecar Daemon ({0})", eNode ? "ELECTRON_RUN_AS_NODE=1" : "node")); return true; }
                        try { if (started.HasExited) { exitedEarly = true; break; } } catch { }
                        Thread.Sleep(120);
                    }
                    if (IsNativeDaemonAlive(pluginDir)) return true;
                    if (!eNode && exitedEarly && !string.IsNullOrEmpty(agExe)) { if (log != null) log(InstallerI18n.Tr("[!] system node 早退，回退宿主运行时", "[!] system node exited early; fallback host")); continue; }
                    break;
                }
                return IsNativeDaemonAlive(pluginDir);
            } catch { return false; }
            finally { if (own && mtx != null) { try { mtx.ReleaseMutex(); } catch { } } if (mtx != null) { try { mtx.Dispose(); } catch { } } }
        }
        private static void RemoveStaleDaemonLockIfMatches(string pluginDir, int stalePid) {
            if (string.IsNullOrEmpty(pluginDir) || stalePid <= 0) return;
            try { if (ReadNativeDaemonPid(pluginDir) == stalePid) { string p = Path.Combine(pluginDir, ".daemon.pid"); if (File.Exists(p)) File.Delete(p); } } catch { }
        }
        public static bool IsNativeDaemonAlive(string pluginDir) {
            int? pid = ReadNativeDaemonPid(pluginDir);
            if (!pid.HasValue || pid.Value <= 0) return false;
            Process proc = null;
            try {
                proc = Process.GetProcessById(pid.Value);
                if (proc.HasExited) { lock (_daemonCacheLock) { if (_verifiedDaemonPid == pid.Value) { _verifiedDaemonPid = 0; _verifiedStartTicks = 0L; } } RemoveStaleDaemonLockIfMatches(pluginDir, pid.Value); return false; }
                long procStartTicks = 0L; try { procStartTicks = proc.StartTime.ToUniversalTime().Ticks; } catch { procStartTicks = 0L; }
                lock (_daemonCacheLock) { if (_verifiedDaemonPid == pid.Value && _verifiedStartTicks == procStartTicks) return true; }
                if (IsExpectedPrismDaemonProcess(proc, pluginDir)) { lock (_daemonCacheLock) { _verifiedDaemonPid = pid.Value; _verifiedStartTicks = procStartTicks; } return true; }
                long ageTicks = procStartTicks > 0L ? (DateTime.UtcNow.Ticks - procStartTicks) : -1L;
                if (ageTicks >= 0L && ageTicks < TimeSpan.FromSeconds(8).Ticks) { string pn = (proc.ProcessName ?? "").ToLowerInvariant(); return pn.Contains("node") || pn.Contains("antigravity") || pn == "agy" || pn.Contains("electron"); }
                RemoveStaleDaemonLockIfMatches(pluginDir, pid.Value); return false;
            } catch {
                lock (_daemonCacheLock) { if (_verifiedDaemonPid == pid.Value) { _verifiedDaemonPid = 0; _verifiedStartTicks = 0L; } }
                RemoveStaleDaemonLockIfMatches(pluginDir, pid.Value); return false;
            } finally { if (proc != null) { try { proc.Dispose(); } catch { } } }
        }

        public const string CdpOptInFlag = "--remote-debugging-port=0";
        private const uint MB_YESNO = 0x00000004;
        private const uint MB_ICONQUESTION = 0x00000020;
        private const uint MB_SETFOREGROUND = 0x00010000;
        private const int IDYES = 6;

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int MessageBoxW(IntPtr hWnd, string lpText, string lpCaption, uint uType);

        private static long NowEpochMs()
        {
            DateTime epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            return (long)(DateTime.UtcNow - epoch).TotalMilliseconds;
        }

        private static long ProcessStartEpochMs(Process proc)
        {
            try
            {
                DateTime epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
                return (long)(proc.StartTime.ToUniversalTime() - epoch).TotalMilliseconds;
            }
            catch
            {
                return 0L;
            }
        }

        public static bool IsTestSandboxEnvironment(string installDir = null)
        {
            string disable1 = Environment.GetEnvironmentVariable("PRISM_DISABLE_SHORTCUT_SYNC");
            string disable2 = Environment.GetEnvironmentVariable("AG_PRISM_DISABLE_SHORTCUT_SYNC");
            if (disable1 == "1" || disable2 == "1") return true;
            string nodeEnv = Environment.GetEnvironmentVariable("NODE_ENV");
            if (string.Equals(nodeEnv, "test", StringComparison.OrdinalIgnoreCase)) return true;
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("NODE_TEST_CONTEXT"))) return true;
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("AG_PRISM_GEMINI_CONFIG_DIR"))) return true;
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("AG_PRISM_ELECTRON_EXE"))) return true;
            if (!string.IsNullOrEmpty(installDir))
            {
                try
                {
                    string normInst = Path.GetFullPath(installDir).TrimEnd('\\', '/');
                    string normTemp = Path.GetFullPath(Path.GetTempPath()).TrimEnd('\\', '/');
                    if (!string.IsNullOrEmpty(normTemp) &&
                        (string.Equals(normInst, normTemp, StringComparison.OrdinalIgnoreCase) ||
                         normInst.StartsWith(normTemp + "\\", StringComparison.OrdinalIgnoreCase)))
                    {
                        return true;
                    }
                }
                catch { }
            }
            return false;
        }

        public static List<string> GetShortcutCandidateDirs(string installDir, string defaultInstallDir)
        {
            List<string> dirs = new List<string>();
            string envDirs = Environment.GetEnvironmentVariable("AG_PRISM_SHORTCUT_DIRS");
            if (!string.IsNullOrEmpty(envDirs))
            {
                string trimmedEnv = envDirs.Trim();
                if (string.Equals(trimmedEnv, "none", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(trimmedEnv, "off", StringComparison.OrdinalIgnoreCase))
                {
                    return dirs;
                }
                string[] parts = trimmedEnv.Split(new char[] { ';' }, StringSplitOptions.RemoveEmptyEntries);
                for (int i = 0; i < parts.Length; i++)
                {
                    string d = parts[i].Trim();
                    if (!string.IsNullOrEmpty(d) && Directory.Exists(d) && !dirs.Contains(d)) dirs.Add(d);
                }
                return dirs;
            }

            // 隔离测试沙盒，避免触碰真实桌面快捷方式
            if (IsTestSandboxEnvironment(installDir))
            {
                return dirs;
            }

            string userDesktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (string.IsNullOrEmpty(userProfile))
            {
                userProfile = Environment.GetEnvironmentVariable("USERPROFILE");
            }
            string profileDesktop = !string.IsNullOrEmpty(userProfile) ? Path.Combine(userProfile, "Desktop") : null;
            string userStartMenu = Environment.GetFolderPath(Environment.SpecialFolder.StartMenu);
            string userPrograms = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string ql = !string.IsNullOrEmpty(appData) ? Path.Combine(appData, @"Microsoft\Internet Explorer\Quick Launch") : null;
            string quickLaunch = ql;
            string taskbarPinned = ql != null ? Path.Combine(ql, @"User Pinned\TaskBar") : null;
            string startMenuPinned = ql != null ? Path.Combine(ql, @"User Pinned\StartMenu") : null;
            string implicitPinned = ql != null ? Path.Combine(ql, @"User Pinned\ImplicitAppShortcuts") : null;
            string commonDesktop = Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory);
            string commonStartMenu = Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu);
            string commonPrograms = Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms);

            string[] raw = new string[]
            {
                userDesktop,
                profileDesktop,
                userStartMenu,
                userPrograms,
                quickLaunch,
                taskbarPinned,
                startMenuPinned,
                implicitPinned,
                commonDesktop,
                commonStartMenu,
                commonPrograms
            };
            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i < raw.Length; i++)
            {
                if (string.IsNullOrEmpty(raw[i])) continue;
                try
                {
                    if (!Directory.Exists(raw[i])) continue;
                    string norm = Path.GetFullPath(raw[i]).TrimEnd('\\', '/');
                    if (seen.Add(norm))
                    {
                        dirs.Add(raw[i]);
                    }
                }
                catch { }
            }
            return dirs;
        }

        private static void CollectLnkFilesBounded(string dir, int depth, List<string> outFiles)
        {
            if (depth > 3 || string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return;
            try
            {
                string[] lnks = Directory.GetFiles(dir, "*.lnk", SearchOption.TopDirectoryOnly);
                for (int i = 0; i < lnks.Length; i++)
                {
                    outFiles.Add(lnks[i]);
                }
            }
            catch { }
            if (depth >= 3) return;
            try
            {
                string[] subs = Directory.GetDirectories(dir);
                for (int i = 0; i < subs.Length; i++)
                {
                    if (IsUnsafeReparsePoint(subs[i])) continue;
                    CollectLnkFilesBounded(subs[i], depth + 1, outFiles);
                }
            }
            catch { }
        }

        private static List<string> ReadPatchedShortcutsRecord(string stateDir)
        {
            List<string> list = new List<string>();
            if (string.IsNullOrEmpty(stateDir)) return list;
            try
            {
                string recPath = Path.Combine(stateDir, ".patched-shortcuts.json");
                if (!File.Exists(recPath)) return list;
                Dictionary<string, object> obj = MiniJson.ParseObject(File.ReadAllText(recPath, Encoding.UTF8));
                object arrObj;
                if (obj != null && obj.TryGetValue("patchedPaths", out arrObj) && arrObj is List<object>)
                {
                    List<object> rawList = (List<object>)arrObj;
                    for (int i = 0; i < rawList.Count; i++)
                    {
                        string p = rawList[i] as string;
                        if (!string.IsNullOrEmpty(p)) list.Add(p);
                    }
                }
            }
            catch { }
            return list;
        }

        private static void WritePatchedShortcutsRecord(string stateDir, List<string> paths)
        {
            if (string.IsNullOrEmpty(stateDir)) return;
            try
            {
                Directory.CreateDirectory(stateDir);
                string recPath = Path.Combine(stateDir, ".patched-shortcuts.json");
                List<object> arr = new List<object>();
                HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < paths.Count; i++)
                {
                    if (!string.IsNullOrEmpty(paths[i]) && seen.Add(paths[i]))
                    {
                        arr.Add(paths[i]);
                    }
                }
                Dictionary<string, object> root = new Dictionary<string, object>(StringComparer.Ordinal);
                root["patchedPaths"] = arr;
                root["updatedAt"] = NowEpochMs();
                AtomicWriteJson(recPath, root);
            }
            catch { }
        }

        public static int EnsureAntigravityShortcutsOptIn(
            string installDir,
            string defaultInstallDir,
            string stateDir,
            Action<string> log = null
        )
        {
            int skippedCount;
            int alreadySetCount;
            return EnsureAntigravityShortcutsOptIn(installDir, defaultInstallDir, stateDir, out skippedCount, out alreadySetCount, null, log);
        }

        public static int EnsureAntigravityShortcutsOptIn(
            string installDir,
            string defaultInstallDir,
            string stateDir,
            out int skippedCount,
            out int alreadySetCount,
            List<string> skippedPaths = null,
            Action<string> log = null
        )
        {
            skippedCount = 0;
            alreadySetCount = 0;
            List<string> rootDirs = GetShortcutCandidateDirs(installDir, defaultInstallDir);
            if (rootDirs.Count == 0) return 0;

            List<string> rawLnkFiles = new List<string>();
            for (int i = 0; i < rootDirs.Count; i++)
            {
                CollectLnkFilesBounded(rootDirs[i], 0, rawLnkFiles);
            }
            if (rawLnkFiles.Count == 0) return 0;

            HashSet<string> seenLnks = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            List<string> lnkFiles = new List<string>();
            for (int i = 0; i < rawLnkFiles.Count; i++)
            {
                string p = rawLnkFiles[i];
                if (!string.IsNullOrEmpty(p) && seenLnks.Add(p))
                {
                    lnkFiles.Add(p);
                }
            }
            if (lnkFiles.Count == 0) return 0;

            List<string> recorded = ReadPatchedShortcutsRecord(stateDir);
            List<string> localSkipped = skippedPaths ?? new List<string>();
            int patchedCount = 0;
            try
            {
                for (int i = 0; i < lnkFiles.Count; i++)
                {
                    string lnkPath = lnkFiles[i];
                    if (IsUnsafeReparsePoint(lnkPath)) continue;
                    bool matchedAntigravity = false;
                    try
                    {
                        WindowsLnkInfo info = WindowsLnkCodec.ReadFile(lnkPath);
                        if (info == null) continue;
                        string target = info.TargetPath ?? "";
                        string fileName = Path.GetFileName(target.Trim().Trim('"'));
                        if (!string.Equals(fileName, "Antigravity.exe", StringComparison.OrdinalIgnoreCase))
                        {
                            continue;
                        }
                        matchedAntigravity = true;
                        string origArgs = info.Arguments ?? "";
                        if (origArgs.IndexOf("--remote-debugging-port", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            alreadySetCount++;
                            continue;
                        }
                        string nextArgs = string.IsNullOrEmpty(origArgs.Trim())
                            ? CdpOptInFlag
                            : (origArgs.TrimEnd() + " " + CdpOptInFlag);
                        // 清理普通 .lnk 只读属性后以 MS-SHLLINK 写回
                        ClearReadOnlyAndHiddenAttributes(lnkPath);
                        WindowsLnkCodec.WriteArguments(lnkPath, nextArgs);
                        recorded.Add(lnkPath);
                        patchedCount++;
                    }
                    catch
                    {
                        if (matchedAntigravity ||
                            string.Equals(Path.GetFileName(lnkPath), "Antigravity.lnk", StringComparison.OrdinalIgnoreCase))
                        {
                            skippedCount++;
                            localSkipped.Add(lnkPath);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                if (log != null)
                {
                    log(InstallerI18n.TrFormat(
                        "[!] 快捷方式扫描异常（非致命，已跳过）: {0}",
                        "[!] Shortcut scan warning (non-fatal, skipped): {0}",
                        ex.Message
                    ));
                }
            }

            if (patchedCount > 0)
            {
                WritePatchedShortcutsRecord(stateDir, recorded);
                if (log != null)
                {
                    log(InstallerI18n.TrFormat(
                        "已自动维护 {0} 个 Antigravity 快捷方式开启 --remote-debugging-port=0",
                        "Updated {0} Antigravity shortcut(s) with --remote-debugging-port=0",
                        patchedCount
                    ));
                }
            }
            if (skippedCount > 0 && log != null)
            {
                log(InstallerI18n.TrFormat(
                    "[!] 已跳过 {0} 个受保护或只读的系统级 Antigravity 快捷方式（不影响安装，需提权或手动追加参数）: {1}",
                    "[!] Skipped {0} protected/read-only system Antigravity shortcut(s) (non-fatal; run as Administrator or append flag manually): {1}",
                    skippedCount,
                    localSkipped[0]
                ));
            }
            return patchedCount;
        }

        private static string StripOptInFlagFromArguments(string rawArgs)
        {
            if (string.IsNullOrEmpty(rawArgs)) return "";
            string[] tokens = rawArgs.Split(new char[] { ' ', '\t' }, StringSplitOptions.RemoveEmptyEntries);
            List<string> kept = new List<string>();
            for (int i = 0; i < tokens.Length; i++)
            {
                string t = tokens[i];
                if (string.Equals(t, CdpOptInFlag, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(t, "\"--remote-debugging-port=0\"", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }
                kept.Add(t);
            }
            return string.Join(" ", kept.ToArray());
        }

        public static int RestoreAntigravityShortcutsOptIn(
            string installDir,
            string defaultInstallDir,
            string stateDir,
            Action<string> log = null
        )
        {
            HashSet<string> candidateLnks = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            List<string> rootDirs = GetShortcutCandidateDirs(installDir, defaultInstallDir);
            List<string> scanned = new List<string>();
            for (int i = 0; i < rootDirs.Count; i++)
            {
                CollectLnkFilesBounded(rootDirs[i], 0, scanned);
            }
            for (int i = 0; i < scanned.Count; i++) candidateLnks.Add(scanned[i]);

            string[] stateCandidates = new string[] { stateDir, installDir };
            for (int s = 0; s < stateCandidates.Length; s++)
            {
                List<string> rec = ReadPatchedShortcutsRecord(stateCandidates[s]);
                for (int i = 0; i < rec.Count; i++) candidateLnks.Add(rec[i]);
            }

            int restoredCount = 0;
            if (candidateLnks.Count > 0)
            {
                try
                {
                    foreach (string lnkPath in candidateLnks)
                    {
                        if (string.IsNullOrEmpty(lnkPath) || !File.Exists(lnkPath) || IsUnsafeReparsePoint(lnkPath)) continue;
                        try
                        {
                            WindowsLnkInfo info = WindowsLnkCodec.ReadFile(lnkPath);
                            if (info == null) continue;
                            string target = info.TargetPath ?? "";
                            string fileName = Path.GetFileName(target.Trim().Trim('"'));
                            if (!string.Equals(fileName, "Antigravity.exe", StringComparison.OrdinalIgnoreCase))
                            {
                                continue;
                            }
                            string origArgs = info.Arguments ?? "";
                            if (origArgs.IndexOf(CdpOptInFlag, StringComparison.OrdinalIgnoreCase) < 0)
                            {
                                continue;
                            }
                            string restoredArgs = StripOptInFlagFromArguments(origArgs);
                            ClearReadOnlyAndHiddenAttributes(lnkPath);
                            WindowsLnkCodec.WriteArguments(lnkPath, restoredArgs);
                            restoredCount++;
                        }
                        catch { }
                    }
                }
                catch { }
            }

            for (int s = 0; s < stateCandidates.Length; s++)
            {
                if (string.IsNullOrEmpty(stateCandidates[s])) continue;
                try
                {
                    string recFile = Path.Combine(stateCandidates[s], ".patched-shortcuts.json");
                    if (File.Exists(recFile)) File.Delete(recFile);
                }
                catch { }
            }

            if (restoredCount > 0 && log != null)
            {
                log(InstallerI18n.TrFormat(
                    "已还原 {0} 个 Antigravity 快捷方式启动参数",
                    "Restored launch arguments for {0} Antigravity shortcut(s)",
                    restoredCount
                ));
            }
            return restoredCount;
        }

        public static BareHostProcessInfo FindBareAntigravityMainProcess()
        {
            string mockPidEnv = Environment.GetEnvironmentVariable("AG_PRISM_MOCK_BARE_HOST_PID");
            int mockPid;
            if (!string.IsNullOrEmpty(mockPidEnv) && int.TryParse(mockPidEnv.Trim(), out mockPid) && mockPid > 0)
            {
                Process mp = null;
                try
                {
                    mp = Process.GetProcessById(mockPid);
                    if (!mp.HasExited)
                    {
                        long startMs = ProcessStartEpochMs(mp);
                        long uptimeMs = startMs > 0L ? Math.Max(0L, NowEpochMs() - startMs) : 10000L;
                        string mockUptimeEnv = Environment.GetEnvironmentVariable("AG_PRISM_MOCK_BARE_HOST_UPTIME_MS");
                        long forcedUptime;
                        if (!string.IsNullOrEmpty(mockUptimeEnv) && long.TryParse(mockUptimeEnv.Trim(), out forcedUptime))
                        {
                            uptimeMs = forcedUptime;
                        }
                        string exe = "";
                        try { exe = mp.MainModule.FileName; } catch { }
                        BareHostProcessInfo info = new BareHostProcessInfo();
                        info.Pid = mockPid;
                        info.ExePath = exe;
                        info.StartTimeMs = startMs;
                        info.UptimeMs = uptimeMs;
                        return info;
                    }
                }
                catch { }
                finally
                {
                    if (mp != null) { try { mp.Dispose(); } catch { } }
                }
                return null;
            }

            try
            {
                Process[] procs = Process.GetProcessesByName("Antigravity");
                BareHostProcessInfo candidate = null;
                BareHostProcessInfo windowFallbackCandidate = null;
                for (int i = 0; i < procs.Length; i++)
                {
                    Process p = procs[i];
                    try
                    {
                        bool exited = false;
                        try
                        {
                            exited = p.HasExited;
                        }
                        catch (Win32Exception wex)
                        {
                            // 权限不足跳过，防误判裸启
                            if (wex.NativeErrorCode == ERROR_ACCESS_DENIED) continue;
                        }
                        if (exited) continue;
                        bool hasMainWindow = false;
                        try { hasMainWindow = (p.MainWindowHandle != IntPtr.Zero); } catch { }
                        bool accessDenied;
                        string cmd = QueryWindowsProcessCommandLine(p.Id, hasMainWindow, out accessDenied);
                        if (string.IsNullOrEmpty(cmd))
                        {
                            // 命令行不可读时不激活 fallback，防误判带参管理员窗口
                            if (!accessDenied && windowFallbackCandidate == null && hasMainWindow)
                            {
                                bool mainModuleDenied = false;
                                string fbExe = "";
                                try
                                {
                                    fbExe = p.MainModule.FileName;
                                }
                                catch (Win32Exception wex)
                                {
                                    if (wex.NativeErrorCode == ERROR_ACCESS_DENIED) mainModuleDenied = true;
                                }
                                catch { }
                                if (mainModuleDenied) continue;
                                long fbStartMs = ProcessStartEpochMs(p);
                                if (string.IsNullOrEmpty(fbExe)) fbExe = FindAntigravityExecutable(null);
                                windowFallbackCandidate = new BareHostProcessInfo();
                                windowFallbackCandidate.Pid = p.Id;
                                windowFallbackCandidate.ExePath = fbExe;
                                windowFallbackCandidate.StartTimeMs = fbStartMs;
                                windowFallbackCandidate.UptimeMs = fbStartMs > 0L ? Math.Max(0L, NowEpochMs() - fbStartMs) : 0L;
                            }
                            continue;
                        }
                        if (cmd.IndexOf("--type=", StringComparison.OrdinalIgnoreCase) >= 0) continue;
                        if (cmd.IndexOf("--import=", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            cmd.IndexOf("sidecar_sdk", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            cmd.IndexOf("boot.mjs", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            cmd.IndexOf("main.mjs", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            cmd.IndexOf("watch.js", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            continue;
                        }
                        if (cmd.IndexOf("--remote-debugging-port", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            // CDP active
                            return null;
                        }
                        if (candidate == null)
                        {
                            long stMs = ProcessStartEpochMs(p);
                            string exePath = "";
                            try { exePath = p.MainModule.FileName; } catch { }
                            if (string.IsNullOrEmpty(exePath)) exePath = FindAntigravityExecutable(null);
                            candidate = new BareHostProcessInfo();
                            candidate.Pid = p.Id;
                            candidate.ExePath = exePath;
                            candidate.StartTimeMs = stMs;
                            candidate.UptimeMs = stMs > 0L ? Math.Max(0L, NowEpochMs() - stMs) : 0L;
                        }
                    }
                    catch { }
                    finally
                    {
                        try { p.Dispose(); } catch { }
                    }
                }
                if (candidate == null && windowFallbackCandidate != null)
                {
                    int? livePort = ReadPort(null);
                    if (livePort.HasValue && livePort.Value > 0)
                    {
                        try
                        {
                            ActivePortProbeResult probe = ProbeActivePortAsync(livePort.Value, false, 0).GetAwaiter().GetResult();
                            if (probe != null && !probe.IsStalePort)
                            {
                                return null;
                            }
                        }
                        catch { }
                    }
                }
                return candidate ?? windowFallbackCandidate;
            }
            catch
            {
                return null;
            }
        }

        private const long RelaunchDeclineCooldownMs = 86400000L;

        private static string GetHostExeVersion(string exePath)
        {
            if (string.IsNullOrEmpty(exePath)) return "";
            try
            {
                if (!File.Exists(exePath)) return "";
                FileVersionInfo fvi = FileVersionInfo.GetVersionInfo(exePath);
                return (fvi.ProductVersion ?? fvi.FileVersion ?? "").Trim();
            }
            catch { return ""; }
        }

        private static bool StateFileMatchesHost(string filePath, int hostPid, long startTimeMs, string hostExePath = null)
        {
            if (string.IsNullOrEmpty(filePath) || !File.Exists(filePath) || hostPid <= 0) return false;
            try
            {
                string raw = File.ReadAllText(filePath, Encoding.UTF8).Trim();
                if (string.IsNullOrEmpty(raw)) return false;
                Dictionary<string, object> obj = MiniJson.ParseObject(raw);
                if (obj == null) return false;
                string expectedKey = hostPid + ":" + startTimeMs, pidPrefix = hostPid + ":";
                object v;
                foreach (string kName in new string[] { "hostKey", "key" })
                {
                    if (obj.TryGetValue(kName, out v) && v is string)
                    {
                        string s = (string)v;
                        if (string.Equals(s, expectedKey, StringComparison.Ordinal) || (startTimeMs <= 0L && s.StartsWith(pidPrefix, StringComparison.Ordinal))) return true;
                    }
                }
                object pidObj;
                if (obj.TryGetValue("hostPid", out pidObj) && pidObj != null && Convert.ToInt32(pidObj) == hostPid)
                {
                    long savedStart = 0L;
                    object st;
                    if (obj.TryGetValue("hostStartMs", out st) && st != null) savedStart = Convert.ToInt64(st);
                    else if (obj.TryGetValue("startTimeMs", out st) && st != null) savedStart = Convert.ToInt64(st);
                    if (savedStart <= 0L || startTimeMs <= 0L || Math.Abs(savedStart - startTimeMs) <= 15000L) return true;
                }
                // Respect 24h cooldown when user clicked No for the same Antigravity build across restarts.
                object decObj;
                if (obj.TryGetValue("decision", out decObj) && decObj is string &&
                    string.Equals((string)decObj, "no", StringComparison.OrdinalIgnoreCase))
                {
                    long declinedAtMs = 0L;
                    object daObj;
                    if (obj.TryGetValue("declinedAtMs", out daObj) && daObj != null)
                    {
                        try { declinedAtMs = Convert.ToInt64(daObj); } catch { declinedAtMs = 0L; }
                    }
                    if (declinedAtMs <= 0L && obj.TryGetValue("updatedAt", out daObj) && daObj != null)
                    {
                        try { declinedAtMs = Convert.ToInt64(daObj); } catch { declinedAtMs = 0L; }
                    }
                    long nowMs = NowEpochMs();
                    if (declinedAtMs > 0L && nowMs >= declinedAtMs && (nowMs - declinedAtMs) < RelaunchDeclineCooldownMs)
                    {
                        if (string.IsNullOrEmpty(hostExePath)) return true;
                        string curVer = GetHostExeVersion(hostExePath);
                        object savedVerObj, savedPathObj;
                        string savedVer = obj.TryGetValue("hostVersion", out savedVerObj) ? (savedVerObj as string ?? "") : "";
                        string savedPath = obj.TryGetValue("exePath", out savedPathObj) ? (savedPathObj as string ?? "") : "";
                        bool verOk = string.IsNullOrEmpty(savedVer) || string.IsNullOrEmpty(curVer) || string.Equals(savedVer, curVer, StringComparison.OrdinalIgnoreCase);
                        bool pathOk = string.IsNullOrEmpty(savedPath) || string.Equals(Path.GetFullPath(savedPath), Path.GetFullPath(hostExePath), StringComparison.OrdinalIgnoreCase);
                        if (verOk && pathOk) return true;
                    }
                }
            }
            catch { }
            return false;
        }

        private static readonly object _promptedHostLock = new object();
        private static readonly HashSet<string> _promptedHostKeys = new HashSet<string>(StringComparer.Ordinal);

        private static bool IsHostKeyPromptedInMemory(int hostPid, long startTimeMs)
        {
            if (hostPid <= 0) return true;
            string expectedKey = hostPid + ":" + startTimeMs, pidPrefix = hostPid + ":";
            lock (_promptedHostLock)
            {
                if (_promptedHostKeys.Contains(expectedKey)) return true;
                foreach (string hk in _promptedHostKeys)
                {
                    if (string.IsNullOrEmpty(hk) || !hk.StartsWith(pidPrefix, StringComparison.Ordinal)) continue;
                    if (startTimeMs <= 0L) return true;
                    long savedStart;
                    if (long.TryParse(hk.Substring(pidPrefix.Length), out savedStart) && (savedStart <= 0L || Math.Abs(savedStart - startTimeMs) <= 15000L)) return true;
                }
            }
            return false;
        }

        private static void RememberPromptedHostInMemory(int hostPid, long startTimeMs)
        {
            if (hostPid <= 0) return;
            string hostKey = hostPid + ":" + startTimeMs;
            lock (_promptedHostLock) { if (_promptedHostKeys.Count >= 256) _promptedHostKeys.Clear(); _promptedHostKeys.Add(hostKey); }
        }

        public static bool HasPromptedForHost(int hostPid, long startTimeMs, string installDir, string pluginDir)
        {
            return HasPromptedForHost(hostPid, startTimeMs, installDir, pluginDir, null);
        }

        public static bool HasPromptedForHost(int hostPid, long startTimeMs, string installDir, string pluginDir, string hostExePath)
        {
            if (hostPid <= 0) return true;
            if (IsHostKeyPromptedInMemory(hostPid, startTimeMs)) return true;
            foreach (string d in new string[] { pluginDir, installDir })
            {
                if (!string.IsNullOrEmpty(d) && StateFileMatchesHost(Path.Combine(d, ".relaunch-prompt-state.json"), hostPid, startTimeMs, hostExePath))
                {
                    RememberPromptedHostInMemory(hostPid, startTimeMs);
                    return true;
                }
            }
            return false;
        }

        public static void RecordPromptedForHost(int hostPid, long startTimeMs, string decision, string installDir, string pluginDir)
        {
            RecordPromptedForHost(hostPid, startTimeMs, decision, installDir, pluginDir, null);
        }

        public static void RecordPromptedForHost(int hostPid, long startTimeMs, string decision, string installDir, string pluginDir, string hostExePath)
        {
            if (hostPid <= 0) return;
            // 先记内存防磁盘只读时重复弹窗
            RememberPromptedHostInMemory(hostPid, startTimeMs);
            string hostKey = hostPid + ":" + startTimeMs;
            long nowMs = NowEpochMs();
            string decStr = string.IsNullOrEmpty(decision) ? "prompted" : decision;
            var obj = new Dictionary<string, object>(StringComparer.Ordinal) {
                { "hostPid", hostPid }, { "hostStartMs", startTimeMs }, { "startTimeMs", startTimeMs },
                { "hostKey", hostKey }, { "key", hostKey },
                { "decision", decStr },
                { "updatedAt", nowMs },
            };
            if (string.Equals(decStr, "no", StringComparison.OrdinalIgnoreCase))
            {
                obj["declinedAtMs"] = nowMs;
            }
            if (!string.IsNullOrEmpty(hostExePath))
            {
                obj["exePath"] = hostExePath;
                string hv = GetHostExeVersion(hostExePath);
                if (!string.IsNullOrEmpty(hv)) obj["hostVersion"] = hv;
            }
            foreach (string d in new string[] { pluginDir, installDir })
            {
                if (string.IsNullOrEmpty(d)) continue;
                try { Directory.CreateDirectory(d); AtomicWriteJson(Path.Combine(d, ".relaunch-prompt-state.json"), obj); } catch { }
            }
        }

        public static string GetCdpRelaunchPromptCaption()
        {
            return InstallerI18n.Tr(
                InstallerI18n.IsTraditionalZhUi ? "啟用 Obsidian Prism 連線" : "启用 Obsidian Prism 连接",
                "Enable Obsidian Prism Connection"
            );
        }

        public static string GetCdpRelaunchPromptText()
        {
            return InstallerI18n.Tr(
                InstallerI18n.IsTraditionalZhUi
                    ? "偵測到 Antigravity 目前未開啟外掛連線（常見於用戶端更新後）。\r\n是否立即自動修復並重新開啟視窗？\r\n\r\n選擇「否」後 24 小時內不再提示（可在 Prism Dock → 系統 中關閉此提醒）。"
                    : "检测到 Antigravity 当前未开启插件连接（常见于客户端更新后）。\r\n是否立即自动修复并重新打开窗口？\r\n\r\n选择「否」后 24 小时内不再提示（可在 Prism Dock → 系统 中关闭此提醒）。",
                "Antigravity launched without the Obsidian Prism connection enabled (common after an app update).\r\nRepair and reopen the window now?\r\n\r\nChoosing \"No\" pauses this reminder for 24 hours (you can also turn it off in Prism Dock -> System)."
            );
        }

        public static bool PromptUserForCdpRelaunch()
        {
            string mockDec = Environment.GetEnvironmentVariable("AG_PRISM_MOCK_RELAUNCH_DECISION");
            if (!string.IsNullOrEmpty(mockDec))
            {
                return string.Equals(mockDec.Trim(), "yes", StringComparison.OrdinalIgnoreCase) ||
                       string.Equals(mockDec.Trim(), "1", StringComparison.OrdinalIgnoreCase);
            }
            string text = GetCdpRelaunchPromptText();
            string caption = GetCdpRelaunchPromptCaption();
            int ans = MessageBoxW(IntPtr.Zero, text, caption, MB_YESNO | MB_ICONQUESTION | MB_SETFOREGROUND);
            return ans == IDYES;
        }

        public static bool RelaunchAntigravityWithCdp(
            BareHostProcessInfo host,
            int waitExitMs = 15000,
            Action<string> log = null
        )
        {
            if (host == null || host.Pid <= 0 || string.IsNullOrEmpty(host.ExePath) || !File.Exists(host.ExePath))
            {
                return false;
            }
            try
            {
                int gracefulWaitMs = Math.Max(1000, waitExitMs);
                Process target = null;
                try
                {
                    target = Process.GetProcessById(host.Pid);
                    if (!target.HasExited)
                    {
                        try { target.CloseMainWindow(); } catch { }
                        if (!target.WaitForExit(gracefulWaitMs) && !target.HasExited)
                        {
                            if (log != null)
                            {
                                log(InstallerI18n.TrFormat(
                                    "等待 Antigravity (PID {0}) 体面退出超时（{1} ms），已中止自动重启以免数据受损，请手动关闭后重开",
                                    "Timed out waiting {1} ms for Antigravity (PID {0}) to exit gracefully; aborted relaunch to protect session state",
                                    host.Pid,
                                    gracefulWaitMs
                                ));
                            }
                            return false;
                        }
                    }
                }
                catch (ArgumentException) { }
                catch (InvalidOperationException) { }
                finally
                {
                    if (target != null) { try { target.Dispose(); } catch { } }
                }

                // Wait until lock holder exits before relaunch
                int waited = 0;
                while (waited < 5000)
                {
                    BareHostProcessInfo lingering = FindBareAntigravityMainProcess();
                    if (lingering == null || lingering.Pid != host.Pid) break;
                    Thread.Sleep(150);
                    waited += 150;
                }
                BareHostProcessInfo stillRunning = FindBareAntigravityMainProcess();
                if (stillRunning != null && stillRunning.Pid == host.Pid)
                {
                    if (log != null)
                    {
                        log(InstallerI18n.TrFormat(
                            "Antigravity (PID {0}) 仍持有单实例锁，已取消自动重启，请手动关闭后重开",
                            "Antigravity (PID {0}) is still holding the single-instance lock; aborted relaunch",
                            host.Pid
                        ));
                    }
                    return false;
                }
                Thread.Sleep(250);

                string launchArgs = Environment.GetEnvironmentVariable("AG_PRISM_MOCK_RELAUNCH_ARGS");
                if (string.IsNullOrEmpty(launchArgs)) launchArgs = CdpOptInFlag;
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = host.ExePath;
                psi.Arguments = launchArgs;
                psi.WorkingDirectory = Path.GetDirectoryName(host.ExePath);
                psi.UseShellExecute = false;
                using (Process spawned = Process.Start(psi))
                {
                    if (spawned != null)
                    {
                        if (log != null)
                        {
                            log(InstallerI18n.TrFormat(
                                "已带 {0} 重新打开 Antigravity (PID {1})",
                                "Relaunched Antigravity with {0} (PID {1})",
                                CdpOptInFlag,
                                spawned.Id
                            ));
                        }
                        return true;
                    }
                }
            }
            catch { }
            return false;
        }

        public static string ComputeHash(string str)
        {
            unchecked
            {
                uint h = 2166136261u;
                for (int i = 0; i < str.Length; i++)
                {
                    h ^= (uint)str[i];
                    h *= 16777619u;
                }
                return ToBase36(h);
            }
        }

        private static string ToBase36(uint value)
        {
            const string digits = "0123456789abcdefghijklmnopqrstuvwxyz";
            if (value == 0) return "0";
            char[] buf = new char[8];
            int pos = buf.Length;
            while (value > 0)
            {
                buf[--pos] = digits[(int)(value % 36u)];
                value /= 36u;
            }
            return new string(buf, pos, buf.Length - pos);
        }

        public static string ReadRuntimeBundle(string baseDir, PluginManifest manifest)
        {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < manifest.Parts.Count; i++)
            {
                if (i > 0) sb.Append('\n');
                string rel = manifest.Parts[i].Replace('/', Path.DirectorySeparatorChar);
                sb.Append(File.ReadAllText(Path.Combine(baseDir, rel), Encoding.UTF8));
            }
            return sb.ToString();
        }

        public static string BuildConfigRefreshExpression(string baseDir, PluginManifest manifest, long ackEpoch = 0)
        {
            Dictionary<string, object> nextCfg = new Dictionary<string, object>(ReadConfig(baseDir, manifest), StringComparer.Ordinal);
            string codeHash = "";
            try { codeHash = ComputeHash(ReadRuntimeBundle(baseDir, manifest)); } catch { }
            nextCfg["binding"] = manifest.SettingBinding;
            if (!string.IsNullOrEmpty(codeHash)) nextCfg["codeHash"] = codeHash;
            nextCfg["__fromFile"] = true;
            if (ackEpoch > 0) nextCfg["__ackEpoch"] = ackEpoch;
            int pmAuto = ResolvePerfModeAutoTag(baseDir);
            if (pmAuto > 0) nextCfg["__pmAuto"] = pmAuto;
            string cfgJson = MiniJson.Stringify(nextCfg, false);
            string verJson = MiniJson.StringifyString(manifest.Version);
            string hashJson = MiniJson.StringifyString(codeHash);

            StringBuilder sb = new StringBuilder(cfgJson.Length + 768);
            sb.Append("(() => {\n    const nextCfg = ").Append(cfgJson)
                .Append(";\n    const api = window.__agPrism || window.__agClaudeStyle;\n    if (!api || api.version !== ").Append(verJson)
                .Append(" || typeof api.refreshConfig !== 'function') return { ok: false, refreshed: false };\n    if (").Append(hashJson)
                .Append(" && api.codeHash && api.codeHash !== ").Append(hashJson)
                .Append(
                    ") return { ok: false, refreshed: false };\n" +
                    "    if (nextCfg.__pmAuto) try { (window.__agDomBus || globalThis.__agDomBus)?.resolveAutoBootPerfMode?.(nextCfg, window); } catch {}\n" +
                    "    api.refreshConfig(nextCfg);\n" +
                    "    const liveState = typeof api.getState === 'function' ? api.getState() : null;\n" +
                    "    const e = (liveState && liveState.cfg) || nextCfg, w = window, de = document.documentElement;\n" +
                    "    try { w.__agPrismTelemetry?.sync?.(e); } catch {}\n" +
                    "    try { w.__agPrismEffortSlider?.sync?.(e); } catch {}\n" +
                    "    try { w.__agPrismThought?.sync?.(e); } catch {}\n" +
                    "    try { if (e && (e.inlineDiff === 'off' || e.inlineDiff === false)) w.__agPrismInlineDiff?.destroy?.(); else w.__agPrismInlineDiff?.sync?.(e); } catch {}\n" +
                    "    try { if (e.omniModule === 'off') w.__agPrismOmni?.destroy?.(); else w.__agPrismOmni?.sync?.(e, w.__agPrismOmniServerMeta || null); } catch {}\n" +
                    "    if (e && e.sidebarStudio !== 'on') {\n" +
                    "      try { w.__agPrismSidebar?.sync?.(e, w.__agPrismSidebarMeta || null); } catch {}\n" +
                    "      try { w.__agPrismSidebar?.destroy?.(); } catch {}\n" +
                    "      try { delete w.__agPrismSidebar; } catch {}\n" +
                    "      try { if (de) ['data-ag-prism-mode', 'data-ag-prism-chat-kind', 'data-ag-prism-chat-telemetry', 'data-ag-cs-space', 'data-ag-cs-space-palette', 'data-ag-cs-space-accent'].forEach((a) => de.removeAttribute(a)); } catch {}\n" +
                    "    } else {\n" +
                    "      try { w.__agPrismSidebar?.sync?.(e, w.__agPrismSidebarMeta || null); } catch {}\n" +
                    "    }\n" +
                    "    try { const hiMode = e.hostLocalization; const hiLang = e.language; const navL = String((typeof navigator !== 'undefined' && ((navigator.languages && navigator.languages[0]) || navigator.language)) || '').trim(); if (hiMode === 'off') window.__agPrismHostI18n?.setMode?.('off'); else if (hiMode === 'on') w.__agPrismHostI18n?.setMode?.('on'); else if ((hiLang && hiLang !== 'zh-CN' && hiLang !== 'tr' && hiLang !== 'vi' && hiLang !== 'pt-BR' && hiLang !== 'auto') || ((!hiLang || hiLang === 'auto') && navL && !/^(?:zh(?:$|-(?:cn|hans|sg)(?:-|$))|(?:tr|vi|pt)(?:$|-))/i.test(navL))) w.__agPrismHostI18n?.destroy?.(); else w.__agPrismHostI18n?.setMode?.('auto'); } catch {}\n" +
                    "    if (de) {\n" +
                    "      if (e && e.thoughtTranslate && e.thoughtTranslate !== 'off') de.setAttribute('data-ag-prism-thought-view', e.thoughtView === 'bilingual' ? 'bilingual' : 'immersive');\n" +
                    "      else de.removeAttribute('data-ag-prism-thought-view');\n" +
                    "      de.setAttribute('data-ag-prism-sidebar-studio', e && e.sidebarStudio === 'on' ? 'on' : 'off');\n" +
                    "      const pm = e && e.performanceMode, bus = w.__agPrismDomBus || w.__agDomBus || globalThis.__agDomBus;\n" +
                    "      if (bus?.applyPerformanceMode) { try { bus.applyPerformanceMode(pm, document, w); } catch {} }\n" +
                    "      else if (pm) de.setAttribute('data-ag-cs-perf-mode', pm === 'eco' ? 'performance' : pm === 'auto' ? 'balanced' : pm);\n" +
                    "    }\n" +
                    "    return { ok: true, refreshed: true, state: liveState };\n  })()"
                );
            return sb.ToString();
        }

        private static string ReadSafeFile(string dir, string rel)
        {
            string p = ResolveSafePluginFile(dir, rel);
            if (string.IsNullOrEmpty(p)) return "";
            try { return File.ReadAllText(p, Encoding.UTF8) ?? ""; } catch { return ""; }
        }

        private static string PrependParts(string dir, string s, string pfx, params string[] rels)
        {
            var c = new List<string>(rels.Length + 1);
            foreach (string r in rels) { string t = ReadSafeFile(dir, r.IndexOf('/') >= 0 ? r : pfx + r); if (!string.IsNullOrEmpty(t)) c.Add(t); }
            if (c.Count == 0) return s; c.Add(s); return string.Join(";\n", c);
        }

        public static string BuildOmniClientExpression(string baseDir, PluginManifest manifest)
        {
            string clientSource = ReadSafeFile(baseDir, "vendor/omni-viewer/omni-client.js");
            if (string.IsNullOrEmpty(clientSource)) return "";
            clientSource = PrependParts(baseDir, clientSource, "vendor/omni-viewer/", "omni-url-path.js", "omni-aux-overlay.js");
            Dictionary<string, object> config = ReadConfig(baseDir, manifest);
            string cfgJson = MiniJson.Stringify(config, false);
            string hashJson = MiniJson.StringifyString(ComputeHash(clientSource));
            StringBuilder sb = new StringBuilder(clientSource.Length + cfgJson.Length + 1024);
            sb.Append(
                "(() => {\n  const href = String((typeof location !== 'undefined' && location && location.href) || '');\n" +
                "  const ttl = String((typeof document !== 'undefined' && document && document.title) || '').trim();\n" +
                "  if (/^(?:untitled|launchpad)$/i.test(ttl) || /\\/launchpad(?:\\.html)?(?:[?#]|$)/i.test(href)) return { ok: false, skipped: true };\n" +
                "  if (/^(?:devtools|chrome|chrome-extension|edge|about|data|blob|plugin|agy-mcp-app|agy-browser-stream|agy-favicon):/i.test(href)) return { ok: false, skipped: true };\n" +
                "  if (/^https?:\\/\\/(127\\.0\\.0\\.1|localhost|\\[::1\\])(?::\\d+)?\\/(?:viewer|sandbox|stream|api)(?:[/?#]|$)/i.test(href)) return { ok: false, skipped: true };\n" +
                "  const bootCfg = ").Append(cfgJson).Append(";\n  const nextHash = ").Append(hashJson).Append(
                ";\n  const liveCfg = (window.__agPrism && typeof window.__agPrism.getState === 'function' && window.__agPrism.getState()?.cfg) || bootCfg;\n" +
                "  const serverMeta = window.__agPrismOmniServerMeta || null;\n  const prev = window.__agPrismOmni;\n" +
                "  const reused = Boolean(prev && prev.codeHash === nextHash && typeof prev.sync === 'function');\n" +
                "  if (!reused) {\n    try { prev?.destroy?.(); } catch {}\n    ").Append(clientSource).Append(
                "\n    if (window.__agPrismOmni && typeof window.__agPrismOmni === 'object') { try { window.__agPrismOmni.codeHash = nextHash; } catch {} }\n" +
                "  }\n  try { window.__agPrismOmni?.sync?.(liveCfg, serverMeta); } catch {}\n" +
                "  if (liveCfg && liveCfg.omniModule === 'off') return { ok: true, status: 'disabled' };\n" +
                "  return { ok: true, status: reused ? 'synced' : (window.__agPrismOmni ? 'mounted' : 'ready') };\n})()");
            return sb.ToString();
        }

        public const string ThoughtRemoveExpression =
            "(() => {\n" +
            "  try { window.__agPrismThought?.destroy?.(); } catch {}\n" +
            "  try { document.querySelectorAll?.('[data-testid=\"prism-thought-ai-config\"]')?.forEach?.((el) => el.remove()); } catch {}\n" +
            "  try { delete window.__agPrismThought; } catch {}\n" +
            "  try { delete globalThis.__agPrismThought; } catch {}\n" +
            "  try { delete window.__agPrismThoughtSettingsUi; } catch {}\n" +
            "  try { delete globalThis.__agPrismThoughtSettingsUi; } catch {}\n" +
            "  try {\n" +
            "    const sec = document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec');\n" +
            "    if (sec) {\n" +
            "      sec.__prismThoughtUiHandle = null;\n" +
            "      sec.__prismMountThoughtUi?.();\n" +
            "    }\n" +
            "  } catch {}\n" +
            "  return { ok: true, status: 'off' };\n" +
            "})()";

        public static bool ShouldEnableThought(Dictionary<string, object> cfg)
        {
            if (cfg == null) return false;
            Dictionary<string, object> reconciled = ReconcileConfigAliases(cfg);
            object rawObj;
            if (!reconciled.TryGetValue("thoughtTranslate", out rawObj)) return false;
            string rawStr = rawObj as string;
            if (string.IsNullOrEmpty(rawStr)) return false;
            string raw = rawStr.Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(raw) || raw == "off" || raw == "false" || raw == "0" || raw == "none")
            {
                return false;
            }
            return raw == "machine" || raw == "ai" || raw == "on" || raw == "auto";
        }

        public static string ResolveSafePluginFile(string pluginDir, string relPath)
        {
            if (string.IsNullOrEmpty(pluginDir) || string.IsNullOrEmpty(relPath)) return null;
            try
            {
                string rootFull = Path.GetFullPath(pluginDir).TrimEnd('\\', '/');
                if (string.IsNullOrEmpty(rootFull)) return null;
                string rootPrefix = rootFull + Path.DirectorySeparatorChar;
                string normalizedRel = relPath.Replace('/', Path.DirectorySeparatorChar).TrimStart('\\', '/');
                string fullPath = Path.GetFullPath(Path.Combine(rootFull, normalizedRel));
                if (!fullPath.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase)) return null;
                if (!File.Exists(fullPath)) return null;
                if (IsUnsafeReparsePoint(fullPath)) return null;
                string curDir = Path.GetDirectoryName(fullPath);
                while (!string.IsNullOrEmpty(curDir) &&
                       curDir.Length > rootFull.Length &&
                       curDir.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase))
                {
                    if (IsUnsafeReparsePoint(curDir)) return null;
                    string parent = Path.GetDirectoryName(curDir);
                    if (string.Equals(parent, curDir, StringComparison.OrdinalIgnoreCase)) break;
                    curDir = parent;
                }
                return fullPath;
            }
            catch
            {
                return null;
            }
        }

        public static string BuildThoughtExpression(string baseDir, PluginManifest manifest)
        {
            Dictionary<string, object> config = ReadConfig(baseDir, manifest);
            return BuildThoughtExpression(baseDir, config);
        }

        private const string SubchannelHostGuardPrefix =
            "(() => {\n" +
            "  try { if (window.self !== window.top) return { ok: false, status: 'skipped-subframe' }; } catch { return { ok: false, status: 'skipped-subframe' }; }\n" +
            "  const hasDomMarker = () => {\n" +
            "    try {\n" +
            "      if (document.body && document.body.classList && (document.body.classList.contains('theme-standalone') || document.body.classList.contains('monaco-workbench'))) return true;\n" +
            "      return Boolean(typeof document.querySelector === 'function' && document.querySelector('.agy-shell, .agy-home, [data-testid=\"aux-pane-split\"], [data-testid=\"conversation-view\"], [data-testid=\"agent-input-box\"], [data-testid=\"model-selector-trigger\"], .monaco-workbench'));\n" +
            "    } catch { return false; }\n" +
            "  };\n" +
            "  let needDomMarkerOnReady = false;\n" +
            "  let isPlainHttpLocalhost = false;\n" +
            "  try {\n" +
            "    const loc = typeof window !== 'undefined' && window.location;\n" +
            "    const href = loc && typeof loc.href === 'string' ? loc.href : '';\n" +
            "    if (href) {\n" +
            "      const low = href.toLowerCase();\n" +
            "      if (/^(?:devtools|data|chrome(?:-extension)?|edge|blob|plugin|agy-mcp-app|agy-browser-stream|agy-favicon):/.test(low)) return { ok: false, status: 'skipped-non-host' };\n" +
            "      if (low.startsWith('vscode-file://') || low.startsWith('app://') || low.startsWith('about:')) {\n" +
            "        const ttl = String(document.title || '').trim();\n" +
            "        if (/^(?:untitled|launchpad)$/i.test(ttl) || /\\/launchpad(?:\\.html)?(?:[?#]|$)/i.test(low)) return { ok: false, status: 'skipped-non-host' };\n" +
            "      }\n" +
            "      if (low.startsWith('http:') || low.startsWith('https:')) {\n" +
            "        const m = /^(https?):\\/\\/(127\\.0\\.0\\.1|localhost|\\[::1\\])(?::\\d+)?(\\/[^?#]*)?(?:[?#]|$)/i.exec(href);\n" +
            "        if (!m) return { ok: false, status: 'skipped-non-host' };\n" +
            "        const pathname = (m[3] || '/').toLowerCase();\n" +
            "        if (/^\\/(?:viewer(?:\\/|$)|sandbox(?:\\/|$)|stream(?:\\/|$)|api(?:\\/|$))/.test(pathname)) return { ok: false, status: 'skipped-non-host' };\n" +
            "        if (!hasDomMarker()) {\n" +
            "          isPlainHttpLocalhost = m[1].toLowerCase() === 'http';\n" +
            "          const rs = String(document.readyState || '');\n" +
            "          if (isPlainHttpLocalhost) { if (rs === 'loading') needDomMarkerOnReady = true; else return { ok: false, status: 'skipped-non-host' }; }\n" +
            "          else if (!/\\bantigravity\\b/i.test(String(document.title || ''))) { if (rs === 'loading') needDomMarkerOnReady = true; else return { ok: false, status: 'skipped-non-host' }; }\n" +
            "        }\n" +
            "      }\n" +
            "    }\n" +
            "  } catch {}\n";

        public static string BuildThoughtExpression(string pluginDir, Dictionary<string, object> cfg)
        {
            if (!ShouldEnableThought(cfg)) return "";
            string clientSource = ReadSafeFile(pluginDir, "vendor/thought-translator/thought-client.js");
            string settingsUiSource = ReadSafeFile(pluginDir, "vendor/thought-translator/thought-settings-ui.js");
            if (string.IsNullOrEmpty(clientSource) || string.IsNullOrEmpty(settingsUiSource)) return "";
            clientSource = PrependParts(pluginDir, clientSource, "vendor/thought-translator/", "vendor/thought-translator/tool-step-verbs.js", "thought-markdown-pills.js", "thought-stream-dom.js");

            Dictionary<string, object> bootCfg = new Dictionary<string, object>(ReconcileConfigAliases(cfg), StringComparer.Ordinal);
            object rawModeObj;
            string rawMode = (bootCfg.TryGetValue("thoughtTranslate", out rawModeObj) && rawModeObj is string)
                ? ((string)rawModeObj).Trim().ToLowerInvariant() : "";
            bootCfg["thoughtTranslate"] = (rawMode == "machine") ? "machine" : "ai";

            string bootCfgJson = MiniJson.Stringify(bootCfg, false);
            string codeHash = ComputeHash(clientSource + "\n" + settingsUiSource);
            string hashJson = MiniJson.StringifyString(codeHash);

            StringBuilder sb = new StringBuilder(clientSource.Length + settingsUiSource.Length + bootCfgJson.Length + 3072);
            sb.Append(SubchannelHostGuardPrefix).Append(
                "  const getSettingsSec = () => { try { return document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec') || null; } catch { return null; } };\n" +
                "  const cleanupThought = () => { try { "
            ).Append(ThoughtRemoveExpression).Append(
                "; } catch {} };\n" +
                "  const getLiveCfg = () => { try { const st = window.__agPrism?.getState?.(); return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null; } catch { return null; } };\n" +
                "  const bootCfg = ").Append(bootCfgJson).Append(";\n" +
                "  const initialLiveCfg = getLiveCfg();\n" +
                "  if (initialLiveCfg && initialLiveCfg.thoughtTranslate === 'off') { cleanupThought(); return { ok: true, status: 'off', skippedByLiveCfg: true }; }\n" +
                "  const targetHash = ").Append(hashJson).Append(";\n" +
                "  const mountOrReuse = () => {\n" +
                "    if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) return { ok: false, status: 'skipped-non-host' };\n" +
                "    const liveCfg = getLiveCfg();\n" +
                "    if (liveCfg && liveCfg.thoughtTranslate === 'off') { cleanupThought(); return { ok: true, status: 'off', skippedByLiveCfg: true }; }\n" +
                "    const effectiveCfg = liveCfg || bootCfg;\n" +
                "    const existingThought = window.__agPrismThought;\n" +
                "    const existingUi = window.__agPrismThoughtSettingsUi || globalThis.__agPrismThoughtSettingsUi;\n" +
                "    if (existingThought && existingThought.__prismCodeHash === targetHash && existingUi && existingUi.__prismCodeHash === targetHash) {\n" +
                "      try { existingThought.sync?.(effectiveCfg); } catch {}\n" +
                "      try { window.__agPrism?.syncAbsorbed?.(); } catch {}\n" +
                "      try { getSettingsSec()?.__prismMountThoughtUi?.(); } catch {}\n" +
                "      return { ok: true, reused: true, codeHash: targetHash };\n" +
                "    }\n" +
                "    cleanupThought();\n" +
                "    ;").Append(clientSource).Append(";\n" +
                "    ;").Append(settingsUiSource).Append(";\n" +
                "    const mountedThought = window.__agPrismThought || globalThis.__agPrismThought;\n" +
                "    const mountedUi = window.__agPrismThoughtSettingsUi || globalThis.__agPrismThoughtSettingsUi;\n" +
                "    if (mountedThought && typeof mountedThought === 'object') { mountedThought.__prismCodeHash = targetHash; try { window.__agPrismThought = mountedThought; } catch {} try { globalThis.__agPrismThought = mountedThought; } catch {} }\n" +
                "    if (mountedUi && typeof mountedUi === 'object') { mountedUi.__prismCodeHash = targetHash; try { window.__agPrismThoughtSettingsUi = mountedUi; } catch {} try { globalThis.__agPrismThoughtSettingsUi = mountedUi; } catch {} }\n" +
                "    try { mountedThought?.sync?.(effectiveCfg); } catch {}\n" +
                "    try { window.__agPrism?.syncAbsorbed?.(); } catch {}\n" +
                "    try { getSettingsSec()?.__prismMountThoughtUi?.(); } catch {}\n" +
                "    return { ok: true, status: 'mounted', codeHash: targetHash };\n" +
                "  };\n" +
                "  if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {\n" +
                "    document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });\n" +
                "    return { ok: true, status: 'deferred', codeHash: targetHash };\n" +
                "  }\n" +
                "  return mountOrReuse();\n" +
                "})()");
            return sb.ToString();
        }

        public const string InlineDiffRemoveExpression =
            "(() => {\n" +
            "  try { window.__agPrismInlineDiff?.destroy?.(); } catch {}\n" +
            "  try { document.getElementById?.('ag-prism-inline-diff-css')?.remove?.(); } catch {}\n" +
            "  try { document.querySelectorAll?.('.ag-cs-inline-diff-box, .ag-cs-diff-ctx-menu')?.forEach?.((el) => el.remove()); } catch {}\n" +
            "  try { delete window.__agPrismInlineDiff; } catch {}\n" +
            "  try { delete globalThis.__agPrismInlineDiff; } catch {}\n" +
            "  try { delete window.__agPrismInlineDiffFactory; } catch {}\n" +
            "  try { delete globalThis.__agPrismInlineDiffFactory; } catch {}\n" +
            "  try { delete window.__agPrismInlineDiffResolve; } catch {}\n" +
            "  return { ok: true, status: 'off' };\n" +
            "})()";

        public static bool ShouldEnableInlineDiff(Dictionary<string, object> cfg)
        {
            if (cfg == null) return true;
            Dictionary<string, object> reconciled = ReconcileConfigAliases(cfg);
            object rawObj;
            if (!reconciled.TryGetValue("inlineDiff", out rawObj) || rawObj == null) return true;
            if (rawObj is bool) return (bool)rawObj;
            string rawStr = rawObj as string;
            if (string.IsNullOrEmpty(rawStr)) return true;
            string raw = rawStr.Trim().ToLowerInvariant();
            return raw != "off" && raw != "false" && raw != "0" && raw != "none";
        }

        public static string BuildInlineDiffExpression(string baseDir, PluginManifest manifest)
        {
            Dictionary<string, object> config = ReadConfig(baseDir, manifest);
            return BuildInlineDiffExpression(baseDir, config);
        }

        public static string BuildInlineDiffExpression(string pluginDir, Dictionary<string, object> cfg)
        {
            if (!ShouldEnableInlineDiff(cfg)) return "";
            string clientSource = ReadSafeFile(pluginDir, "vendor/inline-diff/inline-diff-client.js");
            if (string.IsNullOrEmpty(clientSource)) return "";
            clientSource = PrependParts(pluginDir, clientSource, "vendor/inline-diff/", "inline-diff-styles.js", "inline-diff-renderer.js");

            Dictionary<string, object> bootCfg = ReconcileConfigAliases(cfg);
            string bootCfgJson = MiniJson.Stringify(bootCfg, false);
            string codeHash = ComputeHash(clientSource);
            string hashJson = MiniJson.StringifyString(codeHash);

            StringBuilder sb = new StringBuilder(clientSource.Length + bootCfgJson.Length + 2560);
            sb.Append(SubchannelHostGuardPrefix).Append(
                "  const cleanupInlineDiff = () => { try { "
            ).Append(InlineDiffRemoveExpression).Append(
                "; } catch {} };\n" +
                "  const getLiveCfg = () => { try { const st = window.__agPrism?.getState?.(); return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null; } catch { return null; } };\n" +
                "  const bootCfg = ").Append(bootCfgJson).Append(";\n" +
                "  const targetHash = ").Append(hashJson).Append(";\n" +
                "  const mountOrReuse = () => {\n" +
                "    if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) return { ok: false, status: 'skipped-non-host' };\n" +
                "    const liveCfg = getLiveCfg();\n" +
                "    if (liveCfg && (liveCfg.inlineDiff === 'off' || liveCfg.inlineDiff === false)) { cleanupInlineDiff(); return { ok: true, status: 'off', skippedByLiveCfg: true }; }\n" +
                "    const effectiveCfg = liveCfg || bootCfg;\n" +
                "    const existing = window.__agPrismInlineDiff || globalThis.__agPrismInlineDiff;\n" +
                "    if (existing && !existing.getDebugState?.()?.destroyed && existing.__prismCodeHash === targetHash && typeof existing.sync === 'function') {\n" +
                "      try { existing.sync(effectiveCfg); } catch {}\n" +
                "      return { ok: true, reused: true, codeHash: targetHash };\n" +
                "    }\n" +
                "    cleanupInlineDiff();\n" +
                "    ;").Append(clientSource).Append(";\n" +
                "    let mounted = window.__agPrismInlineDiff || globalThis.__agPrismInlineDiff;\n" +
                "    const factory = window.__agPrismInlineDiffFactory || globalThis.__agPrismInlineDiffFactory;\n" +
                "    if (!mounted && typeof factory === 'function') { try { mounted = factory({ window, document }); } catch {} }\n" +
                "    if (mounted && typeof mounted === 'object') { mounted.__prismCodeHash = targetHash; try { window.__agPrismInlineDiff = mounted; } catch {} try { globalThis.__agPrismInlineDiff = mounted; } catch {} }\n" +
                "    if (typeof factory === 'function') { try { window.__agPrismInlineDiffFactory = factory; } catch {} try { globalThis.__agPrismInlineDiffFactory = factory; } catch {} }\n" +
                "    try { mounted?.sync?.(effectiveCfg); } catch {}\n" +
                "    return { ok: true, status: 'mounted', codeHash: targetHash };\n" +
                "  };\n" +
                "  if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {\n" +
                "    document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });\n" +
                "    return { ok: true, status: 'deferred', codeHash: targetHash };\n" +
                "  }\n" +
                "  return mountOrReuse();\n" +
                "})()");
            return sb.ToString();
        }

        public static string BuildInjectExpression(string baseDir, PluginManifest manifest)
        {
            Dictionary<string, object> initCfg = new Dictionary<string, object>(ReadConfig(baseDir, manifest), StringComparer.Ordinal);
            string css = File.ReadAllText(Path.Combine(baseDir, "style.css"), Encoding.UTF8);
            if (css.IndexOf("--ag-prism-bg-canvas", StringComparison.Ordinal) < 0) { string tok = ReadSafeFile(baseDir, "src/theme/prism-theme-tokens.css"); if (!string.IsNullOrEmpty(tok)) css = tok + "\n" + css; }
            string bundle = ReadRuntimeBundle(baseDir, manifest);
            string codeHash = ComputeHash(bundle);
            initCfg["binding"] = manifest.SettingBinding;
            initCfg["codeHash"] = codeHash;
            initCfg["__fromFile"] = true;
            int pmAuto = ResolvePerfModeAutoTag(baseDir);
            if (pmAuto > 0) initCfg["__pmAuto"] = pmAuto;

            string styleIdJson = MiniJson.StringifyString(manifest.StyleId);
            string verJson = MiniJson.StringifyString(manifest.Version);
            StringBuilder sb = new StringBuilder(css.Length + bundle.Length + 4608);
            sb.Append("(() => {\n    const css = ").Append(MiniJson.StringifyString(css)).Append(
                ";\n    const migrateLegacyStorage = () => {\n      try {\n" +
                "        if (typeof localStorage === 'undefined' || !localStorage) return;\n" +
                "        const legacyRaw = localStorage.getItem('ag-claude-style:config');\n" +
                "        const v3Raw = localStorage.getItem('agClaudeStyle.settings.v3');\n" +
                "        const prismRaw = localStorage.getItem('ag-prism:config');\n" +
                "        if (!prismRaw && (legacyRaw || v3Raw)) localStorage.setItem('ag-prism:config', legacyRaw || v3Raw);\n" +
                "        if (!v3Raw && (prismRaw || legacyRaw)) localStorage.setItem('agClaudeStyle.settings.v3', prismRaw || legacyRaw);\n" +
                "      } catch {}\n    };\n" +
                "    const cleanupLegacyResidue = () => {\n" +
                "      try { const oldStyle = document.getElementById('ag-claude-style-css'); if (oldStyle) oldStyle.remove(); } catch {}\n" +
                "      try { const oldApi = window.__agClaudeStyle; if (oldApi && (!window.__agPrism || Number(oldApi.version) <= 2)) { if (typeof oldApi.destroy === 'function') oldApi.destroy(); delete window.__agClaudeStyle; } } catch {}\n" +
                "    };\n    const applyStyle = () => {\n      const targetParent = document.head || document.documentElement;\n" +
                "      if (!targetParent) return;\n      cleanupLegacyResidue();\n      let style = document.getElementById("
            ).Append(styleIdJson).Append(");\n      if (!style) { style = document.createElement('style'); style.id = ").Append(styleIdJson).Append(
                "; }\n      if (style.textContent !== css) { style.textContent = css; style.removeAttribute?.('data-ag-cs-flat'); }\n" +
                "      if (style.parentNode !== targetParent || targetParent.lastElementChild !== style) targetParent.appendChild(style);\n" +
                "    };\n\n    let status = 'ok';\n    let mounted = false;\n    const stripForeignMount = () => {\n" +
                "      try { window.__agPrismTelemetry?.destroy?.(); } catch {}\n" +
                "      try { window.__agPrismEffortSlider?.destroy?.(); } catch {}\n" +
                "      try { window.__agPrismThought?.destroy?.(); } catch {}\n" +
                "      try { document.querySelectorAll?.('[data-testid=\"prism-thought-ai-config\"]')?.forEach?.((el) => el.remove()); } catch {}\n" +
                "      try { window.__agPrismInlineDiff?.destroy?.(); } catch {}\n" +
                "      try { document.querySelectorAll?.('.ag-cs-inline-diff-box, .ag-cs-diff-ctx-menu')?.forEach?.((el) => el.remove()); } catch {}\n" +
                "      try { window.__agPrismOmni?.destroy?.(); } catch {}\n" +
                "      try { window.__agPrismContextMenu?.destroy?.(); } catch {}\n" +
                "      try { document.querySelectorAll?.('.ag-cs-ctx-menu, .ag-cs-ctx-toast')?.forEach?.((el) => el.remove()); } catch {}\n" +
                "      try { window.__agPrismHostI18n?.destroy?.(); document.documentElement?.removeAttribute?.('data-ag-prism-host-i18n'); } catch {}\n" +
                "      try { document.documentElement?.removeAttribute?.('data-ag-cs-model-menu'); document.querySelectorAll?.('[data-ag-cs-aux-dual],[data-ag-cs-model-overlay]').forEach((el) => { el.removeAttribute('data-ag-cs-aux-dual'); el.removeAttribute('data-ag-cs-model-overlay'); }); } catch {}\n" +
                "      try { window.__agPrism?.destroy?.(); } catch {}\n      try { document.getElementById("
            ).Append(styleIdJson).Append(
                ")?.remove(); } catch {}\n" +
                "      try { document.getElementById('ag-claude-style-css')?.remove(); document.getElementById('ag-prism-settings-v101-css')?.remove(); document.getElementById('ag-prism-omni-css')?.remove(); document.getElementById('ag-prism-inline-diff-css')?.remove(); } catch {}\n" +
                "      delete window.__agPrismThought; delete window.__agPrismThoughtSettingsUi; delete globalThis.__agPrismThoughtSettingsUi; delete window.__agPrismInlineDiff; delete globalThis.__agPrismInlineDiff; delete window.__agPrismInlineDiffFactory; delete globalThis.__agPrismInlineDiffFactory; delete window.__agPrismInlineDiffResolve; delete window.__agPrismOmni; delete window.__agPrismContextMenu; delete globalThis.__agPrismContextMenu; delete window.__agPrism; delete window.__agClaudeStyle;\n" +
                "    };\n    const hasDomWorkbenchMarkers = () => {\n      try {\n" +
                "        if (document.body?.classList && (document.body.classList.contains('theme-standalone') || document.body.classList.contains('monaco-workbench'))) return true;\n" +
                "        return Boolean(document.querySelector('.agy-shell, .agy-home, [data-testid=\"aux-pane-split\"], [data-testid=\"conversation-view\"], [data-testid=\"agent-input-box\"], [data-testid=\"model-selector-trigger\"], .monaco-workbench'));\n" +
                "      } catch { return false; }\n    };\n    const checkHostIdentity = () => {\n      try {\n" +
                "        const href = String((typeof window !== 'undefined' && window.location && window.location.href) || '');\n" +
                "        if (!href) return 'ok';\n        const low = href.toLowerCase();\n" +
                "        if (/^(?:devtools|data|chrome(?:-extension)?|edge|blob|plugin|agy-mcp-app|agy-browser-stream|agy-favicon):/.test(low)) return 'reject';\n" +
                "        const ttl = String(document.title || '').trim();\n" +
                "        const bareAux = /^(?:untitled|launchpad)$/i.test(ttl) || /(?:^|\\/)launchpad(?:\\.html)?(?:[?#]|$)/i.test(href);\n" +
                "        if (low.startsWith('vscode-file://') || low.startsWith('app://') || low.startsWith('about:')) return bareAux ? 'reject' : 'ok';\n" +
                "        if (bareAux) return 'reject';\n" +
                "        const m = /^(https?):\\/\\/(127\\.0\\.0\\.1|localhost|\\[::1\\])(?::\\d+)?(\\/[^?#]*)?(?:[?#]|$)/i.exec(href);\n" +
                "        if (!m) return low.startsWith('http:') || low.startsWith('https:') ? 'reject' : 'ok';\n" +
                "        const pathname = (m[3] || '/').toLowerCase();\n" +
                "        if (/^\\/(?:viewer(?:\\/|$)|sandbox(?:\\/|$)|stream(?:\\/|$)|api(?:\\/|$))/.test(pathname)) return 'reject';\n" +
                "        if (hasDomWorkbenchMarkers()) return 'ok';\n        const rs = String(document.readyState || '');\n" +
                "        if (m[1].toLowerCase() === 'http') return rs === 'loading' ? 'defer' : 'reject';\n" +
                "        if (/\\bantigravity\\b/i.test(ttl)) return 'ok';\n        return rs === 'complete' ? 'reject' : 'ok';\n" +
                "      } catch { return 'ok'; }\n    };\n    const mount = () => {\n      if (mounted || !document.documentElement) return;\n" +
                "      const hostVerdict = checkHostIdentity();\n" +
                "      if (hostVerdict === 'reject') { status = 'skipped-non-host'; stripForeignMount(); return; }\n" +
                "      if (hostVerdict === 'defer') { status = 'deferred'; document.addEventListener('DOMContentLoaded', () => mount(), { once: true }); return; }\n" +
                "      mounted = true;\n      try {\n        cleanupLegacyResidue();\n        if (!window.__agPrismRepoBridge) {\n" +
                "          const fn = (a) => Promise.resolve({ ok: false, offline: true, action: typeof a === 'string' ? a : (a && a.action) || 'status', noRemote: true, hasRemote: false, branch: 'local', commit: "
            ).Append(verJson).Append(", shortHash: ").Append(verJson).Append(
                " });\n          fn.call = fn; fn.request = fn; fn.status = () => fn('status'); fn.pull = () => fn('pull'); fn.sync = () => fn('pull'); fn.resolve = () => {};\n" +
                "          window.__agPrismRepoBridge = fn;\n        }\n" +
                "        if (document.head) applyStyle();\n        else document.addEventListener('DOMContentLoaded', applyStyle, { once: true });\n        const bootCfg = "
            ).Append(MiniJson.Stringify(initCfg, false)).Append(
                ";\n        const existingPrism = window.__agPrism || window.__agClaudeStyle;\n" +
                "        const autoPm = () => { try { (window.__agDomBus || globalThis.__agDomBus)?.resolveAutoBootPerfMode?.(bootCfg, window); } catch {} };\n" +
                "        const bundleUnchanged = Boolean(\n          existingPrism &&\n          existingPrism.version === "
            ).Append(verJson).Append(
                " &&\n          existingPrism.codeHash === bootCfg.codeHash &&\n          typeof existingPrism.refreshConfig === 'function'\n        );\n" +
                "        if (bundleUnchanged) {\n          autoPm();\n          existingPrism.refreshConfig(bootCfg);\n        } else {\n" +
                "          try { existingPrism?.destroy?.(); } catch {}\n" +
                "          try { window.__agPrismTelemetry?.destroy?.(); } catch {}\n" +
                "          try { window.__agPrismEffortSlider?.destroy?.(); } catch {}\n" +
                "          try { window.__agPrismThought?.destroy?.(); } catch {}\n" +
                "          try { window.__agPrismOmni?.destroy?.(); } catch {}\n" +
                "          try { window.__agPrismContextMenu?.destroy?.(); } catch {}\n" +
                "          try { document.querySelectorAll?.('[data-ag-prism-fallback=\"1\"]').forEach((n) => n.remove()); } catch {}\n          "
            ).Append(bundle).Append(
                "\n          autoPm();\n          if (typeof globalThis.__agCsUiMain === 'function') {\n            globalThis.__agCsUiMain(bootCfg);\n          }\n        }\n" +
                "        migrateLegacyStorage();\n" +
                "        if (window.__agClaudeStyle && !window.__agPrism) window.__agPrism = window.__agClaudeStyle;\n" +
                "        else if (window.__agPrism) window.__agClaudeStyle = window.__agPrism;\n" +
                "        const liveState = window.__agPrism && typeof window.__agPrism.getState === 'function' ? window.__agPrism.getState() : null;\n" +
                "        const effectiveCfg = (liveState && liveState.cfg) || bootCfg;\n" +
                "        try { window.__agPrismTelemetry?.sync?.(effectiveCfg); } catch {}\n" +
                "        try { window.__agPrismEffortSlider?.sync?.(effectiveCfg); } catch {}\n" +
                "        try { window.__agPrismThought?.sync?.(effectiveCfg); } catch {}\n" +
                "        try { if (effectiveCfg.omniModule === 'off') window.__agPrismOmni?.destroy?.(); else window.__agPrismOmni?.sync?.(effectiveCfg, window.__agPrismOmniServerMeta || null); } catch {}\n" +
                "        if (document.documentElement && !document.documentElement.hasAttribute('data-ag-prism')) document.documentElement.setAttribute('data-ag-prism', "
            ).Append(verJson).Append(
                ");\n      } catch (e) {\n        status = 'error: ' + (e && e.message ? e.message : String(e));\n" +
                "        if (typeof console !== 'undefined' && console.error) console.error('[obsidian-prism] init error:', e);\n" +
                "      }\n    };\n\n    if (document.documentElement) mount();\n    else {\n      status = 'deferred';\n" +
                "      const onReady = () => { if (document.documentElement) { document.removeEventListener('readystatechange', onReady); document.removeEventListener('DOMContentLoaded', onReady); mount(); } };\n" +
                "      document.addEventListener('readystatechange', onReady);\n      document.addEventListener('DOMContentLoaded', onReady);\n    }\n" +
                "    const api = window.__agPrism || window.__agClaudeStyle;\n    const st = api && typeof api.getState === 'function' ? api.getState() : null;\n" +
                "    return { version: "
            ).Append(verJson).Append(", status, state: st };\n  })()");
            return sb.ToString();
        }

        public static string ShortTitle(CdpPageInfo page)
        {
            string t = !string.IsNullOrEmpty(page.Title) ? page.Title : (page.Url ?? "");
            return t.Length > 60 ? t.Substring(0, 57) + "..." : t;
        }

        private static string GetStr(Dictionary<string, object> d, string k)
        {
            object v;
            if (d.TryGetValue(k, out v) && v is string) return (string)v;
            return null;
        }
    }
}
