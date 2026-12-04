using System.Text.Json;
using Downloader.Engine;
using Xunit;

namespace Downloader.Engine.Tests;

// Drives the real `downloader serve` at DOWNLOADER_ENGINE, a compiled
// downloader binary, with a config directory of its own. No test reaches the
// network.
public sealed class EngineTests : IAsyncLifetime
{
    readonly string dir = Directory.CreateTempSubdirectory("downloader-engine-").FullName;
    string Config => Path.Combine(dir, "config");
    EngineClient engine = null!;

    public async ValueTask InitializeAsync()
    {
        Directory.CreateDirectory(Config);
        await File.WriteAllTextAsync(Path.Combine(Config, "history.jsonl"), "");
        engine = await Start();
    }

    public async ValueTask DisposeAsync()
    {
        await engine.DisposeAsync();
        Directory.Delete(dir, recursive: true);
    }

    Task<EngineClient> Start()
    {
        var exe = Environment.GetEnvironmentVariable("DOWNLOADER_ENGINE")
            ?? throw new InvalidOperationException("Set DOWNLOADER_ENGINE to a downloader binary");
        return EngineClient.Start(exe, new Dictionary<string, string>
        {
            ["DOWNLOADER_CONFIG_DIR"] = Config,
            ["DOWNLOADER_NO_UPDATE_CHECK"] = "1",
        }, TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task AnswersWithoutASessionOrHistory()
    {
        Assert.Null(await engine.Session());
        Assert.Empty(await engine.History());
    }

    [Fact]
    public async Task RaisesTheErrorCodeOfAFailedCall()
    {
        var list = await Assert.ThrowsAsync<EngineError>(() => engine.List("https://example.com/"));
        var more = await Assert.ThrowsAsync<EngineError>(() => engine.More(9));
        var login = await Assert.ThrowsAsync<EngineError>(() => engine.Login("nothing here"));
        Assert.Equal("usage", list.Code);
        Assert.Equal("usage", more.Code);
        Assert.Equal("no_session", login.Code);
    }

    [Fact]
    public async Task SkipsAPostTheHistoryHoldsInThatFolder()
    {
        var folder = Path.Combine(dir, "out");
        var file = Path.Combine(folder, "one.jpg");
        const string url = "https://www.instagram.com/p/Df147tCiAyB/";
        Directory.CreateDirectory(folder);
        await File.WriteAllTextAsync(file, "jpg", TestContext.Current.CancellationToken);
        var line = JsonSerializer.Serialize(new { url, files = new[] { file }, at = "2026-12-04T00:00:00Z" });
        await File.WriteAllTextAsync(Path.Combine(Config, "history.jsonl"), line + "\n", TestContext.Current.CancellationToken);

        var relative = await Assert.ThrowsAsync<EngineError>(() => engine.Download(url, "out", out _));
        var saved = await engine.Download(url, folder, out _);
        var history = await engine.History();

        Assert.Equal("usage", relative.Code);
        Assert.True(saved.Skipped);
        Assert.Equal([file], saved.Files);
        Assert.Equal(url, Assert.Single(history).Url);
    }

    [Fact]
    public async Task FailsCallsOnceTheEngineStops()
    {
        var stopped = new TaskCompletionSource();
        engine.Stopped += () => stopped.TrySetResult();
        await engine.DisposeAsync();
        await stopped.Task.WaitAsync(TimeSpan.FromSeconds(5), TestContext.Current.CancellationToken);

        var error = await Assert.ThrowsAsync<EngineError>(() => engine.Session());
        Assert.Equal("engine_stopped", error.Code);
        Assert.False(engine.IsRunning);
        engine = await Start();
    }
}
