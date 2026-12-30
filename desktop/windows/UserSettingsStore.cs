using System.Text.Json;

namespace WanzhouPet;

internal sealed class UserSettingsStore
{
    private readonly string _home;
    private readonly string _assets;
    private string? _candidate;

    internal UserSettingsStore(string home, string assets)
    {
        _home = home;
        _assets = assets;
    }

    internal string SettingsFile => Path.Combine(_home, "settings.json");
    internal string BackupFile => Path.Combine(_home, "settings.last-good.json");

    internal void Prepare()
    {
        Directory.CreateDirectory(_home);
        if (!File.Exists(SettingsFile)) File.Copy(Path.Combine(_assets, "settings.json"), SettingsFile);
    }

    internal (string Current, string Backup) ReadStart()
    {
        string current = ReadOrEmpty(SettingsFile, false);
        string backup = ReadOrEmpty(BackupFile, true);
        return (current, backup);
    }

    internal string ReadCurrent()
    {
        return ReadOrEmpty(SettingsFile, false) is string value && value != "{}"
            ? value
            : throw new InvalidDataException("请检查 settings.json 的格式、内容和大小。");
    }

    internal void AcceptCurrent()
    {
        if (_candidate is null) return;
        WriteAtomic(BackupFile, _candidate);
    }

    internal void Accept(string settings)
    {
        string normalized = Normalize(settings);
        WriteAtomic(BackupFile, normalized);
        _candidate = normalized;
    }

    private string ReadOrEmpty(string file, bool backup)
    {
        try
        {
            var info = new FileInfo(file);
            if (!info.Exists || info.Length <= 0 || info.Length > 65536) return "{}";
            string normalized = Normalize(File.ReadAllText(file));
            if (!backup) _candidate = normalized;
            return normalized;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or InvalidDataException)
        {
            if (!backup) _candidate = null;
            return "{}";
        }
    }

    private static string Normalize(string value)
    {
        using var document = JsonDocument.Parse(value);
        if (document.RootElement.ValueKind != JsonValueKind.Object) throw new InvalidDataException("配置必须是 JSON 对象。");
        return document.RootElement.GetRawText();
    }

    private static void WriteAtomic(string file, string value)
    {
        string temporary = file + ".tmp";
        File.WriteAllText(temporary, value);
        try { File.Move(temporary, file, true); }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }
}
