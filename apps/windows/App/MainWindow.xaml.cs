using System.Collections.ObjectModel;
using System.Diagnostics;
using Downloader.Engine;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.Windows.Storage.Pickers;
using Windows.Graphics;
using Windows.Storage;
using Windows.System;

namespace Downloader;

public sealed partial class MainWindow : Window
{
    // The CLI the package ships; see Downloader.csproj.
    static readonly string EnginePath =
        Path.Combine(AppContext.BaseDirectory, "engine", "downloader.exe");

    Task<EngineClient>? starting;
    long listing;
    string? account;

    public Downloads Queue { get; }
    public ObservableCollection<Tile> Tiles { get; } = [];
    public ObservableCollection<HistoryItem> HistoryItems { get; } = [];

    public MainWindow()
    {
        Queue = new Downloads(DispatcherQueue);
        Queue.Saved += OnSaved;
        InitializeComponent();
        ExtendsContentIntoTitleBar = true;
        SetTitleBar(Bar);
        AppWindow.Resize(new SizeInt32(1180, 760));
        FolderButton.Content = Folder;
        Closed += (_, _) => starting?.ContinueWith(t => t.Result.Kill(), TaskContinuationOptions.OnlyOnRanToCompletion);
        _ = Load();
    }

    // The folder downloads go to, kept in the package's settings.
    static string Folder
    {
        get => ApplicationData.Current.LocalSettings.Values["folder"] as string
            ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
        set => ApplicationData.Current.LocalSettings.Values["folder"] = value;
    }

    // Starts the engine on first use and again after it stops. Listings live
    // in the engine, so a restart forgets the open one.
    Task<EngineClient> Engine()
    {
        if (starting is { IsCompleted: true } done
            && (done.IsFaulted || !done.Result.IsRunning))
        {
            starting = null;
        }
        return starting ??= StartEngine();
    }

    async Task<EngineClient> StartEngine()
    {
        var engine = await EngineClient.Start(EnginePath);
        Queue.Watch(engine);
        return engine;
    }

    async Task Load()
    {
        await Run(async engine =>
        {
            ShowAccount(await engine.Session());
            await LoadHistory(engine);
        });
    }

    async Task LoadHistory(EngineClient engine)
    {
        var entries = await engine.History();
        HistoryItems.Clear();
        foreach (var entry in entries) HistoryItems.Add(new HistoryItem(entry));
    }

    // Runs work against the engine and shows its failure in the info bar.
    async Task Run(Func<EngineClient, Task> work)
    {
        try
        {
            await work(await Engine());
        }
        catch (EngineError e)
        {
            Problem.Message = Problems.Describe(e);
            Problem.IsOpen = true;
        }
    }

    async Task Submit()
    {
        var targets = Target.Text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (targets.Length == 0) return;
        Problem.IsOpen = false;
        GoButton.IsEnabled = false;
        try
        {
            await Run(async engine =>
            {
                if (targets.Length == 1 && await Open(engine, targets[0])) return;
                foreach (var url in targets) Queue.Add(engine, url, Format.Link(url), Folder);
                Panes.SelectedItem = DownloadsPane;
            });
            Target.Text = "";
        }
        finally
        {
            GoButton.IsEnabled = true;
        }
    }

    // Lists the account a target names. False when it names no account, which
    // makes it a post to download.
    async Task<bool> Open(EngineClient engine, string target)
    {
        Show(Loading);
        try
        {
            var opened = await engine.List(target);
            listing = opened.Id;
            Tiles.Clear();
            ListingName.Text = opened.Name;
            AddPage(opened.Posts, opened.More);
            Show(ListingView);
            return true;
        }
        catch (EngineError e) when (e.Code == "usage")
        {
            Show(Tiles.Count > 0 ? ListingView : Empty);
            return false;
        }
        catch
        {
            Show(Tiles.Count > 0 ? ListingView : Empty);
            throw;
        }
    }

    void AddPage(IEnumerable<Post> posts, bool more)
    {
        foreach (var post in posts) Tiles.Add(new Tile(post));
        MoreButton.Visibility = more ? Visibility.Visible : Visibility.Collapsed;
        ShowSelection();
    }

    void Show(UIElement view)
    {
        Empty.Visibility = view == Empty ? Visibility.Visible : Visibility.Collapsed;
        ListingView.Visibility = view == ListingView ? Visibility.Visible : Visibility.Collapsed;
        Loading.Visibility = view == Loading ? Visibility.Visible : Visibility.Collapsed;
        Loading.IsActive = view == Loading;
    }

    void ShowSelection()
    {
        var picked = Posts.SelectedItems.Count;
        ListingCount.Text = picked > 0
            ? $"{picked} of {Format.Count(Tiles.Count, "post")} selected"
            : Format.Count(Tiles.Count, "post");
        DownloadButton.Content = picked > 0 ? $"Download {picked}" : "Download";
        DownloadButton.IsEnabled = picked > 0;
    }

