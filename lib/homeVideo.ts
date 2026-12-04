// lib/homeVideo.ts
// The home page intro video: a YouTube link from data/homePage.ts becomes an embed URL for the hero's video dialog.
// Reuses the curriculum editor's parser (lib/adminUi/curriculum.ts) so both accept the same link shapes. Pure; tests in tests/unit/home-video.spec.ts.
import { lessonIdFrom } from "./adminUi/curriculum";

// www.youtube.com is the frame host the CSP allows (next.config.mjs frame-src). Empty or unusable input gives null: the hero then shows no play button.
export function introVideoEmbed(link: string | undefined | null): string | null {
  const id = lessonIdFrom(link ?? "");
  if (!id || id.startsWith("doc-")) return null;
  return `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`;
}
