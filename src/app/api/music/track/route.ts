// /api/music/track — one song, looked up by its iTunes track id: what a pasted
// Apple Music song link resolves to (music.apple.com/<country>/song/<slug>/<id>,
// or an album link pointing at one of its songs with ?i=<id>).
//
// A song's row carries the album it's on as well (id, name, artwork, release
// date, genre), so one lookup is enough to log either. As in the album route,
// the store the link points at goes first: a song exists only in the stores it
// was released in — the KR store sells some albums as its own edition, under
// ids no other store has (see itunes-lookup.ts) — and that store names it in
// its own language ("사랑이 떠나려 할 때", not "Faded Love").

import { z } from "zod";

import { badRequest, countryParam } from "@/app/api/music/_shared";
import {
  hiResArtwork,
  itunesFetch,
  storefrontsFor,
  withItunesCalls,
  yearOf,
  type ITunesRow,
} from "@/lib/day-of-music/itunes-lookup";
import type { TrackDetail } from "@/lib/day-of-music/music-types";

const lookupParamsSchema = z.object({
  // A bare track id; bounded like the other music params, as the route is public.
  id: z.string().trim().regex(/^\d{1,20}$/, "id must be a numeric iTunes track id"),
  country: countryParam,
});

function trackDetailOf(song: ITunesRow): TrackDetail | null {
  const name = song.trackCensoredName ?? song.trackName;
  if (song.trackId == null || song.collectionId == null || !name) return null;
  const releaseDate = song.releaseDate ?? "";
  return {
    track: { trackId: song.trackId, name, artist: song.artistName ?? "" },
    album: {
      id: `itunes-${song.collectionId}`,
      title: song.collectionName ?? "",
      artist: song.collectionArtistName ?? song.artistName ?? "",
      genre: song.primaryGenreName ?? "—",
      year: yearOf(releaseDate),
      releaseDate,
      artworkUrl: hiResArtwork(song),
      trackCount: song.trackCount ?? 0,
    },
  };
}

// All of one lookup's iTunes calls share a scope, so a 403 midway stops the
// rest (see withItunesCalls).
export function GET(request: Request) {
  return withItunesCalls(() => lookup(request));
}

async function lookup(request: Request) {
  const url = new URL(request.url);
  const parsed = lookupParamsSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return badRequest("Invalid lookup parameters.", parsed.error);

  const { id, country } = parsed.data;
  for (const store of storefrontsFor(country)) {
    // English genre names whatever the store, as the other routes ask for; the
    // titles stay in the store's language either way.
    const rows = await itunesFetch("lookup", { id, country: store, lang: "en_us" });
    const song = rows?.find(
      (x) => x.wrapperType === "track" && x.kind === "song" && x.trackId === Number(id),
    );
    const detail = song && trackDetailOf(song);
    if (detail) return Response.json({ detail });
  }
  return Response.json({ error: "Track not found." }, { status: 404 });
}
