using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization.Metadata;

namespace Downloader.Engine;

// Client of `downloader serve`, the protocol in packages/cli/docs/serve.md.
// Replies complete their call's task on the reader thread; Progressed and
// Stopped fire there too, so a UI marshals them to its own thread.
public sealed class EngineClient : IAsyncDisposable
{
    public const int Protocol = 1;

    static readonly UTF8Encoding Utf8 = new(false);

    readonly Process process;
    readonly ConcurrentDictionary<long, TaskCompletionSource<JsonElement>> pending = new();
    readonly SemaphoreSlim writing = new(1, 1);
    long next;
    volatile bool stopped;
    string? lastError;

    public event Action<Progress>? Progressed;
    public event Action? Stopped;

    public bool IsRunning => !stopped;

    EngineClient(Process process) => this.process = process;

    // Starts `exe serve` and waits for its ready line. Throws EngineError
    // "protocol" for a server that speaks another protocol.
    public static async Task<EngineClient> Start(
        string exe,
        IReadOnlyDictionary<string, string>? environment = null,
        CancellationToken cancel = default)
    {
        var info = new ProcessStartInfo(exe, "serve")
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardInputEncoding = Utf8,
            StandardOutputEncoding = Utf8,
            StandardErrorEncoding = Utf8,
        };
        foreach (var (key, value) in environment ?? new Dictionary<string, string>())
        {
            info.Environment[key] = value;
        }
        var process = Process.Start(info)
            ?? throw new EngineError("engine_stopped", "The download engine did not start");
        var engine = new EngineClient(process);
        process.ErrorDataReceived += (_, e) =>
        {
            if (!string.IsNullOrWhiteSpace(e.Data)) engine.lastError = e.Data;
        };
        process.BeginErrorReadLine();

        try
        {
            var first = await process.StandardOutput.ReadLineAsync(cancel)
                ?? throw engine.StoppedError();
            if (ReadyProtocol(first) != Protocol)
            {
                throw new EngineError(
                    "protocol",
                    $"The download engine speaks another protocol: {first}");
            }
        }
        catch
        {
            await engine.DisposeAsync();
            throw;
        }
        _ = Task.Run(engine.Read);
        return engine;
    }

    public Task<Resolved> Resolve(string url) =>
        As(Call("resolve", new() { ["url"] = url }, out _), Wire.Default.Resolved);

    public Task<Listing> List(string target) =>
        As(Call("list", new() { ["target"] = target }, out _), Wire.Default.Listing);

    public Task<Page> More(long listing) =>
        As(Call("more", new() { ["listing"] = listing }, out _), Wire.Default.Page);

    // id names the request in the Progressed events of this download.
    public Task<Saved> Download(string url, string folder, out long id) =>
        As(Call("download", new() { ["url"] = url, ["folder"] = folder }, out id), Wire.Default.Saved);

    public Task<HistoryEntry[]> History(int limit = 100) =>
        As(Call("history", new() { ["limit"] = limit }, out _), Wire.Default.HistoryEntryArray);

    // The saved Instagram account, "" when the session has no name, or null.
    public async Task<string?> Session()
    {
        var reply = await Call("session", new(), out _);
        return reply.ValueKind == JsonValueKind.String ? reply.GetString() : null;
    }

    public async Task<string> Login(string pasted) =>
        (await As(Call("login", new() { ["pasted"] = pasted }, out _), Wire.Default.LoginResult)).Username;

    public Task Logout() => Call("logout", new(), out _);

    Task<JsonElement> Call(string method, JsonObject args, out long id)
    {
        id = Interlocked.Increment(ref next);
        var reply = new TaskCompletionSource<JsonElement>(
            TaskCreationOptions.RunContinuationsAsynchronously);
        if (stopped)
        {
            reply.SetException(StoppedError());
            return reply.Task;
        }
        pending[id] = reply;
        var line = new JsonObject { ["id"] = id, ["method"] = method, ["params"] = args }
            .ToJsonString();
        _ = Send(id, line);
        return reply.Task;
    }

    async Task Send(long id, string line)
    {
        await writing.WaitAsync();
        try
        {
            await process.StandardInput.WriteLineAsync(line);
            await process.StandardInput.FlushAsync();
        }
        catch (Exception e) when (e is IOException or ObjectDisposedException or InvalidOperationException)
        {
            if (pending.TryRemove(id, out var reply)) reply.TrySetException(StoppedError());
        }
        finally
        {
            writing.Release();
        }
    }

    async Task Read()
    {
        try
        {
            while (await process.StandardOutput.ReadLineAsync() is { } line)
            {
                Dispatch(line);
            }
        }
        catch (Exception e) when (e is IOException or ObjectDisposedException or InvalidOperationException)
        {
        }
        stopped = true;
        foreach (var id in pending.Keys)
        {
            if (pending.TryRemove(id, out var reply)) reply.TrySetException(StoppedError());
        }
        Stopped?.Invoke();
    }

    void Dispatch(string line)
    {
        JsonElement root;
        try
        {
            using var document = JsonDocument.Parse(line);
            root = document.RootElement.Clone();
        }
        catch (JsonException)
        {
            return;
        }
        if (root.TryGetProperty("event", out var name))
        {
            if (name.GetString() == "progress")
            {
                var progress = root.GetProperty("data").Deserialize(Wire.Default.Progress);
                if (progress is not null) Progressed?.Invoke(progress);
            }
            return;
        }
        if (!root.TryGetProperty("id", out var id)
            || id.ValueKind != JsonValueKind.Number
            || !pending.TryRemove(id.GetInt64(), out var reply))
        {
            return;
        }
        if (root.GetProperty("ok").GetBoolean())
        {
            reply.SetResult(root.GetProperty("data"));
            return;
        }
        var error = root.GetProperty("error");
        reply.SetException(new EngineError(
            error.GetProperty("code").GetString() ?? "internal",
            error.GetProperty("message").GetString() ?? ""));
    }

    static int? ReadyProtocol(string line)
    {
        try
        {
            using var document = JsonDocument.Parse(line);
            var root = document.RootElement;
            return root.GetProperty("event").GetString() == "ready"
                ? root.GetProperty("data").GetProperty("protocol").GetInt32()
                : null;
        }
        catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            return null;
        }
    }

    static async Task<T> As<T>(Task<JsonElement> reply, JsonTypeInfo<T> type) =>
        (await reply).Deserialize(type)
            ?? throw new EngineError("protocol", "The download engine sent an empty reply");

    EngineError StoppedError() =>
        new("engine_stopped", lastError is null
            ? "The download engine stopped"
            : $"The download engine stopped: {lastError}");

    // Ends the server at once, with any download it is running. Windows does
    // not end a child process with its parent, so a closing app calls this.
    public void Kill()
    {
        try
        {
            process.Kill(entireProcessTree: true);
        }
        catch (InvalidOperationException)
        {
            // It has exited already.
        }
    }

    // Closes stdin, which ends the server once every call has answered, and
    // kills it when it has not exited within five seconds.
    public async ValueTask DisposeAsync()
    {
        try
        {
            process.StandardInput.Close();
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await process.WaitForExitAsync(timeout.Token);
        }
        catch (Exception e) when (e is OperationCanceledException or IOException or InvalidOperationException)
        {
            process.Kill(entireProcessTree: true);
        }
        process.Dispose();
        writing.Dispose();
    }
}

public sealed class EngineError(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}
