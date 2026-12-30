using System.Text.Json;

namespace WanzhouPet;

internal sealed class HostPreferences
{
    private static readonly JsonSerializerOptions SerializerOptions = new() { WriteIndented = true };
    private string _file = "";
    private bool _persistent = true;

    public HostPreferences() { }

    internal HostPreferences(string file, bool persistent = true)
    {
        _file = file;
        _persistent = persistent;
    }

    public string? ModelDirectory { get; set; }
    public double? Left { get; set; }
    public double? Top { get; set; }
    public double? Width { get; set; }
    public double? Height { get; set; }
    public double? Pitch { get; set; }
    public double Yaw { get; set; }
    public string Face { get; set; } = "default";

    internal string HomeDirectory => Path.GetDirectoryName(_file) ?? "";

    internal static HostPreferences Load(string file, bool persistent = true)
    {
        try
        {
            var info = new FileInfo(file);
            if (!info.Exists || info.Length > 65536) return new HostPreferences(file, persistent);
            var value = JsonSerializer.Deserialize<HostPreferences>(File.ReadAllText(file));
            if (value is null) return new HostPreferences(file, persistent);
            value._file = file;
            value._persistent = persistent;
            return value;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException)
        {
            return new HostPreferences(file, persistent);
        }
    }

    internal void Save()
    {
        if (!_persistent) return;
        string? directory = Path.GetDirectoryName(_file);
        if (directory is not null) Directory.CreateDirectory(directory);
        string temporary = _file + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(this, SerializerOptions));
        File.Move(temporary, _file, true);
    }
}
