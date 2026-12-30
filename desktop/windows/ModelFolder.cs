using System.Security.Cryptography;

namespace WanzhouPet;

internal sealed class ModelFolder
{
    internal const int MaximumFileSize = 32 * 1024 * 1024;
    private const string BodyName = "德蕾琪娜.pmx";
    private static readonly IReadOnlyDictionary<string, string> Digests =
        new Dictionary<string, string>(StringComparer.Ordinal)
        {
            [BodyName] = "60055f983668d6b471c88c3ea88a0bb7046b47657c942482b5b5c08b926fc738",
            ["武器.pmx"] = "2ee69ff127bfb3a3dd0f148a8f8d2dca82e50b0dfb8cb5f2321b061a75c73462"
        };
    private static readonly HashSet<string> AllowedNames = new(StringComparer.Ordinal)
    {
        BodyName, "武器.pmx", "tex/颜.png", "tex/体.png", "tex/肌+.png",
        "tex/发+.png", "tex/体2.png", "tex/武器.png"
    };

    private ModelFolder(string root) => Root = root;

    internal string Root { get; }

    internal static ModelFolder Open(string selected)
    {
        if (string.IsNullOrWhiteSpace(selected)) throw new InvalidDataException("请选择模型文件夹。");
        string directory = Path.GetFullPath(selected);
        if (!Directory.Exists(directory)) throw new InvalidDataException("模型文件夹不存在，请重新选择。");
        string nested = Path.Combine(directory, "德蕾琪娜");
        string root = File.Exists(Path.Combine(directory, BodyName)) ? directory :
            File.Exists(Path.Combine(nested, BodyName)) ? nested : directory;
        var folder = new ModelFolder(root);
        RejectReparsePoint(root);
        var missing = new List<string>();
        foreach (string name in AllowedNames.Order(StringComparer.Ordinal))
        {
            try { folder.Resolve(name); }
            catch (InvalidDataException) { missing.Add(name); }
        }
        if (missing.Count > 0)
            throw new InvalidDataException("请选解压后的原版人物文件夹。缺少或无法读取\n" + string.Join("、", missing.Order(StringComparer.Ordinal)));
        foreach (string name in Digests.Keys) folder.ReadBytes(name);
        return folder;
    }

    internal string ReadBase64(string name) => ReadBase64(name, out _);

    internal string ReadBase64(string name, out int byteCount)
    {
        byte[] data = ReadBytes(name);
        byteCount = data.Length;
        return Convert.ToBase64String(data);
    }

    private byte[] ReadBytes(string name)
    {
        string path = Resolve(name);
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (stream.Length <= 0 || stream.Length > MaximumFileSize)
            throw new InvalidDataException("素材不可用 " + name);
        if (stream.Length > int.MaxValue) throw new InvalidDataException("素材过大 " + name);
        byte[] data = new byte[(int)stream.Length];
        stream.ReadExactly(data);
        if (Digests.TryGetValue(name, out string? expected))
        {
            string actual = Convert.ToHexString(SHA256.HashData(data)).ToLowerInvariant();
            if (!CryptographicOperations.FixedTimeEquals(
                    System.Text.Encoding.ASCII.GetBytes(actual),
                    System.Text.Encoding.ASCII.GetBytes(expected)))
                throw new InvalidDataException("文件与已验证的原版不一致，请选用未修改的原版目录。\n" + name);
        }
        return data;
    }

    private string Resolve(string name)
    {
        ValidateName(name);
        string root = Path.TrimEndingDirectorySeparator(Root);
        string path = Path.GetFullPath(Path.Combine(root, name.Replace('/', '\\')));
        if (!path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("素材路径越界。");
        RejectReparsePoint(root);
        string? parent = Path.GetDirectoryName(path);
        if (parent is null || !parent.Equals(root, StringComparison.OrdinalIgnoreCase)) RejectReparsePoint(parent);
        if (!File.Exists(path)) throw new InvalidDataException("素材不可用 " + name);
        var info = new FileInfo(path);
        if ((info.Attributes & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0 ||
            info.Length <= 0 || info.Length > MaximumFileSize)
            throw new InvalidDataException("素材不可用 " + name);
        return path;
    }

    internal static void ValidateName(string name)
    {
        if (!AllowedNames.Contains(name) || Path.IsPathRooted(name) || name.Contains(':') ||
            name.Contains('\\') || name.Split('/').Any(part => part is "" or "." or ".."))
            throw new InvalidDataException("未登记或不安全的素材文件名。");
    }

    private static void RejectReparsePoint(string? path)
    {
        if (path is null || !Directory.Exists(path) ||
            (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidDataException("模型目录不能是联接或符号链接。");
    }
}
