using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace AgyClaudeStyle
{
    public class WindowsLnkInfo
    {
        public uint Flags;
        public bool IsUnicode;
        public bool HasArguments;
        public string TargetPath;
        public string Arguments;
        public string Name;
        public string RelativePath;
        public string WorkingDir;
        public string IconLocation;
        public int StringDataStart;
        public int ArgsStart;
        public int ArgsEnd;
        public int ExtraDataStart;
    }

    // 纯 C# MS-SHLLINK 读写器与 ShellLink COM 创建器
    public static class WindowsLnkCodec
    {
        public const int HeaderSize = 0x4C;
        public const int MaxFileBytes = 1024 * 1024;

        private const uint FlagHasIdList = 0x00000001u;
        private const uint FlagHasLinkInfo = 0x00000002u;
        private const uint FlagHasName = 0x00000004u;
        private const uint FlagHasRelativePath = 0x00000008u;
        private const uint FlagHasWorkingDir = 0x00000010u;
        private const uint FlagHasArguments = 0x00000020u;
        private const uint FlagHasIconLocation = 0x00000040u;
        private const uint FlagIsUnicode = 0x00000080u;

        private static readonly byte[] LnkClsid = new byte[]
        {
            0x01, 0x14, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00,
            0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46
        };

        [ComImport]
        [Guid("00021401-0000-0000-C000-000000000046")]
        private class ShellLinkCoClass
        {
        }

        [ComImport]
        [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        [Guid("000214F9-0000-0000-C000-000000000046")]
        private interface IShellLinkW
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cchMaxPath, IntPtr pfd, uint fFlags);
            void GetIDList(out IntPtr ppidl);
            void SetIDList(IntPtr pidl);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cchMaxName);
            void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cchMaxPath);
            void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cchMaxPath);
            void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
            void GetHotkey(out short pwHotkey);
            void SetHotkey(short wHotkey);
            void GetShowCmd(out int piShowCmd);
            void SetShowCmd(int iShowCmd);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cchIconPath, out int piIcon);
            void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string pszIconPath, int iIcon);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string pszPathRel, uint dwReserved);
            void Resolve(IntPtr hwnd, uint fFlags);
            void SetPath([MarshalAs(UnmanagedType.LPWStr)] string pszFile);
        }

        private static ushort ReadUInt16LE(byte[] buf, int offset) { return (ushort)(buf[offset] | (buf[offset + 1] << 8)); }
        private static uint ReadUInt32LE(byte[] buf, int offset) { return (uint)(buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16) | (buf[offset + 3] << 24)); }
        private static void WriteUInt16LE(byte[] buf, int offset, ushort val) { buf[offset] = (byte)(val & 0xFF); buf[offset + 1] = (byte)((val >> 8) & 0xFF); }
        private static void WriteUInt32LE(byte[] buf, int offset, uint val) {
            buf[offset] = (byte)(val & 0xFF); buf[offset + 1] = (byte)((val >> 8) & 0xFF);
            buf[offset + 2] = (byte)((val >> 16) & 0xFF); buf[offset + 3] = (byte)((val >> 24) & 0xFF);
        }
        private static bool HasNonAscii(string text) {
            if (string.IsNullOrEmpty(text)) return false;
            for (int i = 0; i < text.Length; i++) if (text[i] > 0x7F) return true;
            return false;
        }
        private static string ReadNullTerminatedAnsi(byte[] buf, int start, int limit) {
            if (start < 0 || start >= limit || limit > buf.Length) return "";
            int end = start;
            while (end < limit && buf[end] != 0) end++;
            return end <= start ? "" : Encoding.Default.GetString(buf, start, end - start);
        }
        private static string ReadNullTerminatedUtf16LE(byte[] buf, int start, int limit) {
            if (start < 0 || start + 1 >= limit || limit > buf.Length) return "";
            int end = start;
            while (end + 1 < limit && (buf[end] != 0 || buf[end + 1] != 0)) end += 2;
            return end <= start ? "" : Encoding.Unicode.GetString(buf, start, end - start);
        }
        private static string JoinPathParts(string basePart, string suffix) {
            string b = basePart ?? "", s = suffix ?? "";
            if (b.Length == 0) return s;
            if (s.Length == 0) return b;
            if (b.EndsWith("\\", StringComparison.Ordinal) || b.EndsWith("/", StringComparison.Ordinal) ||
                s.StartsWith("\\", StringComparison.Ordinal) || s.StartsWith("/", StringComparison.Ordinal)) return b + s;
            return b + "\\" + s;
        }
        private static string ResolveRelativeTarget(string lnkPath, string relativePath) {
            if (string.IsNullOrEmpty(relativePath)) return "";
            if (string.IsNullOrEmpty(lnkPath)) return relativePath;
            try {
                string dir = Path.GetDirectoryName(lnkPath);
                if (!string.IsNullOrEmpty(dir)) return Path.GetFullPath(Path.Combine(dir, relativePath));
            } catch { }
            return relativePath;
        }

        private static string ExtractTargetFromLinkInfo(byte[] buf, int baseOff, int liLen)
        {
            if (liLen < 0x1C || baseOff + liLen > buf.Length) return "";
            uint liSizeU = ReadUInt32LE(buf, baseOff);
            uint liHeaderSizeU = ReadUInt32LE(buf, baseOff + 4);
            uint liFlags = ReadUInt32LE(buf, baseOff + 8);
            if (liSizeU < 0x1Cu || liHeaderSizeU < 0x1Cu || liSizeU > (uint)liLen) return "";
            int liSize = (int)liSizeU;
            int liHeaderSize = (int)liHeaderSizeU;
            int liEnd = baseOff + liSize;

            bool hasUniOffsets = liHeaderSize >= 0x24 && liSize >= 0x24;
            uint commonSuffixOffU = ReadUInt32LE(buf, baseOff + 24);
            string commonSuffix = "";
            if (hasUniOffsets)
            {
                uint commonSuffixUniOffU = ReadUInt32LE(buf, baseOff + 32);
                if (commonSuffixUniOffU >= (uint)liHeaderSize && commonSuffixUniOffU < (uint)liSize)
                {
                    commonSuffix = ReadNullTerminatedUtf16LE(buf, baseOff + (int)commonSuffixUniOffU, liEnd);
                }
            }
            if (commonSuffix.Length == 0 && commonSuffixOffU >= (uint)liHeaderSize && commonSuffixOffU < (uint)liSize)
            {
                commonSuffix = ReadNullTerminatedAnsi(buf, baseOff + (int)commonSuffixOffU, liEnd);
            }

            if ((liFlags & 0x01u) != 0)
            {
                string localBase = "";
                if (hasUniOffsets)
                {
                    uint localBaseUniOffU = ReadUInt32LE(buf, baseOff + 28);
                    if (localBaseUniOffU >= (uint)liHeaderSize && localBaseUniOffU < (uint)liSize)
                    {
                        localBase = ReadNullTerminatedUtf16LE(buf, baseOff + (int)localBaseUniOffU, liEnd);
                    }
                }
                if (localBase.Length == 0)
                {
                    uint localBaseOffU = ReadUInt32LE(buf, baseOff + 16);
                    if (localBaseOffU >= (uint)liHeaderSize && localBaseOffU < (uint)liSize)
                    {
                        localBase = ReadNullTerminatedAnsi(buf, baseOff + (int)localBaseOffU, liEnd);
                    }
                }
                if (localBase.Length > 0) return JoinPathParts(localBase, commonSuffix);
            }

            if ((liFlags & 0x02u) != 0)
            {
                uint cnrlOffU = ReadUInt32LE(buf, baseOff + 20);
                if (cnrlOffU >= (uint)liHeaderSize && cnrlOffU + 20u <= (uint)liSize)
                {
                    int cnrlAbs = baseOff + (int)cnrlOffU;
                    uint cnrlSizeU = ReadUInt32LE(buf, cnrlAbs);
                    if (cnrlSizeU >= 20u && cnrlOffU + cnrlSizeU <= (uint)liSize)
                    {
                        int cnrlEnd = cnrlAbs + (int)cnrlSizeU;
                        uint netNameOffU = ReadUInt32LE(buf, cnrlAbs + 8);
                        string netName = "";
                        if (netNameOffU > 0x14u && cnrlAbs + 24 <= cnrlEnd)
                        {
                            uint netNameUniOffU = ReadUInt32LE(buf, cnrlAbs + 20);
                            if (netNameUniOffU > 0u && netNameUniOffU < cnrlSizeU)
                            {
                                netName = ReadNullTerminatedUtf16LE(buf, cnrlAbs + (int)netNameUniOffU, cnrlEnd);
                            }
                        }
                        if (netName.Length == 0 && netNameOffU >= 20u && netNameOffU < cnrlSizeU)
                        {
                            netName = ReadNullTerminatedAnsi(buf, cnrlAbs + (int)netNameOffU, cnrlEnd);
                        }
                        if (netName.Length > 0) return JoinPathParts(netName, commonSuffix);
                    }
                }
            }
            return "";
        }

        private static string ExtractTargetFromExtraData(byte[] buf, int startOff, int endOff) {
            if (startOff < 0 || endOff > buf.Length || endOff - startOff < 4) return "";
            int off = startOff;
            while (off + 4 <= endOff) {
                uint blockSizeU = ReadUInt32LE(buf, off);
                if (blockSizeU < 4u || blockSizeU > (uint)(endOff - off)) break;
                int blockSize = (int)blockSizeU;
                // EnvironmentVariableDataBlock (MS-SHLLINK 2.5.4)
                if (blockSize >= 8 && ReadUInt32LE(buf, off + 4) == 0xA0000001u && blockSize >= 0x0314) {
                    string uni = ReadNullTerminatedUtf16LE(buf, off + 268, off + 268 + 520);
                    if (uni.Length > 0) return Environment.ExpandEnvironmentVariables(uni);
                    string ansi = ReadNullTerminatedAnsi(buf, off + 8, off + 8 + 260);
                    if (ansi.Length > 0) return Environment.ExpandEnvironmentVariables(ansi);
                }
                off += blockSize;
            }
            return "";
        }
        private static bool IsDriveSpec(string s) {
            if (string.IsNullOrEmpty(s) || (s.Length != 2 && s.Length != 3)) return false;
            char c0 = s[0];
            bool isAlpha = (c0 >= 'A' && c0 <= 'Z') || (c0 >= 'a' && c0 <= 'z');
            return isAlpha && s[1] == ':' && (s.Length == 2 || s[2] == '\\');
        }
        private static string ExtractTargetFromIdList(byte[] buf, int startOff, int len) {
            if (len < 4 || startOff < 0 || startOff + len > buf.Length) return "";
            int endOff = startOff + len, off = startOff;
            string drive = "";
            List<string> segments = new List<string>();
            while (off + 2 <= endOff) {
                ushort itemSize = ReadUInt16LE(buf, off);
                if (itemSize < 3 || off + itemSize > endOff) break;
                int itemEnd = off + itemSize;
                byte type = buf[off + 2];
                if (type >= 0x20 && type <= 0x2F && itemSize >= 6) {
                    string drv = ReadNullTerminatedAnsi(buf, off + 3, itemEnd).Trim();
                    if (IsDriveSpec(drv)) drive = drv.EndsWith("\\", StringComparison.Ordinal) ? drv : (drv + "\\");
                } else if (type >= 0x30 && type <= 0x3F && itemSize >= 16) {
                    string name = "";
                    if (itemSize >= 20) {
                        ushort extOff = ReadUInt16LE(buf, itemEnd - 2);
                        if (extOff >= 14 && extOff + 10 <= itemSize - 2) {
                            int extAbs = off + extOff;
                            ushort extSize = ReadUInt16LE(buf, extAbs), extVer = ReadUInt16LE(buf, extAbs + 2);
                            if (ReadUInt32LE(buf, extAbs + 4) == 0xBEEF0004u && extSize >= 16 && extOff + extSize <= itemSize) {
                                int nameOff = extVer == 3 ? extAbs + 20 : (extVer == 7 ? extAbs + 38 : (extVer == 8 ? extAbs + 42 : (extVer >= 9 ? extAbs + 46 : 0)));
                                if (nameOff > 0 && nameOff + 2 <= extAbs + extSize) name = ReadNullTerminatedUtf16LE(buf, nameOff, extAbs + extSize);
                            }
                        }
                    }
                    if (name.Length == 0) name = (type & 0x04) != 0 ? ReadNullTerminatedUtf16LE(buf, off + 14, itemEnd) : ReadNullTerminatedAnsi(buf, off + 14, itemEnd);
                    if (name.Length > 0) segments.Add(name);
                }
                off += itemSize;
            }
            return (drive.Length == 0 || segments.Count == 0) ? "" : drive + string.Join("\\", segments.ToArray());
        }

        public static WindowsLnkInfo ParseBuffer(byte[] buf, string lnkPath = "")
        {
            if (buf == null || buf.Length < HeaderSize)
            {
                throw new InvalidDataException("Invalid .lnk file: shorter than 76-byte ShellLinkHeader");
            }
            if (buf.Length > MaxFileBytes)
            {
                throw new InvalidDataException("Invalid .lnk file: exceeds max allowed size");
            }
            uint headerSize = ReadUInt32LE(buf, 0);
            if (headerSize != (uint)HeaderSize)
            {
                throw new InvalidDataException("Invalid .lnk HeaderSize: 0x" + headerSize.ToString("X"));
            }
            for (int i = 0; i < LnkClsid.Length; i++)
            {
                if (buf[4 + i] != LnkClsid[i])
                {
                    throw new InvalidDataException("Invalid .lnk LinkCLSID");
                }
            }

            uint flags = ReadUInt32LE(buf, 20);
            bool isUnicode = (flags & FlagIsUnicode) != 0;
            int offset = HeaderSize;

            int idListPayloadStart = -1;
            int idListPayloadLen = 0;
            if ((flags & FlagHasIdList) != 0)
            {
                if (offset + 2 > buf.Length) throw new InvalidDataException("Truncated LinkTargetIDList size");
                ushort idListSize = ReadUInt16LE(buf, offset);
                if (offset + 2 + idListSize > buf.Length) throw new InvalidDataException("Truncated LinkTargetIDList payload");
                idListPayloadStart = offset + 2;
                idListPayloadLen = idListSize;
                offset += 2 + idListSize;
            }

            int linkInfoStart = -1;
            int linkInfoLen = 0;
            if ((flags & FlagHasLinkInfo) != 0)
            {
                if (offset + 4 > buf.Length) throw new InvalidDataException("Truncated LinkInfo size");
                uint liSizeU = ReadUInt32LE(buf, offset);
                if (liSizeU < 0x1Cu || liSizeU > (uint)(buf.Length - offset))
                {
                    throw new InvalidDataException("Invalid or truncated LinkInfo");
                }
                linkInfoStart = offset;
                linkInfoLen = (int)liSizeU;
                offset += linkInfoLen;
            }

            int stringDataStart = offset;
            uint[] stringBits = new uint[]
            {
                FlagHasName,
                FlagHasRelativePath,
                FlagHasWorkingDir,
                FlagHasArguments,
                FlagHasIconLocation
            };
            string[] stringValues = new string[5];
            int argsStart = -1;
            int argsEnd = -1;

            for (int s = 0; s < stringBits.Length; s++)
            {
                bool present = (flags & stringBits[s]) != 0;
                if (s == 3 && !present)
                {
                    argsStart = offset;
                    argsEnd = offset;
                }
                if (!present) continue;
                if (offset + 2 > buf.Length) throw new InvalidDataException("Truncated StringData count");
                ushort countChars = ReadUInt16LE(buf, offset);
                int byteLen = isUnicode ? (countChars * 2) : countChars;
                if (offset + 2 + byteLen > buf.Length) throw new InvalidDataException("Truncated StringData payload");
                int fieldStart = offset;
                string rawStr = isUnicode
                    ? Encoding.Unicode.GetString(buf, offset + 2, byteLen)
                    : Encoding.Default.GetString(buf, offset + 2, byteLen);
                offset += 2 + byteLen;
                stringValues[s] = rawStr;
                if (s == 3)
                {
                    argsStart = fieldStart;
                    argsEnd = offset;
                }
            }

            int extraDataStart = offset;

            string targetPath = linkInfoStart >= 0 ? ExtractTargetFromLinkInfo(buf, linkInfoStart, linkInfoLen) : "";
            if (targetPath.Length == 0)
            {
                targetPath = ExtractTargetFromExtraData(buf, extraDataStart, buf.Length);
            }
            if (targetPath.Length == 0 && !string.IsNullOrEmpty(stringValues[1]))
            {
                targetPath = ResolveRelativeTarget(lnkPath, stringValues[1]);
            }
            if (targetPath.Length == 0 && idListPayloadStart >= 0)
            {
                targetPath = ExtractTargetFromIdList(buf, idListPayloadStart, idListPayloadLen);
            }
            if (targetPath.Length > 0 && HasNonAscii(targetPath) && linkInfoStart >= 0 && linkInfoLen >= 8 && ReadUInt32LE(buf, linkInfoStart + 4) < 0x24u)
            {
                string unicodeFallback = ExtractTargetFromExtraData(buf, extraDataStart, buf.Length);
                if (unicodeFallback.Length == 0 && isUnicode && !string.IsNullOrEmpty(stringValues[1]) && !string.IsNullOrEmpty(lnkPath))
                {
                    unicodeFallback = ResolveRelativeTarget(lnkPath, stringValues[1]);
                }
                if (unicodeFallback.Length == 0 && idListPayloadStart >= 0)
                {
                    unicodeFallback = ExtractTargetFromIdList(buf, idListPayloadStart, idListPayloadLen);
                }
                if (unicodeFallback.Length > 0) targetPath = unicodeFallback;
            }

            WindowsLnkInfo info = new WindowsLnkInfo();
            info.Flags = flags;
            info.IsUnicode = isUnicode;
            info.HasArguments = (flags & FlagHasArguments) != 0;
            info.TargetPath = targetPath ?? "";
            info.Name = stringValues[0];
            info.RelativePath = stringValues[1];
            info.WorkingDir = stringValues[2];
            info.Arguments = stringValues[3] ?? "";
            info.IconLocation = stringValues[4];
            info.StringDataStart = stringDataStart;
            info.ArgsStart = argsStart;
            info.ArgsEnd = argsEnd;
            info.ExtraDataStart = extraDataStart;
            return info;
        }

        private static byte[] EncodeStringDataField(string text, bool isUnicode) {
            string s = text ?? "";
            byte[] payload = isUnicode ? Encoding.Unicode.GetBytes(s) : Encoding.ASCII.GetBytes(s);
            int count = isUnicode ? s.Length : payload.Length;
            if (count > 0xFFFF) throw new InvalidOperationException(isUnicode ? "StringData field exceeds 65535 UTF-16 code units" : "StringData field exceeds 65535 ANSI bytes");
            byte[] res = new byte[2 + payload.Length];
            WriteUInt16LE(res, 0, (ushort)count);
            Buffer.BlockCopy(payload, 0, res, 2, payload.Length);
            return res;
        }

        public static byte[] UpdateArguments(byte[] buf, string nextArguments)
        {
            WindowsLnkInfo parsed = ParseBuffer(buf);
            string nextStr = nextArguments ?? "";
            bool wantHasArgs = nextStr.Length > 0;
            bool needUnicodeUpgrade = !parsed.IsUnicode && wantHasArgs && HasNonAscii(nextStr);

            if (!needUnicodeUpgrade)
            {
                uint nextFlags = wantHasArgs
                    ? (parsed.Flags | FlagHasArguments)
                    : (parsed.Flags & ~FlagHasArguments);
                byte[] argChunk = wantHasArgs ? EncodeStringDataField(nextStr, parsed.IsUnicode) : new byte[0];
                int prefixLen = parsed.ArgsStart;
                int suffixLen = buf.Length - parsed.ArgsEnd;
                byte[] output = new byte[prefixLen + argChunk.Length + suffixLen];
                Buffer.BlockCopy(buf, 0, output, 0, prefixLen);
                WriteUInt32LE(output, 20, nextFlags);
                if (argChunk.Length > 0)
                {
                    Buffer.BlockCopy(argChunk, 0, output, prefixLen, argChunk.Length);
                }
                if (suffixLen > 0)
                {
                    Buffer.BlockCopy(buf, parsed.ArgsEnd, output, prefixLen + argChunk.Length, suffixLen);
                }
                return output;
            }

            // ANSI .lnk 写非 ASCII 时升格 IsUnicode 并无损转码 StringData
            uint upgradedFlags = parsed.Flags | FlagIsUnicode | FlagHasArguments;
            List<byte[]> chunks = new List<byte[]>();
            byte[] beforeStrings = new byte[parsed.StringDataStart];
            Buffer.BlockCopy(buf, 0, beforeStrings, 0, parsed.StringDataStart);
            WriteUInt32LE(beforeStrings, 20, upgradedFlags);
            chunks.Add(beforeStrings);
            if ((parsed.Flags & FlagHasName) != 0) chunks.Add(EncodeStringDataField(parsed.Name ?? "", true));
            if ((parsed.Flags & FlagHasRelativePath) != 0) chunks.Add(EncodeStringDataField(parsed.RelativePath ?? "", true));
            if ((parsed.Flags & FlagHasWorkingDir) != 0) chunks.Add(EncodeStringDataField(parsed.WorkingDir ?? "", true));
            chunks.Add(EncodeStringDataField(nextStr, true));
            if ((parsed.Flags & FlagHasIconLocation) != 0) chunks.Add(EncodeStringDataField(parsed.IconLocation ?? "", true));
            int extraLen = buf.Length - parsed.ExtraDataStart;
            if (extraLen > 0)
            {
                byte[] extra = new byte[extraLen];
                Buffer.BlockCopy(buf, parsed.ExtraDataStart, extra, 0, extraLen);
                chunks.Add(extra);
            }

            int totalLen = 0;
            for (int i = 0; i < chunks.Count; i++) totalLen += chunks[i].Length;
            byte[] merged = new byte[totalLen];
            int cursor = 0;
            for (int i = 0; i < chunks.Count; i++)
            {
                Buffer.BlockCopy(chunks[i], 0, merged, cursor, chunks[i].Length);
                cursor += chunks[i].Length;
            }
            return merged;
        }

        private static byte[] ReadRawLnkBytesSafely(string lnkPath, out string resolvedPath) {
            if (string.IsNullOrEmpty(lnkPath)) throw new ArgumentException("Empty .lnk path");
            resolvedPath = Path.GetFullPath(lnkPath);
            string parentDir = Path.GetDirectoryName(resolvedPath);
            if (string.IsNullOrEmpty(parentDir) || CdpHelper.IsUnsafeReparsePoint(parentDir))
                throw new InvalidOperationException("Refusing unsafe reparse point parent directory");
            if (CdpHelper.IsUnsafeReparsePoint(resolvedPath))
                throw new InvalidOperationException("Refusing unsafe reparse point .lnk file");
            FileInfo fi = new FileInfo(resolvedPath);
            if (!fi.Exists) throw new FileNotFoundException("Shortcut file not found", resolvedPath);
            if (fi.Length > MaxFileBytes) throw new InvalidDataException("Refusing oversized .lnk file");
            using (FileStream fs = new FileStream(resolvedPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
                if (fs.Length > MaxFileBytes) throw new InvalidDataException("Refusing oversized .lnk file");
                int len = (int)fs.Length, readTotal = 0;
                byte[] bytes = new byte[len];
                while (readTotal < len) {
                    int n = fs.Read(bytes, readTotal, len - readTotal);
                    if (n <= 0) break;
                    readTotal += n;
                }
                if (readTotal != len) {
                    byte[] trimmed = new byte[readTotal];
                    Buffer.BlockCopy(bytes, 0, trimmed, 0, readTotal);
                    return trimmed;
                }
                return bytes;
            }
        }
        public static WindowsLnkInfo ReadFile(string lnkPath) {
            string resolvedPath;
            return ParseBuffer(ReadRawLnkBytesSafely(lnkPath, out resolvedPath), resolvedPath);
        }
        private static bool BytesEqual(byte[] a, byte[] b) {
            if (a == null || b == null || a.Length != b.Length) return false;
            for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false;
            return true;
        }
        public static void WriteArguments(string lnkPath, string nextArguments) {
            string resolvedPath;
            byte[] origBytes = ReadRawLnkBytesSafely(lnkPath, out resolvedPath);
            byte[] updatedBytes = UpdateArguments(origBytes, nextArguments);
            if (BytesEqual(origBytes, updatedBytes)) return;
            string dir = Path.GetDirectoryName(resolvedPath);
            string tmpPath = Path.Combine(dir, "." + Path.GetFileName(resolvedPath) + "." + Process.GetCurrentProcess().Id + "." + Guid.NewGuid().ToString("N") + ".tmp");
            try {
                using (FileStream fs = new FileStream(tmpPath, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                    fs.Write(updatedBytes, 0, updatedBytes.Length);
                    fs.Flush(true);
                }
                if (CdpHelper.IsUnsafeReparsePoint(resolvedPath)) throw new InvalidOperationException("Refusing unsafe reparse point .lnk file");
                CdpHelper.ClearReadOnlyAndHiddenAttributes(resolvedPath);
                CdpHelper.AtomicReplaceFile(tmpPath, resolvedPath);
            } finally {
                try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
            }
        }
        private static void SaveNewShortcutOnCurrentThread(string fullLnkPath, string targetPath, string arguments, string workingDir, string description) {
            object comObj = null;
            try {
                comObj = new ShellLinkCoClass();
                IShellLinkW link = (IShellLinkW)comObj;
                if (!string.IsNullOrEmpty(targetPath)) link.SetPath(targetPath);
                if (!string.IsNullOrEmpty(arguments)) link.SetArguments(arguments);
                if (!string.IsNullOrEmpty(workingDir)) link.SetWorkingDirectory(workingDir);
                if (!string.IsNullOrEmpty(description)) link.SetDescription(description);
                ((System.Runtime.InteropServices.ComTypes.IPersistFile)comObj).Save(fullLnkPath, true);
            } finally {
                if (comObj != null && Marshal.IsComObject(comObj)) { try { Marshal.FinalReleaseComObject(comObj); } catch { } }
            }
        }
        public static void SaveNewShortcut(string lnkPath, string targetPath, string arguments, string workingDir, string description) {
            if (string.IsNullOrEmpty(lnkPath)) throw new ArgumentException("Empty shortcut path");
            string fullLnkPath = Path.GetFullPath(lnkPath);
            string parentDir = Path.GetDirectoryName(fullLnkPath);
            if (string.IsNullOrEmpty(parentDir) || CdpHelper.IsUnsafeReparsePoint(parentDir))
                throw new InvalidOperationException("Refusing unsafe reparse point parent directory");
            if (CdpHelper.IsUnsafeReparsePoint(fullLnkPath))
                throw new InvalidOperationException("Refusing unsafe reparse point shortcut target");
            if (!Directory.Exists(parentDir)) Directory.CreateDirectory(parentDir);
            if (File.Exists(fullLnkPath)) CdpHelper.ClearReadOnlyAndHiddenAttributes(fullLnkPath);
            if (Thread.CurrentThread.GetApartmentState() == ApartmentState.STA) {
                SaveNewShortcutOnCurrentThread(fullLnkPath, targetPath, arguments, workingDir, description);
                return;
            }
            Exception threadEx = null;
            Thread staThread = new Thread(() => {
                try { SaveNewShortcutOnCurrentThread(fullLnkPath, targetPath, arguments, workingDir, description); }
                catch (Exception ex) { threadEx = ex; }
            });
            staThread.SetApartmentState(ApartmentState.STA);
            staThread.IsBackground = true;
            staThread.Start();
            staThread.Join();
            if (threadEx != null) throw new InvalidOperationException("Failed to save Windows shortcut: " + threadEx.Message, threadEx);
        }
    }
}