    void ShowAccount(string? name)
    {
        account = name;
        AccountButton.Content = name switch
        {
            null => "Sign in to Instagram",
            "" => "Signed in to Instagram",
            _ => $"@{name}",
        };
    }

    void OnSaved(Job job)
    {
        foreach (var tile in Tiles)
        {
            if (tile.Url == job.Url) tile.Saved = true;
        }
        _ = Run(LoadHistory);
    }

    void Target_KeyDown(object sender, KeyRoutedEventArgs e)
    {
        if (e.Key != VirtualKey.Enter) return;
        e.Handled = true;
        _ = Submit();
    }

    void Go_Click(object sender, RoutedEventArgs e) => _ = Submit();

    async void Folder_Click(object sender, RoutedEventArgs e)
    {
        var picker = new FolderPicker(AppWindow.Id);
        var picked = await picker.PickSingleFolderAsync();
        if (picked is null) return;
        Folder = picked.Path;
        FolderButton.Content = picked.Path;
    }

    void Posts_SelectionChanged(object sender, SelectionChangedEventArgs e) => ShowSelection();

    void SelectAll_Click(object sender, RoutedEventArgs e) => Posts.SelectAll();

    async void DownloadSelected_Click(object sender, RoutedEventArgs e)
    {
        var picked = Posts.SelectedItems.Cast<Tile>().ToList();
        Posts.SelectedItems.Clear();
        await Run(engine =>
        {
            foreach (var tile in picked) Queue.Add(engine, tile.Url, tile.Title, Folder);
            Panes.SelectedItem = DownloadsPane;
            return Task.CompletedTask;
        });
    }

    async void More_Click(object sender, RoutedEventArgs e)
    {
        MoreButton.IsEnabled = false;
        await Run(async engine =>
        {
            var page = await engine.More(listing);
            AddPage(page.Posts, page.More);
        });
        MoreButton.IsEnabled = true;
    }

    void Panes_SelectionChanged(SelectorBar sender, SelectorBarSelectionChangedEventArgs e)
    {
        var history = sender.SelectedItem == HistoryPane;
        QueueList.Visibility = history ? Visibility.Collapsed : Visibility.Visible;
        HistoryList.Visibility = history ? Visibility.Visible : Visibility.Collapsed;
    }

    void Queue_ItemClick(object sender, ItemClickEventArgs e)
    {
        if (e.ClickedItem is Job { Files: [var file, ..] }) Reveal(file);
    }

    void History_ItemClick(object sender, ItemClickEventArgs e)
    {
        if (e.ClickedItem is HistoryItem { Files: [var file, ..] }) Reveal(file);
    }

    // Opens Explorer on the file's folder with the file selected.
    static void Reveal(string file) =>
        Process.Start(new ProcessStartInfo("explorer.exe", $"/select,\"{file}\"") { UseShellExecute = true });

    async void Account_Click(object sender, RoutedEventArgs e)
    {
        if (account is null)
        {
            await SignIn();
            return;
        }
        var flyout = new MenuFlyout();
        var signOut = new MenuFlyoutItem { Text = "Sign out" };
        signOut.Click += async (_, _) => await Run(async engine =>
        {
            await engine.Logout();
            ShowAccount(null);
        });
        flyout.Items.Add(signOut);
        flyout.ShowAt(AccountButton);
    }

    // Asks for a pasted sessionid or cookie export. The engine checks it with
    // Instagram before it saves it; the dialog stays open on a refusal.
    async Task SignIn()
    {
        var pasted = new PasswordBox { PlaceholderText = "sessionid or cookie export" };
        var refusal = new TextBlock
        {
            Foreground = (Microsoft.UI.Xaml.Media.Brush)Application.Current.Resources["SystemFillColorCriticalBrush"],
            TextWrapping = TextWrapping.Wrap,
            Visibility = Visibility.Collapsed,
        };
        var dialog = new ContentDialog
        {
            XamlRoot = Content.XamlRoot,
            Title = "Sign in to Instagram",
            PrimaryButtonText = "Sign in",
            CloseButtonText = "Cancel",
            DefaultButton = ContentDialogButton.Primary,
            Content = new StackPanel
            {
                Spacing = 12,
                Children =
                {
                    new TextBlock
                    {
                        TextWrapping = TextWrapping.Wrap,
                        Text = "Instagram refuses anonymous requests on some networks and for private accounts. "
                            + "In a browser signed in to instagram.com, copy the sessionid cookie from the "
                            + "developer tools (Application, Cookies) and paste it here. The session is kept "
                            + "on this computer and works like a password.",
                    },
                    pasted,
                    refusal,
                },
            },
        };
        dialog.PrimaryButtonClick += async (_, args) =>
        {
            var deferral = args.GetDeferral();
            try
            {
                var engine = await Engine();
                ShowAccount(await engine.Login(pasted.Password));
            }
            catch (EngineError error)
            {
                refusal.Text = error.Message;
                refusal.Visibility = Visibility.Visible;
                args.Cancel = true;
            }
            finally
            {
                deferral.Complete();
            }
        };
        await dialog.ShowAsync();
    }
}
