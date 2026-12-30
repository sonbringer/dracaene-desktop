using System.Text.Json;
using WinForms = System.Windows.Forms;

namespace WanzhouPet;

internal static class ClickProbe
{
    internal static int Run(string output)
    {
        WinForms.Application.SetHighDpiMode(WinForms.HighDpiMode.PerMonitorV2);
        WinForms.Application.EnableVisualStyles();
        int count = 0;
        int wheel = 0;
        using var form = new WinForms.Form
        {
            Text = "小挽昼下层点击探针",
            Width = 900,
            Height = 900,
            ShowInTaskbar = true,
            TopMost = true,
            StartPosition = WinForms.FormStartPosition.Manual,
            BackColor = System.Drawing.Color.White
        };
        var screen = WinForms.Screen.AllScreens.FirstOrDefault(item => !item.Primary) ?? WinForms.Screen.PrimaryScreen;
        var area = screen?.WorkingArea ?? new System.Drawing.Rectangle(0, 0, 1280, 720);
        form.Location = new System.Drawing.Point(area.Left + 80, area.Top + 80);
        using var label = new WinForms.Label
        {
            Text = "隔离测试，请暂时不要操作鼠标。下层真实点击计数：0",
            Dock = WinForms.DockStyle.Top,
            Height = 36,
            TextAlign = System.Drawing.ContentAlignment.MiddleCenter
        };
        form.Controls.Add(label);
        void Save()
        {
            var client = form.RectangleToScreen(form.ClientRectangle);
            File.WriteAllText(output, JsonSerializer.Serialize(new
            {
                count, wheel, processId = Environment.ProcessId, clientLeft = client.Left, clientTop = client.Top,
                clientRight = client.Right, clientBottom = client.Bottom
            }));
            label.Text = "隔离测试，请暂时不要操作鼠标。下层真实点击计数：" + count;
        }
        form.MouseDown += (_, _) => { count++; Save(); };
        form.MouseWheel += (_, _) => { wheel++; Save(); };
        form.Shown += (_, _) => Save();
        WinForms.Application.Run(form);
        return 0;
    }
}
