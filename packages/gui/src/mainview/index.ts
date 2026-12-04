import { Electroview } from "electrobun/view";
import type { Post } from "@totallynotdavid/downloader";
import type { DownloaderRPC, Target } from "../shared/rpc.ts";

const rpc = Electroview.defineRPC<DownloaderRPC>({
  maxRequestTime: 120_000,
  handlers: {
    requests: {},
    messages: {
      progress: ({ url, filename, received, total }) => {
        const size = total ? `${mb(received)} / ${mb(total)}` : mb(received);
        row(url).textContent = `${filename} ${size}`;
      },
      finished: ({ url, files, error }) => {
        const li = row(url);
        li.className = error ? "error" : "";
        li.textContent = error
          ? `${url}: ${error}`
          : `${url}: ${files} file${files === 1 ? "" : "s"} saved`;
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

function tile(post: Post) {
  const label = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.value = post.url;
  const img = document.createElement("img");
  img.src = post.thumbnail;
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  const kind = document.createElement("span");
  kind.textContent = post.type;
  label.append(box, img, kind);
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
$("folder").textContent = await request.folder({});
