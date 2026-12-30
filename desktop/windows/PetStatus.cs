using System.Text.Json.Serialization;

namespace WanzhouPet;

internal sealed class HeadRegion
{
    [JsonPropertyName("x")] public double X { get; set; }
    [JsonPropertyName("y")] public double Y { get; set; }
    [JsonPropertyName("rx")] public double RadiusX { get; set; }
    [JsonPropertyName("ry")] public double RadiusY { get; set; }
}

internal sealed class PetStatus
{
    [JsonPropertyName("frames")] public long Frames { get; set; }
    [JsonPropertyName("time")] public double Time { get; set; }
    [JsonPropertyName("id")] public string Id { get; set; } = "";
    [JsonPropertyName("elapsed")] public double Elapsed { get; set; }
    [JsonPropertyName("paused")] public bool Paused { get; set; }
    [JsonPropertyName("holding")] public bool Holding { get; set; }
    [JsonPropertyName("pitch")] public double Pitch { get; set; }
    [JsonPropertyName("yaw")] public double Yaw { get; set; }
    [JsonPropertyName("expression")] public string Expression { get; set; } = "";
    [JsonPropertyName("width")] public int Width { get; set; }
    [JsonPropertyName("height")] public int Height { get; set; }
}
