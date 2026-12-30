using System.Diagnostics;
using System.Runtime.InteropServices;

namespace WanzhouPet;

internal sealed class ProcessGroupMetrics
{
    internal sealed record Snapshot(double CpuSeconds, double MemoryBytes);
    internal sealed record Sample(Snapshot Host, Snapshot WebViews);

    internal static Sample Capture(uint browserProcessId)
    {
        var table = ReadProcessTable();
        var descendants = new HashSet<uint> { browserProcessId };
        bool changed;
        do
        {
            changed = false;
            foreach (var entry in table)
                if (!descendants.Contains(entry.Id) && descendants.Contains(entry.ParentId)) changed |= descendants.Add(entry.Id);
        } while (changed);
        return new Sample(ReadSnapshot([(uint)Environment.ProcessId]), ReadSnapshot(descendants));
    }

    private static Snapshot ReadSnapshot(IEnumerable<uint> ids)
    {
        double cpu = 0, memory = 0;
        foreach (uint id in ids.Distinct())
        {
            try
            {
                using var process = Process.GetProcessById((int)id);
                cpu += process.TotalProcessorTime.TotalSeconds;
                memory += process.WorkingSet64;
            }
            catch (Exception error) when (error is InvalidOperationException or ArgumentException or System.ComponentModel.Win32Exception) { }
        }
        return new Snapshot(cpu, memory);
    }

    private static List<ProcessEntry> ReadProcessTable()
    {
        IntPtr snapshot = CreateToolhelp32Snapshot(0x2, 0);
        if (snapshot == new IntPtr(-1)) throw new InvalidOperationException("无法读取本次进程树");
        try
        {
            var result = new List<ProcessEntry>();
            var entry = new ProcessEntry { Size = (uint)Marshal.SizeOf<ProcessEntry>() };
            if (!Process32First(snapshot, ref entry)) return result;
            do { result.Add(new ProcessEntry { Id = entry.Id, ParentId = entry.ParentId, Size = entry.Size }); }
            while (Process32Next(snapshot, ref entry));
            return result;
        }
        finally { CloseHandle(snapshot); }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessEntry
    {
        internal uint Size;
        internal uint Usage;
        internal uint Id;
        internal IntPtr DefaultHeap;
        internal uint ModuleId;
        internal uint Threads;
        internal uint ParentId;
        internal int PriorityClass;
        internal uint Flags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        internal string? ExeFile;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint processId);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool Process32First(IntPtr snapshot, ref ProcessEntry entry);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool Process32Next(IntPtr snapshot, ref ProcessEntry entry);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);
}
