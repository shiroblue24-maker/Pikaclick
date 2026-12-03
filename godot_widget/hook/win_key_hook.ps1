param(
    [int]$ParentPid = 0
)

$ErrorActionPreference = "SilentlyContinue"

$source = @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public class PikaPulseWinHook {
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int WM_KEYUP = 0x0101;
    private const int WM_SYSKEYUP = 0x0105;

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    private static LowLevelKeyboardProc _proc = HookCallback;
    private static IntPtr _hookId = IntPtr.Zero;
    private static UdpClient _udp = new UdpClient();
    private static HashSet<int> _pressed = new HashSet<int>();
    private static int _parentPid = 0;

    public static void Run(int parentPid) {
        _parentPid = parentPid;

        // Pass IntPtr.Zero for hMod (reliable for WH_KEYBOARD_LL on Windows 10/11)
        _hookId = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, IntPtr.Zero, 0);
        if (_hookId == IntPtr.Zero) {
            using (var curProcess = Process.GetCurrentProcess())
            using (var curModule = curProcess.MainModule) {
                if (curModule != null) {
                    _hookId = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, GetModuleHandle(curModule.ModuleName), 0);
                }
            }
        }

        if (_hookId != IntPtr.Zero) {
            SendJson("{\"ready\":true,\"mode\":\"hook\"}");
            StartWatchdog();
            Application.Run();
            UnhookWindowsHookEx(_hookId);
            _hookId = IntPtr.Zero;
        } else {
            // Fallback: low-overhead GetAsyncKeyState polling if hook is blocked
            SendJson("{\"ready\":true,\"mode\":\"poll\"}");
            RunAsyncPollLoop();
        }

        _udp.Dispose();
    }

    private static void StartWatchdog() {
        if (_parentPid <= 0) return;
        var watchdog = new Timer();
        watchdog.Interval = 1000;
        watchdog.Tick += (s, e) => {
            if (!IsParentAlive()) Application.ExitThread();
        };
        watchdog.Start();
    }

    private static bool IsParentAlive() {
        if (_parentPid <= 0) return true;
        try {
            var p = Process.GetProcessById(_parentPid);
            return !p.HasExited;
        } catch {
            return false;
        }
    }

    private static void RunAsyncPollLoop() {
        var prev = new bool[256];
        int tick = 0;
        while (true) {
            for (int vk = 8; vk < 255; vk++) {
                bool down = (GetAsyncKeyState(vk) & 0x8000) != 0;
                if (down && !prev[vk]) {
                    EmitKey(vk);
                }
                prev[vk] = down;
            }
            System.Threading.Thread.Sleep(12);
            tick++;
            if (tick % 80 == 0 && !IsParentAlive()) break;
        }
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
        if (nCode >= 0) {
            int msg = wParam.ToInt32();
            int vk = Marshal.ReadInt32(lParam);

            if (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN) {
                if (_pressed.Add(vk)) {
                    EmitKey(vk);
                }
            } else if (msg == WM_KEYUP || msg == WM_SYSKEYUP) {
                _pressed.Remove(vk);
            }
        }
        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    private static void EmitKey(int vk) {
        string name = ((Keys)vk).ToString().ToUpperInvariant();
        if (name == "OEM1") name = ";";
        else if (name.StartsWith("D") && name.Length == 2 && char.IsDigit(name[1])) name = name.Substring(1);
        SendJson("{\"key\":\"" + name.Replace("\"", "") + "\"}");
    }

    private static void SendJson(string json) {
        try {
            byte[] payload = Encoding.UTF8.GetBytes(json);
            _udp.Send(payload, payload.Length, "127.0.0.1", 47821);
        } catch { }
    }

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string lpModuleName);
}
"@

Add-Type -TypeDefinition $source -ReferencedAssemblies System.Windows.Forms, System.Drawing
[PikaPulseWinHook]::Run($ParentPid)
