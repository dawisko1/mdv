using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Editor(args.Length > 0 ? args[0] : null));
    }
}

class Editor : Form
{
    static readonly string Exe = Application.ExecutablePath;
    static readonly string AppDir = Path.GetDirectoryName(Exe);
    static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "mdv");
    static readonly string SizeFile = Path.Combine(Data, "window.txt");
    static readonly bool Dark = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) is int v && v == 0;

    readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill };
    readonly Timer debounce = new Timer { Interval = 200 };
    FileSystemWatcher watcher;
    string path, disk;
    Encoding enc = new UTF8Encoding(false);
    bool crlf, dirty, closing;

    CoreWebView2 W => web.CoreWebView2;
    string DocName => path == null ? "Untitled" : Path.GetFileName(path);

    public Editor(string file)
    {
        if (file != null) path = Path.GetFullPath(file);
        try { Icon = Icon.ExtractAssociatedIcon(Exe); } catch { }
        BackColor = Dark ? Color.FromArgb(13, 17, 23) : Color.White;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);
        StartPosition = FormStartPosition.WindowsDefaultLocation;
        LoadSize();
        debounce.Tick += (s, e) => { debounce.Stop(); CheckDisk(); };
        Activated += (s, e) => web.Focus();
        UpdateTitle();
        Init();
    }

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int val, int size);

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        if (Dark) { int on = 1; DwmSetWindowAttribute(Handle, 20, ref on, 4); }
    }

    async void Init()
    {
        try
        {
            Directory.CreateDirectory(Data);
            var env = await CoreWebView2Environment.CreateAsync(null, Data);
            await web.EnsureCoreWebView2Async(env);
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "WebView2 runtime is required.\n\n" + ex.Message, "mdv", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
            return;
        }
        W.SetVirtualHostNameToFolderMapping("app.local", Path.Combine(AppDir, "web"), CoreWebView2HostResourceAccessKind.Allow);
        W.Settings.IsStatusBarEnabled = false;
#if !DEBUG
        W.Settings.AreDevToolsEnabled = false;
#endif
        W.NavigationStarting += (s, e) =>
        {
            if (e.Uri.StartsWith("https://app.local/")) return;
            e.Cancel = true;
            Follow(e.Uri);
        };
        W.NewWindowRequested += (s, e) => { e.Handled = true; Follow(e.Uri); };
        W.WebMessageReceived += (s, e) => OnMessage(e.TryGetWebMessageAsString());
        W.Navigate("https://app.local/index.html");
        web.Focus();
    }

    void Post(string msg) => W?.PostWebMessageAsString(msg);

    void OnMessage(string m)
    {
        int i = m.IndexOf('\n');
        string cmd = i < 0 ? m : m.Substring(0, i), arg = i < 0 ? "" : m.Substring(i + 1);
        switch (cmd)
        {
            case "ready": if (path != null) LoadFile(path); else Post("new"); break;
            case "dirty": dirty = arg == "1"; UpdateTitle(); break;
            case "save": Save(arg, false); break;
            case "saveas": Save(arg, true); break;
            case "save-close": if (Save(arg, false)) { closing = true; Close(); } break;
            case "open": OpenDialog(); break;
            case "new": Process.Start(Exe); break;
            case "close": Close(); break;
            case "link": Follow(arg); break;
        }
    }

    // ---------- files ----------

    string Read(string p)
    {
        var b = File.ReadAllBytes(p);
        string t;
        if (b.Length >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF) { enc = new UTF8Encoding(true); t = Encoding.UTF8.GetString(b, 3, b.Length - 3); }
        else if (b.Length >= 2 && b[0] == 0xFF && b[1] == 0xFE) { enc = Encoding.Unicode; t = Encoding.Unicode.GetString(b, 2, b.Length - 2); }
        else if (b.Length >= 2 && b[0] == 0xFE && b[1] == 0xFF) { enc = Encoding.BigEndianUnicode; t = Encoding.BigEndianUnicode.GetString(b, 2, b.Length - 2); }
        else
        {
            try { t = new UTF8Encoding(false, true).GetString(b); enc = new UTF8Encoding(false); }
            catch (DecoderFallbackException) { enc = Encoding.Default; t = enc.GetString(b); }
        }
        crlf = t.Contains("\r\n");
        return t.Replace("\r\n", "\n");
    }

    void LoadFile(string p)
    {
        string text;
        try { text = Read(p); }
        catch (Exception ex) { MessageBox.Show(this, ex.Message, "mdv", MessageBoxButtons.OK, MessageBoxIcon.Error); return; }
        SetPath(p);
        disk = text;
        dirty = false;
        Post("load\n" + text);
        UpdateTitle();
    }

    void SetPath(string p)
    {
        path = p;
        var dir = Path.GetDirectoryName(p);
        try { W.ClearVirtualHostNameToFolderMapping("doc.local"); } catch { }
        W.SetVirtualHostNameToFolderMapping("doc.local", dir, CoreWebView2HostResourceAccessKind.Allow);
        watcher?.Dispose();
        watcher = new FileSystemWatcher(dir, Path.GetFileName(p))
        {
            NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.FileName | NotifyFilters.Size
        };
        FileSystemEventHandler poke = (s, e) => BeginInvoke((Action)(() => { debounce.Stop(); debounce.Start(); }));
        watcher.Changed += poke;
        watcher.Created += poke;
        watcher.Renamed += (s, e) => poke(s, e);
        watcher.EnableRaisingEvents = true;
    }

    void CheckDisk()
    {
        if (path == null || dirty || !File.Exists(path)) return;
        string t;
        try { t = Read(path); } catch (IOException) { debounce.Start(); return; }
        if (t == disk) return;
        disk = t;
        Post("reload\n" + t);
    }

    bool Save(string text, bool ask)
    {
        string p = path;
        if (p == null || ask)
        {
            using (var d = new SaveFileDialog { Filter = "Markdown|*.md;*.markdown|All files|*.*", DefaultExt = "md", FileName = path == null ? "Untitled.md" : Path.GetFileName(path) })
            {
                if (path != null) d.InitialDirectory = Path.GetDirectoryName(path);
                if (d.ShowDialog(this) != DialogResult.OK) return false;
                p = d.FileName;
            }
        }
        try
        {
            disk = text;
            File.WriteAllText(p, crlf ? text.Replace("\n", "\r\n") : text, enc);
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, ex.Message, "mdv", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return false;
        }
        if (p != path) SetPath(p);
        dirty = false;
        Post("saved");
        UpdateTitle();
        return true;
    }

    void OpenDialog()
    {
        using (var d = new OpenFileDialog { Filter = "Markdown|*.md;*.markdown;*.mdown;*.mkd;*.txt|All files|*.*" })
        {
            if (path != null) d.InitialDirectory = Path.GetDirectoryName(path);
            if (d.ShowDialog(this) == DialogResult.OK) Open(d.FileName);
        }
    }

    // Replace current doc if it's clean, otherwise open a new window: never lose work, never nag.
    void Open(string p)
    {
        if (dirty) Process.Start(Exe, "\"" + p + "\"");
        else LoadFile(p);
    }

    static bool IsMarkdown(string p)
    {
        var x = Path.GetExtension(p).ToLowerInvariant();
        return x == ".md" || x == ".markdown" || x == ".mdown" || x == ".mkd" || x == ".mdx";
    }

    void Follow(string uri)
    {
        if (!Uri.TryCreate(uri, UriKind.Absolute, out var u)) return;
        string local = null;
        if (u.IsFile) local = u.LocalPath;
        else if (u.Host == "doc.local" && path != null)
            local = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path), Uri.UnescapeDataString(u.AbsolutePath.TrimStart('/')).Replace('/', '\\')));
        else if (u.Scheme == "http" || u.Scheme == "https" || u.Scheme == "mailto")
        {
            Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
            return;
        }
        if (local == null) return;
        if (IsMarkdown(local) && File.Exists(local)) Open(local);
        else if (File.Exists(local) || Directory.Exists(local)) Process.Start("explorer.exe", "/select,\"" + local + "\"");
    }

    // ---------- window ----------

    void UpdateTitle() => Text = (dirty ? "● " : "") + DocName;

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (dirty && !closing && e.CloseReason == CloseReason.UserClosing)
        {
            var r = MessageBox.Show(this, "Save changes to " + DocName + "?", "mdv", MessageBoxButtons.YesNoCancel, MessageBoxIcon.None);
            if (r == DialogResult.Cancel) { e.Cancel = true; return; }
            if (r == DialogResult.Yes) { e.Cancel = true; Post("save-close"); return; }
        }
        SaveSize();
        base.OnFormClosing(e);
    }

    void LoadSize()
    {
        float k = DeviceDpi / 96f;
        int w = 1100, h = 820;
        bool max = false;
        try
        {
            var a = File.ReadAllText(SizeFile).Split(',');
            w = int.Parse(a[0]); h = int.Parse(a[1]); max = a[2] == "1";
        }
        catch { }
        var wa = Screen.FromPoint(Cursor.Position).WorkingArea;
        Size = new Size(Math.Min((int)(w * k), wa.Width), Math.Min((int)(h * k), wa.Height));
        if (max) WindowState = FormWindowState.Maximized;
    }

    void SaveSize()
    {
        try
        {
            float k = DeviceDpi / 96f;
            var b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            File.WriteAllText(SizeFile, (int)(b.Width / k) + "," + (int)(b.Height / k) + "," + (WindowState == FormWindowState.Maximized ? 1 : 0));
        }
        catch { }
    }
}
