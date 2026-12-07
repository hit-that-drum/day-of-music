// music-search.ts — client-side helpers for /api/music/search (iTunes proxy).
// Converts a search result into a full Album so it can be logged in the
// journal.

import type { Album } from "@/lib/day-of-music/data";
import { coverFromSeed } from "@/lib/day-of-music/cover-seed";
import type {
  AlbumDetail,
  MusicSearchResult,
  TrackDetail,
  TrackItem,
} from "@/lib/day-of-music/music-types";

export type { AlbumDetail, MusicSearchResult, TrackDetail, TrackItem };

export async function searchMusic(
  query: string,
  opts: { limit?: number; country?: string } = {},
): Promise<MusicSearchResult[]> {
  const params = new URLSearchParams({ q: query });
  if (opts.limit) params.set("limit", String(opts.limit));
  if (opts.country) params.set("country", opts.country);

  const res = await fetch(`/api/music/search?${params}`);
  if (!res.ok) throw new Error("Music search failed");
  const data = (await res.json()) as { results: MusicSearchResult[] };
  return data.results;
}

// The Search API returns album metadata only — no tracks. To get the
// tracklist (and to resolve a pasted Apple Music link) we hit the iTunes
// *Lookup* API (entity=song) through this proxy. `AlbumDetail`/`TrackItem` are
// defined in music-types.ts and re-exported above.

/** Fetch an album's full metadata + tracklist. `id` may be a bare iTunes
 *  collectionId or the app's prefixed form ("itunes-123456"). Returns null on
 *  any failure so callers can fall back gracefully. */
