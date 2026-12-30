using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows;

namespace WanzhouPet;

internal static class Program
{
    private const string MutexName = @"Local\WanzhouPet.0E9B8C1D-4A28-4B0D-9A20-3E511A18E401";
    internal const int TestBusyExitCode = 75;

    [STAThread]
    private static int Main(string[] args)
    {
        bool hostCheck = false;
        bool characterCheck = false;
        bool restartCheck = false;
        bool check = false;
#if WIN002_TEST
        if (args.Contains("--self-test", StringComparer.Ordinal))
        {
            NativeMethods.AttachConsole(uint.MaxValue);
            return SelfTest.Run();
        }
        int probeArgument = Array.IndexOf(args, "--click-probe");
        if (probeArgument >= 0 && probeArgument + 1 < args.Length)
            return ClickProbe.Run(args[probeArgument + 1]);
        hostCheck = args.Contains("--host-check", StringComparer.Ordinal);
        characterCheck = args.Contains("--character-check", StringComparer.Ordinal);
        restartCheck = args.Contains("--verify-restart", StringComparer.Ordinal);
        check = args.Contains("--check", StringComparer.Ordinal) || characterCheck || restartCheck;
#else
        string[] testArguments = { "--self-test", "--click-probe", "--host-check", "--character-check", "--verify-restart",
            "--check", "--test-home", "--result", "--force-failure", "--force-timeout", "--force-init-failure", "--fail-init-once",
            "--recover-init", "--cold-start-queue", "--direct-drag", "--find-only", "--menu-check", "--daily-check", "--daily-part",
            "--close-during-input" };
        if (args.Any(testArguments.Contains))
        {
            NativeMethods.AttachConsole(uint.MaxValue);
            Console.Error.WriteLine("此参数仅存在于隔离测试构建，日用包不包含测试功能。");
            return 2;
        }
#endif
        bool testMode = hostCheck || check;
        bool automatedCheck = hostCheck || characterCheck || restartCheck;
#if WIN002_TEST
        if (automatedCheck) NativeMethods.AttachConsole(uint.MaxValue);
#endif
        string runId = Guid.NewGuid().ToString("N");
        string? testHomeArgument = Argument(args, "--test-home");
        string? testHome = testHomeArgument is null ? null : Path.GetFullPath(testHomeArgument);
        string? homeOverride = testMode ? null : Environment.GetEnvironmentVariable("WANZHOU_PET_HOME");
        string home = testHome ?? (homeOverride is not null ? Path.GetFullPath(homeOverride) : Path.Combine(
            testMode ? Path.GetTempPath() : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "WanzhouPet", testMode && testHome is null ? runId : ""));
        string? ownedTestHome = null;
        string? ownershipMarker = null;
        if (testMode && testHome is null)
        {
            home = Path.Combine(Path.GetTempPath(), "WanzhouPet.Tests", runId);
            if (Directory.Exists(home) || File.Exists(home)) throw new InvalidOperationException("测试临时目录已存在");
            Directory.CreateDirectory(home);
            ownershipMarker = Path.Combine(home, ".wanzhou-test-owner");
            File.WriteAllText(ownershipMarker, runId);
            ownedTestHome = home;
        }
        string mutexName = MutexName;
        if (hostCheck) mutexName += ".HostCheck";
        else if (characterCheck || restartCheck) mutexName += ".CharacterCheck";
        else if (testHome is not null) mutexName += ".Test." + Convert.ToHexString(
            SHA256.HashData(Encoding.UTF8.GetBytes(testHome))).Substring(0, 24);
        else if (check) mutexName += ".Test." + runId;
        else if (homeOverride is not null) mutexName += ".Portable." + Convert.ToHexString(
            SHA256.HashData(Encoding.UTF8.GetBytes(home))).Substring(0, 24);
        string revealName = mutexName + ".Reveal";

        using var mutex = new Mutex(true, mutexName, out bool firstInstance);
        if (!firstInstance)
        {
            if (automatedCheck)
            {
                Console.WriteLine("BUSY 测试实例已存在，未发送找回通知");
                return TestBusyExitCode;
            }
            try
            {
                using var reveal = EventWaitHandle.OpenExisting(revealName);
                reveal.Set();
            }
            catch (WaitHandleCannotBeOpenedException) { }
            return 0;
        }

        using var revealEvent = new EventWaitHandle(false, EventResetMode.AutoReset, revealName);
        string preferenceFile = Path.Combine(home, "host.json");
        var preferences = HostPreferences.Load(preferenceFile, true);
        string? model = Argument(args, "--model");
        string? resultFile = Argument(args, "--result");
        var application = new System.Windows.Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
        var window = new PetWindow(preferences, model, hostCheck, characterCheck, restartCheck,
            Path.Combine(home, "WebView2"), resultFile, runId,
            args.Contains("--force-failure", StringComparer.Ordinal),
            args.Contains("--force-timeout", StringComparer.Ordinal),
            args.Contains("--direct-drag", StringComparer.Ordinal),
            args.Contains("--force-init-failure", StringComparer.Ordinal),
            args.Contains("--fail-init-once", StringComparer.Ordinal),
            args.Contains("--recover-init", StringComparer.Ordinal),
            args.Contains("--find-only", StringComparer.Ordinal),
            args.Contains("--menu-check", StringComparer.Ordinal),
            args.Contains("--daily-check", StringComparer.Ordinal),
            Argument(args, "--daily-part"),
            args.Contains("--close-during-input", StringComparer.Ordinal));
#if WIN002_TEST
        if (characterCheck && !restartCheck && model is not null && args.Contains("--cold-start-queue", StringComparer.Ordinal))
            window.QueueModelForColdStartTest(ModelFolder.Open(model));
#endif
        RegisteredWaitHandle? registration = null;
        registration = ThreadPool.RegisterWaitForSingleObject(revealEvent, (_, _) =>
        {
            if (!window.Dispatcher.HasShutdownStarted)
                window.Dispatcher.BeginInvoke(window.RevealPet);
        }, null, Timeout.Infinite, false);
        application.Exit += (_, _) =>
        {
            registration?.Unregister(null);
            window.DisposeHost();
            if (ownedTestHome is not null && ownershipMarker is not null)
            {
                try
                {
                    string expectedRoot = Path.Combine(Path.GetTempPath(), "WanzhouPet.Tests");
                    if (Path.GetFullPath(ownedTestHome).StartsWith(expectedRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
                        File.Exists(ownershipMarker) && File.ReadAllText(ownershipMarker) == runId &&
                        Path.GetFileName(ownedTestHome) == runId)
                        Directory.Delete(ownedTestHome, true);
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        };
        application.Run(window);
        return window.HostCheckExitCode ?? (automatedCheck ? 1 : 0);
    }

    private static string? Argument(string[] args, string key)
    {
        int index = Array.IndexOf(args, key);
        return index >= 0 && index + 1 < args.Length ? args[index + 1] : null;
    }
}
