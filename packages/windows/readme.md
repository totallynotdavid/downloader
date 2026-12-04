# Downloader for Windows

A native Windows app for the downloader. Paste a post link to download it, or an
account as `@name` to pick posts from a grid. The window shows the download
queue with progress, the history, the target folder and the Instagram sign-in.

The app is C# and WinUI 3, packaged as MSIX. It runs the compiled CLI as
`downloader serve` and speaks the protocol in [serve.md](../cli/docs/serve.md).
The package also puts `downloader.exe` on the PATH through an execution alias.

## Build

The XAML compiler runs only on Windows. From the repository root:

```sh
bun install
bun run --filter './packages/cli' build:engine
cd packages/windows
dotnet build App/Downloader.csproj -c Release -p:Platform=x64 -p:GenerateAppxPackageOnBuild=true
```

The unsigned package lands in `dist/`. The Store signs the package it publishes.

## Test

`Engine.Tests` drives a real engine binary through `EngineClient`. It runs on
any platform with the .NET 10 SDK. Run it from `packages/windows`, where
`global.json` selects the Microsoft.Testing.Platform runner:

```sh
bun build ../cli/src/index.ts --compile --outfile /tmp/downloader
DOWNLOADER_ENGINE=/tmp/downloader dotnet test --project Engine.Tests
```
