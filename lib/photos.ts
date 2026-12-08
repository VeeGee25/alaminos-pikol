/**
 * Landing-page photography. All photos are from Unsplash under the Unsplash
 * License (free for commercial use; attribution appreciated, not required).
 * Files are downloaded into /public/images (web-sized WebP) so the site does
 * not depend on Unsplash at runtime. Credits are listed on /credits.
 */
export interface SitePhoto {
  src: string;
  alt: string;
  width: number;
  height: number;
  photographer: string;
  photographerUrl: string;
  unsplashUrl: string;
}

const UTM = "?utm_source=alaminos_pikol&utm_medium=referral";

function photo(p: Omit<SitePhoto, "photographerUrl" | "unsplashUrl"> & { username: string; id: string }): SitePhoto {
  const { username, id, ...rest } = p;
  return {
    ...rest,
    photographerUrl: `https://unsplash.com/@${username}${UTM}`,
    unsplashUrl: `https://unsplash.com/photos/${id}${UTM}`,
  };
}

export const PHOTOS = {
  venueNight: photo({
    src: "/images/venue-night-courts.webp",
    alt: "Aerial view of two lit pickleball courts at night",
    width: 900,
    height: 1117,
    photographer: "Brian Zajac",
    username: "brianzajac",
    id: "YIIvX8SIr-U",
  }),
  venueNet: photo({
    src: "/images/venue-net.webp",
    alt: "Close-up of a court net with green courts behind it",
    width: 900,
    height: 600,
    photographer: "Frankie Lopez",
    username: "frankielopez",
    id: "lXy07zu3NN4",
  }),
  venuePaddle: photo({
    src: "/images/venue-paddle.webp",
    alt: "A red pickleball paddle and yellow balls on a blue court",
    width: 900,
    height: 432,
    photographer: "Brendan Sapp",
    username: "hypelights",
    id: "l5UX-BuRc3E",
  }),
  openPlay: photo({
    src: "/images/open-play.webp",
    alt: "A smiling player holds up a pickleball to the net",
    width: 1400,
    height: 933,
    photographer: "Venti Views",
    username: "ventiviews",
    id: "q97_OyjWS1U",
  }),
  ownerCourt: photo({
    src: "/images/owner-court.webp",
    alt: "Two paddles and pickleballs resting against a court net",
    width: 1100,
    height: 733,
    photographer: "Alex Saks",
    username: "alexsaks",
    id: "KO6QJcddk28",
  }),
  hundredIslands: photo({
    src: "/images/hundred-islands.webp",
    alt: "Bangka boats and islands at Hundred Islands National Park, Alaminos City",
    width: 1600,
    height: 1200,
    photographer: "Laurenz Jimenez",
    username: "laurenz101",
    id: "Rw3pnvhFNqY",
  }),
} satisfies Record<string, SitePhoto>;
