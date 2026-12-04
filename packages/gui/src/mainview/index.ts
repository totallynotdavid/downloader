import { Electroview } from "electrobun/view";
import type { Saved } from "@totallynotdavid/downloader-shared";
import type { DownloaderRPC, Target, Tile } from "../shared/rpc.ts";

const rpc = Electroview.defineRPC<DownloaderRPC>({
  maxRequestTime: 120_000,
  handlers: {
    requests: {},
    messages: {
      progress: ({ url, filename, received, total }) => {
        const size = total ? `${mb(received)} / ${mb(total)}` : mb(received);
        row(url).textContent = `${filename} ${size}`;
      },
      finished: ({ url, files, skipped, error }) => {
        const li = row(url);
        li.className = error ? "error" : "";
        const n = `${files} file${files === 1 ? "" : "s"}`;
        li.textContent = error
          ? `${url}: ${error}`
          : skipped
            ? `${url}: already saved (${n})`
            : `${url}: ${n} saved`;
        if (!error) mark_saved(url);
      },
    },
  },
});
const view = new Electroview({ rpc });
const request = view.rpc!.request;

const $ = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const grid = $("grid");
const status = $("status");
const more = $<HTMLButtonElement>("more");
const get = $<HTMLButtonElement>("get");
const history = $("history");
const rows = new Map<string, HTMLLIElement>();

const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;

function row(url: string): HTMLLIElement {
  let li = rows.get(url);
  if (!li) {
    li = document.createElement("li");
    li.textContent = `${url}: waiting`;
    $("queue").append(li);
    rows.set(url, li);
  }
  return li;
}

function mark_saved(url: string) {
  for (const box of grid.querySelectorAll<HTMLInputElement>("input")) {
    if (box.value !== url) continue;
    box.checked = false;
    box.parentElement!.classList.add("saved");
  }
}

function tile(post: Tile) {
  const label = document.createElement("label");
  if (post.saved) label.classList.add("saved");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.value = post.url;
  const img = document.createElement("img");
  img.src = post.thumbnail;
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  const kind = document.createElement("span");
  kind.textContent = post.type;
  const badge = document.createElement("b");
  badge.textContent = "Saved";
  label.append(box, img, kind, badge);
  grid.append(label);
}

function show(target: Target) {
  grid.replaceChildren();
  if (target.kind === "post") {
    status.textContent = `${target.items.length} file(s) in this post`;
    more.hidden = true;
    get.hidden = true;
    row(target.url);
    void request.download({ urls: [target.url] });
    return;
  }
  status.textContent = `${target.name}: pick posts to download`;
  target.posts.forEach(tile);
  more.hidden = !target.more;
  get.hidden = false;
}

function entry(saved: Saved): HTMLLIElement {
  const li = document.createElement("li");
  const when = new Date(saved.at).toLocaleString();
  const n = saved.files.length;
  li.textContent = `${when} · ${saved.url} · ${n} file${n === 1 ? "" : "s"}`;
  const first = saved.files[0];
  if (first) {
    const reveal = document.createElement("button");
    reveal.type = "button";
    reveal.textContent = "Show";
    reveal.addEventListener("click", () => request.reveal({ path: first }));
    li.append(reveal);
  }
  return li;
}

$("open").addEventListener("submit", async (e) => {
  e.preventDefault();
  const target = $<HTMLInputElement>("target").value.trim();
  if (!target) return;
  status.textContent = "Opening…";
  try {
    show(await request.open({ target }));
  } catch (err) {
    status.textContent = String(err);
  }
});

more.addEventListener("click", async () => {
  more.disabled = true;
  const page = await request.more({});
  page.posts.forEach(tile);
  more.hidden = !page.more;
  more.disabled = false;
});

get.addEventListener("click", () => {
  const urls = [
    ...grid.querySelectorAll<HTMLInputElement>("input:checked"),
  ].map((box) => box.value);
  urls.forEach(row);
  void request.download({ urls });
});

$("choose").addEventListener("click", async () => {
  $("folder").textContent = await request.choose_folder({});
});

$("show-history").addEventListener("click", async () => {
  if (!history.hidden) {
    history.hidden = true;
    return;
  }
  const saved = await request.history({});
  history.replaceChildren(...saved.map(entry));
  if (!saved.length) history.textContent = "Nothing downloaded yet.";
  history.hidden = false;
});

const login = $<HTMLFormElement>("login");
const pasted = $<HTMLInputElement>("pasted");

function signed_in(username: string | null) {
  $("who").textContent =
    username === null
      ? "not logged in"
      : username
        ? `@${username}`
        : "logged in";
  $("show-login").textContent = username === null ? "Log in" : "Replace";
  $("logout").hidden = username === null;
}

$("show-login").addEventListener("click", () => {
  login.hidden = !login.hidden;
  if (!login.hidden) pasted.focus();
});

login.addEventListener("submit", async (e) => {
  e.preventDefault();
  const result_line = $("login-status");
  result_line.textContent = "Checking the session with Instagram…";
  const result = await request.login({ pasted: pasted.value });
  if ("error" in result) {
    result_line.textContent = result.error;
    return;
  }
  pasted.value = "";
  result_line.textContent = "";
  login.hidden = true;
  signed_in(result.username);
});

$("logout").addEventListener("click", async () => {
  await request.logout({});
  signed_in(null);
});

$("folder").textContent = await request.folder({});
signed_in(await request.session({}));
