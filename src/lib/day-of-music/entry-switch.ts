// entry-switch.ts — Day Detail's Tracklist can switch what a day's entry is:
// an album entry becomes one of its tracks, and a single track becomes the
// album it's on (or another track of it). These build the new item from the
// album's lookup; the caller logs it over the same slot, keeping the day, the
// rating and the note.

import type { Album } from "@/lib/day-of-music/data";
import {
  albumFromDetail,
  albumFromTrack,
  type AlbumDetail,
  type TrackItem,
} from "@/lib/day-of-music/music-search";
import { TRACKLIST_VERSION } from "@/lib/day-of-music/music-types";

/** The track a row of an album entry's saved tracklist names. The saved names
 *  can trail the lookup (saved for another store, or by an older route): the
 *  same position when the names agree, else the first track of that name.
 *  Null when the lookup doesn't have it. */
export function trackItemFor(
  names: readonly string[],
  index: number,
  detail: Pick<AlbumDetail, "trackItems">,
): TrackItem | null {
  const name = names[index];
  if (name === undefined) return null;
  const same = detail.trackItems[index];
  if (same?.name === name) return same;
  return detail.trackItems.find((t) => t.name === name) ?? null;
}

/** Where a logged single track sits in its album's lookup: by track id, else
 *  by title (an id from another store's edition). -1 when it isn't there. */
export function currentTrackIndex(
  items: readonly TrackItem[],
  trackId: number,
  title: string,
): number {
  const byId = items.findIndex((t) => t.trackId === trackId);
  return byId !== -1 ? byId : items.findIndex((t) => t.name === title);
}

/** The entry as one track of the looked-up album. Its title was named by this
 *  store's lookup at this TRACKLIST_VERSION, so it's tagged that way — Day
 *  Detail won't look the album up again just to rename it. */
export function trackEntryFrom(detail: AlbumDetail, item: TrackItem, country: string): Album {
  return {
    ...albumFromTrack(detail, item),
    tracksCountry: country,
    tracksVersion: TRACKLIST_VERSION,
  };
}

/** The entry as the whole looked-up album, its tracklist tagged with the store
 *  and version it came from (as the journal's metadata recovery tags it). */
export function albumEntryFrom(detail: AlbumDetail, country: string): Album {
  const album = albumFromDetail(detail);
  return album.tracks.length
    ? { ...album, tracksCountry: country, tracksVersion: TRACKLIST_VERSION }
    : album;
}
