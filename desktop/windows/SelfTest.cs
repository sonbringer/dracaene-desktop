using System.Text.Json;

namespace WanzhouPet;

internal static class SelfTest
{
    private static int _passed;

    internal static int Run()
    {
        Console.OutputEncoding = new System.Text.UTF8Encoding(false);
        _passed = 0;
        try
        {
            Check(PetWindow.ThemeIconName(0) == "TrayOnDark.ico" && PetWindow.ThemeIconName(1) == "TrayOnLight.ico" &&
                PetWindow.ThemeIconName(null) == "Pet.ico", "托盘主题图标选择");
            Check(PetWindow.FrameIntersectsScreen(-500, -300, 400, 300, -1920, -200, 5760, 2160) &&
                !PetWindow.FrameIntersectsScreen(-2500, -300, 400, 300, -1920, -200, 5760, 2160),
                "负坐标副屏位置有效性");
            foreach (string name in new[] { "../RM.txt", "tex/../德蕾琪娜.pmx", "德蕾琪娜.pmx:stream",
                         @"C:\德蕾琪娜.pmx", @"tex\体.png", "未登记.png" })
                CheckThrows(() => ModelFolder.ValidateName(name), "拒绝越界、数据流或未登记文件名");
            ModelFolder.ValidateName("德蕾琪娜.pmx");
            ModelFolder.ValidateName("tex/体.png");
            Check(true, "接受白名单相对文件名");

            string temporary = Path.Combine(Path.GetTempPath(), "WanzhouPet-self-test-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(temporary);
            try
            {
                string preferenceFile = Path.Combine(temporary, "host.json");
                var preferences = new HostPreferences(preferenceFile)
                {
                    ModelDirectory = "模型目录", Left = 10, Top = 20, Width = 430.5, Height = 410
                };
                preferences.Save();
                var restored = HostPreferences.Load(preferenceFile);
                Check(restored.ModelDirectory == "模型目录" && restored.Width == 430.5 && restored.Height == 410,
                    "宿主配置保存与恢复");
                var appearanceFile = Path.Combine(temporary, "appearance.json");
                var appearance = new HostPreferences(appearanceFile) { Pitch = null, Yaw = -90, Face = "smile" };
                appearance.Save();
                var restoredAppearance = HostPreferences.Load(appearanceFile);
                Check(restoredAppearance.Pitch is null && restoredAppearance.Yaw == -90 && restoredAppearance.Face == "smile",
                    "新增外观偏好与旧配置兼容");
                File.WriteAllText(preferenceFile, "{bad");
                Check(HostPreferences.Load(preferenceFile).ModelDirectory is null, "损坏宿主配置安全回退");

                string fixture = Path.Combine(temporary, "德蕾琪娜");
                CreateFixture(fixture);
                CheckThrowsWith(() => ModelFolder.Open(fixture), "文件与已验证的原版不一致", "拒绝错误 PMX 版本");
                CheckThrowsWith(() => ModelFolder.Open(temporary), "文件与已验证的原版不一致", "接受包含人物目录的上级选择并校验");
                File.Delete(Path.Combine(fixture, "tex", "体.png"));
                CheckThrowsWith(() => ModelFolder.Open(fixture), "tex/体.png", "报告缺失贴图");
                CreateFixture(fixture);
                File.WriteAllBytes(Path.Combine(fixture, "德蕾琪娜.pmx"), new byte[ModelFolder.MaximumFileSize + 1]);
                CheckThrowsWith(() => ModelFolder.Open(fixture), "德蕾琪娜.pmx", "拒绝超过 32 MiB 的文件");
                string junctionParent = Path.Combine(temporary, "junction-parent");
                string junctionTarget = Path.Combine(temporary, "junction-target");
                Directory.CreateDirectory(junctionParent);
                CreateFixture(junctionTarget);
                string junction = Path.Combine(junctionParent, "德蕾琪娜");
                CreateJunction(junction, junctionTarget);
                CheckThrowsWith(() => ModelFolder.Open(junctionParent), "联接或符号链接", "拒绝目录联接逃逸");
                Directory.Delete(junction);
            }
            finally { Directory.Delete(temporary, true); }

            Console.WriteLine($"PASS {_passed} Windows host self-tests");
            return 0;
        }
        catch (Exception error)
        {
            Console.WriteLine("FAIL " + error.Message);
            return 1;
        }
    }

    private static void CreateJunction(string link, string target)
    {
        string? system = Environment.GetEnvironmentVariable("SystemRoot");
        if (system is null) throw new InvalidOperationException("缺少系统目录");
        var start = new System.Diagnostics.ProcessStartInfo(Path.Combine(system, "System32", "cmd.exe"));
        start.ArgumentList.Add("/c");
        start.ArgumentList.Add("mklink");
        start.ArgumentList.Add("/J");
        start.ArgumentList.Add(link);
        start.ArgumentList.Add(target);
        start.UseShellExecute = false;
        start.RedirectStandardOutput = true;
        start.RedirectStandardError = true;
        using var process = System.Diagnostics.Process.Start(start) ?? throw new InvalidOperationException("无法创建临时联接");
        _ = process.StandardOutput.ReadToEnd();
        _ = process.StandardError.ReadToEnd();
        process.WaitForExit();
        if (process.ExitCode != 0) throw new InvalidOperationException("无法创建临时目录联接");
    }

    private static void CreateFixture(string root)
    {
        Directory.CreateDirectory(Path.Combine(root, "tex"));
        foreach (string name in new[] { "德蕾琪娜.pmx", "武器.pmx", "tex/颜.png", "tex/体.png",
                     "tex/肌+.png", "tex/发+.png", "tex/体2.png", "tex/武器.png" })
            File.WriteAllBytes(Path.Combine(root, name.Replace('/', '\\')), new byte[] { 1, 2, 3 });
    }

    private static void Check(bool condition, string name)
    {
        if (!condition) throw new InvalidOperationException(name);
        _passed++;
        Console.WriteLine("PASS " + name);
    }

    private static void CheckThrows(Action action, string name)
    {
        try { action(); }
        catch (InvalidDataException) { Check(true, name); return; }
        throw new InvalidOperationException(name);
    }

    private static void CheckThrowsWith(Action action, string expected, string name)
    {
        try { action(); }
        catch (InvalidDataException error) when (error.Message.Contains(expected, StringComparison.Ordinal))
        {
            Check(true, name);
            return;
        }
        throw new InvalidOperationException(name);
    }
}
