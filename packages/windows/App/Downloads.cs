using System.Collections.ObjectModel;
using Downloader.Engine;
using Microsoft.UI.Dispatching;

namespace Downloader;

// The download queue. The engine runs downloads one at a time in the order
// they arrive; this keeps one Job per request and feeds it the request's
// progress events. Every member runs on the UI thread.
public sealed class Downloads(DispatcherQueue ui)
{
    readonly Dictionary<long, Job> running = [];

    public ObservableCollection<Job> Jobs { get; } = [];

    // Fires on the UI thread when a download saved its files.
    public event Action<Job>? Saved;

    public void Watch(EngineClient engine) =>
        engine.Progressed += progress => ui.TryEnqueue(() =>
        {
            if (running.TryGetValue(progress.Id, out var job)) job.Report(progress);
        });

    // The request goes out before this returns, so its progress events, which
    // arrive through the UI queue, find the job registered.
    public async void Add(EngineClient engine, string url, string title, string folder)
    {
        var job = new Job(url, title);
        Jobs.Insert(0, job);
        long id = 0;
        try
        {
            var saved = engine.Download(url, folder, out id);
            running[id] = job;
            job.Finish(await saved);
            Saved?.Invoke(job);
        }
        catch (EngineError e)
        {
            job.Fail(Problems.Describe(e));
        }
        finally
        {
            running.Remove(id);
        }
    }
}

// What the window says for an engine error. The engine's messages are plain
// sentences already; a session problem also says where to sign in.
static class Problems
{
    public static string Describe(EngineError e) => e.Code switch
    {
        "login_required" or "not_logged_in" =>
            $"{e.Message.TrimEnd('.')}. Sign in to Instagram with the account button.",
        "session_refused" or "session_invalid" =>
            $"{e.Message.TrimEnd('.')}. Sign in to Instagram again with the account button.",
        _ => e.Message,
    };
}
