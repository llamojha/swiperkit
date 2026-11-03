// Fetch step stub: downloads the raw dataset into data/raw/ so it can be refreshed.
// The template has no source, so no URL is set and the script only prints this usage.
// To use it: list the files below, run `node data/fetch.mjs`, then copy the printed header into data/raw/SOURCE.md.
// Rules: send a User-Agent that names the project, fetch one URL at a time, write canonical JSON.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const USER_AGENT = "swiperkit-app-fetch (hackathon project; contact: see README.md)";

/** One entry per file: { url: "https://...", file: "sample.json" }. Empty in the template. */
const FILES = [
  {
    url: "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/76ea33f1-31f0-42ea-a295-385fb4d94ea9/resource/274fde37-233c-485d-bc68-8177f0793412/download/2023-11-27-waste-wizard-data-from-towaste-app.json",
    file: "waste-wizard.json",
  },
];

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

if (FILES.length === 0) {
  console.error("No source configured. Add { url, file } entries to FILES in data/fetch.mjs, then run it again.");
  process.exit(1);
}

await mkdir(join(here, "raw"), { recursive: true });
for (const { url, file } of FILES) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (!response.ok) {
    console.error(`${url} answered ${response.status}`);
    process.exit(1);
  }
  const json = await response.json();
  await writeFile(join(here, "raw", file), `${JSON.stringify(canonical(json), null, 2)}\n`);
  console.log(`URL: ${url}`);
  console.log(`File: data/raw/${file}`);
  console.log(`Retrieved: ${new Date().toISOString().slice(0, 10)}`);
}
