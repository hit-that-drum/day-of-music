import { describe, expect, it } from "vitest";

import { coverFromSeed } from "@/lib/day-of-music/cover-seed";
import { COVER_STYLES } from "@/lib/day-of-music/data";
import {
  albumFromManual,
  albumFromTrack,
  parseAppleMusicLink,
  type TrackDetail,
} from "@/lib/day-of-music/music-search";

describe("parseAppleMusicLink", () => {
  it("reads an album page as the album, in the link's store", () => {
    expect(parseAppleMusicLink("https://music.apple.com/kr/album/reboot/1025660436")).toEqual({
      kind: "album",
      id: "1025660436",
      country: "KR",
    });
  });

  it.each([
    // The song's own page, with or without its (percent-encoded) name.
    "https://music.apple.com/kr/song/%EC%82%AC%EB%9E%91%EC%9D%B4/1025660455",
    "https://music.apple.com/kr/song/1025660455",
    // The album page pointing at one of its songs, among other params.
    "https://music.apple.com/kr/album/reboot/1025660436?i=1025660455",
    "https://music.apple.com/kr/album/reboot/1025660436?l=en-GB&i=1025660455&ls=1",
    "music.apple.com/kr/album/reboot/1025660436?i=1025660455",
  ])("reads %s as one song", (link) => {
    expect(parseAppleMusicLink(link)).toEqual({ kind: "track", id: "1025660455", country: "KR" });
  });

  it("takes a bare id as a US album, and anything else as a search", () => {
    expect(parseAppleMusicLink("1025660436")).toEqual({ kind: "album", id: "1025660436", country: "US" });
    expect(parseAppleMusicLink("wonder girls")).toBeNull();
    expect(parseAppleMusicLink("https://music.apple.com/kr/playlist/pl.u-abc")).toBeNull();
  });
});

describe("albumFromTrack", () => {
  // A song link's lookup: the same entry as picking the song off its album.
  it("logs a looked-up song as a single track off its album", () => {
    const found: TrackDetail = {
      track: { trackId: 1025660455, name: "사랑이 떠나려 할 때", artist: "Wonder Girls" },
      album: {
        id: "itunes-1025660436",
        title: "REBOOT",
        artist: "Wonder Girls",
        genre: "K-Pop",
        year: 2015,
        releaseDate: "2015-08-03T07:00:00Z",
        artworkUrl: "https://example.com/600x600bb.jpg",
        trackCount: 12,
      },
    };

    expect(albumFromTrack(found.album, found.track)).toMatchObject({
      id: "itrack-1025660436-1025660455",
      kind: "track",
      title: "사랑이 떠나려 할 때",
      artist: "Wonder Girls",
      albumTitle: "REBOOT",
      genre: "K-Pop",
      year: 2015,
      releaseDate: "2015-08-03T07:00:00Z",
      artworkUrl: "https://example.com/600x600bb.jpg",
      tracks: [],
    });
  });
});

describe("coverFromSeed", () => {
  it("gives the same tile for the same seed, in one of the cover styles", () => {
    for (const seed of ["itunes-1440857781", "itrack-1-2", "manual-abc", ""]) {
      const cover = coverFromSeed(seed);
      expect(coverFromSeed(seed)).toEqual(cover);
      expect(COVER_STYLES).toContain(cover.style);
    }
  });
});

describe("albumFromManual", () => {
  // These fields are saved as-is into the journal (Supabase / localStorage),
  // so a changed default silently changes every new manual entry.
  it("builds the stored album from the form fields", () => {
    expect(
      albumFromManual({
        id: "manual-1",
        title: "  Blue  ",
        artist: " Joni ",
        genre: " Folk ",
        artworkUrl: "data:image/jpeg;base64,AAAA",
      }),
    ).toEqual({
      id: "manual-1",
      date: "",
      title: "Blue",
      titleKo: "",
      artist: "Joni",
      genre: "Folk",
      year: new Date().getFullYear(),
      format: "Manual",
      cover: coverFromSeed("manual-1"),
      artworkUrl: "data:image/jpeg;base64,AAAA",
      kind: "album",
      note: "",
      rating: 0,
      tracks: [],
    });
  });

  it("names a blank artist and leaves artwork out when none was picked", () => {
    const album = albumFromManual({ id: "m", title: "T", artist: "  ", genre: "" });
    expect(album.artist).toBe("Unknown artist");
    expect(album.artworkUrl).toBeUndefined();
  });
});