export async function fetchAlbumDetail(
  id: string,
  opts: { country?: string } = {},
): Promise<AlbumDetail | null> {
  const params = new URLSearchParams({ id });
  if (opts.country) params.set("country", opts.country);

  try {
    const res = await fetch(`/api/music/album?${params}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { detail?: AlbumDetail };
    return data.detail ?? null;
  } catch {
    return null;
  }
}

/** Fetch one song and the album it's on by its track id (a pasted song link).
 *  Null on any failure, like fetchAlbumDetail. */
export async function fetchTrackDetail(
  id: string,
  opts: { country?: string } = {},
): Promise<TrackDetail | null> {
  const params = new URLSearchParams({ id });
  if (opts.country) params.set("country", opts.country);

  try {
    const res = await fetch(`/api/music/track?${params}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { detail?: TrackDetail };
    return data.detail ?? null;
  } catch {
    return null;
  }
}

/** A pasted Apple Music link: an album (`id` is its collection id) or one song
 *  (`id` is its track id), and the storefront it points at. */
export type AppleMusicLink = { kind: "album" | "track"; id: string; country: string };

/** Parse a pasted Apple Music link: an album page
 *  (https://music.apple.com/kr/album/<slug>/1860565513 → album 1860565513,
 *  country KR) or one song — its own page (…/kr/song/<slug>/1025660455) or the
 *  album page pointing at it (…/kr/album/<slug>/1025660436?i=1025660455), both
 *  → track 1025660455. The storefront matters: an album may only exist in
 *  certain stores, so we must look it up in the right one. Also accepts a bare
 *  numeric id (an album, assumed US). Returns null if the input isn't one of
 *  those. */
export function parseAppleMusicLink(input: string): AppleMusicLink | null {
  const trimmed = input.trim();
  if (/^\d{3,}$/.test(trimmed)) return { kind: "album", id: trimmed, country: "US" };
  if (!/music\.apple\.com/i.test(trimmed)) return null;
  // The id is the last purely-numeric path segment (before any query).
  const [path, query = ""] = trimmed.split(/[?#]/);
  const numeric = path.split("/").filter((s) => /^\d+$/.test(s));
  if (!numeric.length) return null;
  // Storefront is the 2-letter segment right after the host.
  const countryMatch = trimmed.match(/music\.apple\.com\/([a-z]{2})(?:\/|$)/i);
  const country = countryMatch ? countryMatch[1].toUpperCase() : "US";
  // An album link can point at one of its songs: ?i=<track id>.
  const songOnAlbum = query.match(/(?:^|&)i=(\d+)(?:&|$)/);
  if (songOnAlbum) return { kind: "track", id: songOnAlbum[1], country };
  const kind = /\/song\//i.test(path) ? "track" : "album";
  return { kind, id: numeric[numeric.length - 1], country };
}

/** Build a journal-ready Album from a search result. */
export function albumFromSearchResult(r: MusicSearchResult): Album {
  return {
    id: r.id,
    date: "", // assigned when the entry is logged
    title: r.title,
    titleKo: "",
    artist: r.artist,
    genre: r.genre,
    year: r.year,
    format: "Digital",
    cover: coverFromSeed(r.id),
    artworkUrl: r.artworkUrl || undefined,
    releaseDate: r.releaseDate || undefined,
    note: "",
    rating: 0,
    tracks: [],
  };
}

/** Build a journal-ready Album from a lookup detail (e.g. a pasted URL). */
export function albumFromDetail(d: AlbumDetail): Album {
  return {
    id: d.id,
    date: "",
    title: d.title,
    titleKo: "",
    artist: d.artist,
    genre: d.genre || "—",
    year: d.year,
    format: "Digital",
    cover: coverFromSeed(d.id),
    artworkUrl: d.artworkUrl || undefined,
    releaseDate: d.releaseDate || undefined,
    kind: "album",
    note: "",
    rating: 0,
    tracks: d.tracks ?? [],
  };
}

/** The album a single track is logged off: an album's detail, or the album a
 *  song link's lookup describes (TrackDetail.album). */
type TrackAlbum = Pick<
  AlbumDetail,
  "id" | "title" | "artist" | "genre" | "year" | "releaseDate" | "artworkUrl"
>;

/** Build a journal-ready Album for a single TRACK picked from an album (or
 *  found by a pasted song link). Uses the album's artwork; `title` is the track
 *  name and `artist` the track's artist. The id uses an "itrack-" prefix so it
 *  never collides with the album's "itunes-" id and is skipped by the
 *  album-only recovery. */
export function albumFromTrack(d: TrackAlbum, track: TrackItem): Album {
  const collectionId = d.id.replace(/^itunes-/, "");
  const id = `itrack-${collectionId}-${track.trackId}`;
  return {
    id,
    date: "",
    title: track.name,
    titleKo: "",
    artist: track.artist || d.artist,
    genre: d.genre || "—",
    year: d.year,
    format: "Digital",
    cover: coverFromSeed(id),
    artworkUrl: d.artworkUrl || undefined,
    releaseDate: d.releaseDate || undefined,
    kind: "track",
    albumTitle: d.title,
    note: "",
    rating: 0,
    tracks: [],
  };
}

/** The single track an entry's id names — albumFromTrack's "itrack-<collection
 *  id>-<track id>": the album to look it up on, and the track on it. Null for
 *  albums and hand-typed entries. */
export function loggedTrack(id: string): { albumId: string; trackId: number } | null {
  const match = /^itrack-(\d+)-(\d+)$/.exec(id);
  return match ? { albumId: `itunes-${match[1]}`, trackId: Number(match[2]) } : null;
}

/** Build a journal-ready Album the listener typed in themselves. The caller
 *  owns the id (stable while the form is open), and artwork is the optional
 *  cover they picked from their device. */
export function albumFromManual(m: {
  id: string;
  title: string;
  artist: string;
  genre: string;
  artworkUrl?: string;
}): Album {
  return {
    id: m.id,
    date: "", // assigned when the entry is logged
    title: m.title.trim(),
    titleKo: "",
    artist: m.artist.trim() || "Unknown artist",
    genre: m.genre.trim(),
    year: new Date().getFullYear(),
    format: "Manual",
    cover: coverFromSeed(m.id),
    artworkUrl: m.artworkUrl,
    kind: "album",
    note: "",
    rating: 0,
    tracks: [],
  };
}
