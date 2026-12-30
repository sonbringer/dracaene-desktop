using System.Runtime.InteropServices;

namespace WanzhouPet;

internal static partial class NativeMethods
{
    internal const int GwlExStyle = -20;
    internal const int WsExTransparent = 0x20;
    internal const int WsExNoActivate = 0x08000000;
    internal const int WmMouseActivate = 0x21;
    internal const int WmClose = 0x10;
    internal const int MaNoActivate = 3;
    internal const uint GaRoot = 2;
    internal const uint MouseEventLeftDown = 0x0002;
    internal const uint MouseEventLeftUp = 0x0004;
    internal const uint MouseEventRightDown = 0x0008;
    internal const uint MouseEventRightUp = 0x0010;
    internal const uint MouseEventWheel = 0x0800;
    internal const uint SwpNoSize = 0x0001;
    internal const uint SwpNoMove = 0x0002;
    internal const uint SwpNoZOrder = 0x0004;
    internal const uint SwpNoActivate = 0x0010;

    [StructLayout(LayoutKind.Sequential)]
    internal struct Point { internal int X; internal int Y; }

    [StructLayout(LayoutKind.Sequential)]
    internal struct Rect { internal int Left; internal int Top; internal int Right; internal int Bottom; }

    [LibraryImport("kernel32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool AttachConsole(uint processId);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool GetCursorPos(out Point point);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool GetWindowRect(IntPtr hwnd, out Rect rect);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool SetWindowPos(IntPtr hwnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);

    [LibraryImport("user32.dll")]
    internal static partial short GetAsyncKeyState(int key);

#if WIN002_TEST
    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool SetCursorPos(int x, int y);

    [LibraryImport("user32.dll")]
    internal static partial IntPtr WindowFromPoint(Point point);

    [LibraryImport("user32.dll")]
    internal static partial IntPtr GetAncestor(IntPtr hwnd, uint flags);

    [LibraryImport("user32.dll")]
    internal static partial uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
#endif

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool IsWindowVisible(IntPtr hwnd);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool IsWindow(IntPtr hwnd);

#if WIN002_TEST
    [LibraryImport("user32.dll")]
    internal static partial IntPtr GetForegroundWindow();

    [LibraryImport("user32.dll", EntryPoint = "PostMessageW")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool PostMessage(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);

    [LibraryImport("user32.dll")]
    internal static partial uint GetDpiForWindow(IntPtr hwnd);

    [LibraryImport("user32.dll")]
    internal static partial IntPtr GetDC(IntPtr hwnd);

    [LibraryImport("user32.dll")]
    internal static partial int ReleaseDC(IntPtr hwnd, IntPtr dc);

    [LibraryImport("gdi32.dll")]
    internal static partial int GetDeviceCaps(IntPtr dc, int index);

    internal static int GetWindowRefreshRate(IntPtr hwnd)
    {
        IntPtr dc = GetDC(hwnd);
        if (dc == IntPtr.Zero) return 0;
        try { return GetDeviceCaps(dc, 116); }
        finally { ReleaseDC(hwnd, dc); }
    }

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool SetForegroundWindow(IntPtr hwnd);


    [StructLayout(LayoutKind.Sequential)]
    internal struct MouseInput
    {
        internal int X;
        internal int Y;
        internal uint MouseData;
        internal uint Flags;
        internal uint Time;
        internal UIntPtr ExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct Input
    {
        internal uint Type;
        internal MouseInput Mouse;
    }

    [LibraryImport("user32.dll")]
    internal static partial void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extraInfo);

    [LibraryImport("user32.dll", SetLastError = true)]
    private static partial uint SendInput(uint count, Input[] inputs, int size);

    internal static void SendWheel(int delta) => mouse_event(MouseEventWheel, 0, 0, unchecked((uint)delta), UIntPtr.Zero);

    internal static void SendRightButton(bool down)
    {
        var input = new Input
        {
            Type = 0,
            Mouse = new MouseInput { Flags = down ? MouseEventRightDown : MouseEventRightUp }
        };
        if (SendInput(1, new[] { input }, Marshal.SizeOf<Input>()) != 1)
            throw new InvalidOperationException("SendInput 未接受测试右键事件 " + Marshal.GetLastWin32Error());
    }

    internal static void SendLeftButton(bool down)
    {
        var input = new Input
        {
            Type = 0,
            Mouse = new MouseInput { Flags = down ? MouseEventLeftDown : MouseEventLeftUp }
        };
        if (SendInput(1, new[] { input }, Marshal.SizeOf<Input>()) != 1)
            throw new InvalidOperationException("SendInput 未接受测试鼠标事件 " + Marshal.GetLastWin32Error());
    }
#endif

    [LibraryImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
    private static partial IntPtr GetWindowLongPtr(IntPtr hwnd, int index);

    [LibraryImport("user32.dll", EntryPoint = "SetWindowLongPtrW")]
    private static partial IntPtr SetWindowLongPtr(IntPtr hwnd, int index, IntPtr value);

    internal static IntPtr GetExtendedStyle(IntPtr hwnd) => GetWindowLongPtr(hwnd, GwlExStyle);

    internal static void AddExtendedStyle(IntPtr hwnd, int style)
    {
        long current = GetExtendedStyle(hwnd).ToInt64();
        SetWindowLongPtr(hwnd, GwlExStyle, new IntPtr(current | (long)(uint)style));
    }

    internal static void SetClickThrough(IntPtr hwnd, bool value) => ApplyClickThrough(hwnd, value);

    private static void ApplyClickThrough(IntPtr hwnd, bool value)
    {
        long current = GetExtendedStyle(hwnd).ToInt64();
        long next = value ? current | WsExTransparent : current & ~WsExTransparent;
        if (next != current) SetWindowLongPtr(hwnd, GwlExStyle, new IntPtr(next));
    }

    internal static bool IsLeftButtonDown() => (GetAsyncKeyState(0x01) & 0x8000) != 0;

    internal static bool IsMouseButtonDown()
    {
        foreach (int key in new[] { 0x01, 0x02, 0x04, 0x05, 0x06 })
            if ((GetAsyncKeyState(key) & 0x8000) != 0) return true;
        return false;
    }
}
