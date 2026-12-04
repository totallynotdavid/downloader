using System.ComponentModel;
using System.Runtime.CompilerServices;
using Downloader.Engine;
using Microsoft.UI.Xaml.Media.Imaging;

namespace Downloader;

public abstract partial class Observable : INotifyPropertyChanged
{
    public event PropertyChangedEventHandler? PropertyChanged;

    protected void Set<T>(ref T field, T value, [CallerMemberName] string? name = null)
    {
        if (EqualityComparer<T>.Default.Equals(field, value)) return;
        field = value;
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(name));
    }
}

// A listed post in the picker.
public sealed partial class Tile(Post post) : Observable
{
    BitmapImage? thumbnail;
    bool saved = post.Saved;

    public string Url => post.Url;
    public string Title => $"{post.Author} · {post.Shortcode}";
    public string Caption => string.IsNullOrWhiteSpace(post.Caption) ? Title : post.Caption;
    public string Glyph => post.Type switch
    {
        "video" => "",
        "carousel" => "",
        _ => "",
    };
    public bool HasGlyph => Glyph.Length > 0;

    public BitmapImage Thumbnail => thumbnail ??= new BitmapImage(new Uri(post.Thumbnail))
    {
        DecodePixelWidth = 340,
    };

    public bool Saved
    {
        get => saved;
        set => Set(ref saved, value);
    }
}

// A download in the queue, from waiting to saved or failed.
public sealed partial class Job(string url, string title) : Observable
{
    string status = "Waiting";
    double percent;
    bool indeterminate;
    bool active;
    bool failed;

    public string Url { get; } = url;
    public string Title { get; } = title;
    public string[] Files { get; private set; } = [];

    public string Status { get => status; private set => Set(ref status, value); }
    public double Percent { get => percent; private set => Set(ref percent, value); }
    public bool Indeterminate { get => indeterminate; private set => Set(ref indeterminate, value); }
    public bool Active { get => active; private set => Set(ref active, value); }
    public bool Failed { get => failed; private set => Set(ref failed, value); }

    public void Report(Progress progress)
    {
        Active = true;
        Indeterminate = progress.Total is null or 0;
        if (progress.Total is long total and > 0)
        {
            Percent = 100.0 * progress.Received / total;
            Status = $"{progress.Filename} · {Format.Bytes(progress.Received)} of {Format.Bytes(total)}";
        }
        else
        {
            Status = $"{progress.Filename} · {Format.Bytes(progress.Received)}";
        }
    }

    public void Finish(Saved saved)
    {
        Files = saved.Files;
        Active = false;
        Status = saved.Skipped
            ? "Already saved"
            : $"Saved {Format.Count(saved.Files.Length, "file")}";
    }

    public void Fail(string message)
    {
        Active = false;
        Failed = true;
        Status = message;
    }
}

public sealed partial class HistoryItem(HistoryEntry entry)
{
    public string Title => Format.Link(entry.Url);
    public string Detail => $"{Format.Count(entry.Files.Length, "file")} · {entry.At.ToLocalTime():g}";
    public string[] Files => entry.Files;
}

static class Format
{
    public static string Bytes(long bytes) => bytes switch
    {
        < 1024 => $"{bytes} B",
        < 1024 * 1024 => $"{bytes / 1024.0:0} KB",
        < 1024L * 1024 * 1024 => $"{bytes / (1024.0 * 1024):0.0} MB",
        _ => $"{bytes / (1024.0 * 1024 * 1024):0.00} GB",
    };

    public static string Count(int n, string noun) => n == 1 ? $"1 {noun}" : $"{n} {noun}s";

    // A post link without its scheme, www or query: instagram.com/p/Df147tCiAyB.
    public static string Link(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)) return url;
        var host = uri.Host.StartsWith("www.", StringComparison.Ordinal) ? uri.Host[4..] : uri.Host;
        return host + uri.AbsolutePath.TrimEnd('/');
    }
}
