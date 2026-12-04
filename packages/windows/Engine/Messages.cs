using System.Text.Json;
using System.Text.Json.Serialization;

namespace Downloader.Engine;

// Reply and event data of `downloader serve`, by the method that returns it.
// The source-generated Wire context reads them without reflection, which a
// trimmed app lacks.

[JsonSourceGenerationOptions(JsonSerializerDefaults.Web)]
[JsonSerializable(typeof(Resolved))]
[JsonSerializable(typeof(Listing))]
[JsonSerializable(typeof(Page))]
[JsonSerializable(typeof(Saved))]
[JsonSerializable(typeof(HistoryEntry[]))]
[JsonSerializable(typeof(LoginResult))]
[JsonSerializable(typeof(Progress))]
partial class Wire : JsonSerializerContext;

public sealed record MediaItem(string Type, string Url, string Filename);

public sealed record Resolved(string Url, string Platform, MediaItem[] Items);

// Type is "image", "video" or "carousel".
public sealed record Post(
    string Shortcode,
    string Url,
    string Author,
    string? Caption,
    string Type,
    string Thumbnail,
    bool Saved);

public sealed record Listing(long Id, string Name, string Platform, Post[] Posts, bool More)
{
    // The wire name is "listing"; a record member cannot share its type's name.
    [JsonPropertyName("listing")]
    public long Id { get; init; } = Id;
}

public sealed record Page(Post[] Posts, bool More);

public sealed record Saved(string Url, string[] Files, bool Skipped);

public sealed record HistoryEntry(string Url, string[] Files, DateTimeOffset At);

public sealed record LoginResult(string Username);

// Total is null when the site sends no length.
public sealed record Progress(long Id, string Filename, long Received, long? Total);
