#if GODOT_WINDOWS
using Godot;
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

/// <summary>
/// Optional pure-C# native Windows low-level keyboard hook (WH_KEYBOARD_LL)
/// for Godot 4 .NET builds. Eliminates the external Python bridge on Windows.
/// Attach this Node to Main.tscn and connect KeyPressed -> _register_tap().
/// </summary>
public partial class Win32GlobalHook : Node
{
    [Signal]
    public delegate void GlobalKeyPressedEventHandler(string keyLabel);

    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_SYSKEYDOWN = 0x0104;

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    private LowLevelKeyboardProc _proc;
    private IntPtr _hookId = IntPtr.Zero;

    public override void _Ready()
    {
        _proc = HookCallback;
        using var curProcess = Process.GetCurrentProcess();
        using var curModule = curProcess.MainModule;
        _hookId = SetWindowsHookEx(
            WH_KEYBOARD_LL,
            _proc,
            GetModuleHandle(curModule?.ModuleName),
            0
        );
    }

    public override void _ExitTree()
    {
        if (_hookId != IntPtr.Zero)
        {
            UnhookWindowsHookEx(_hookId);
            _hookId = IntPtr.Zero;
        }
    }

    private IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0 && (wParam == (IntPtr)WM_KEYDOWN || wParam == (IntPtr)WM_SYSKEYDOWN))
        {
            int vkCode = Marshal.ReadInt32(lParam);
            string keyName = ((Key)vkCode).ToString();
            CallDeferred(nameof(EmitTap), keyName);
        }
        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    private void EmitTap(string keyLabel)
    {
        EmitSignal(SignalName.GlobalKeyPressed, keyLabel);
    }

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string lpModuleName);
}
#endif
