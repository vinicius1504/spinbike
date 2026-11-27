import { readdir } from "node:fs/promises";
import path from "node:path";
import { CenarioView, type VideoItem } from "./CenarioView";

export const metadata = { title: "Cenário · SpinBike" };

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)$/i;

/** Lê os vídeos de /public/videos na hora do build (ou do request em dev). */
async function listVideos(): Promise<VideoItem[]> {
  "use cache";
  try {
    const dir = path.join(process.cwd(), "public", "videos");
    const files = (await readdir(dir)).filter((f) => VIDEO_EXT.test(f)).sort();
    return files.map((f) => ({
      src: `/videos/${encodeURIComponent(f)}`,
      name: f.replace(VIDEO_EXT, "").replace(/[-_]+/g, " "),
    }));
  } catch {
    return [];
  }
}

export default async function CenarioPage() {
  return <CenarioView videos={await listVideos()} />;
}
