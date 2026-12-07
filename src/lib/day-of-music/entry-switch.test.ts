import { describe, expect, it } from "vitest";

import {
  albumEntryFrom,
  currentTrackIndex,
  trackEntryFrom,
  trackItemFor,
} from "@/lib/day-of-music/entry-switch";
import { loggedTrack, type AlbumDetail } from "@/lib/day-of-music/music-search";
import { TRACKLIST_VERSION } from "@/lib/day-of-music/music-types";

const detail: AlbumDetail = {
  id: "itunes-100",
  title: "Album",
  artist: "Band",
  genre: "Pop",
  year: 2011,
  releaseDate: "2011-11-07T08:00:00Z",
  artworkUrl: "https://example.com/a.jpg",
  trackCount: 3,
  tracks: ["One", "Two", "Three"],
  trackItems: [
    { trackId: 11, name: "One", artist: "Band" },
    { trackId: 12, name: "Two", artist: "Band feat. Guest" },
    { trackId: 13, name: "Three", artist: "Band" },
  ],
};

describe("trackItemFor", () => {
  it("takes the same position when the saved name agrees", () => {
    expect(trackItemFor(["One", "Two", "Three"], 1, detail)?.trackId).toBe(12);
  });

  it("finds the track by name when the saved list is ordered differently", () => {
    expect(trackItemFor(["Three", "One"], 0, detail)?.trackId).toBe(13);
  });

  it("is null for a name the lookup doesn't have, or a row past the end", () => {
    expect(trackItemFor(["Bonus"], 0, detail)).toBeNull();
    expect(trackItemFor(["One"], 4, detail)).toBeNull();
  });
});

describe("currentTrackIndex", () => {
  it("matches the track id first, then the title", () => {
    expect(currentTrackIndex(detail.trackItems, 13, "One")).toBe(2);
    expect(currentTrackIndex(detail.trackItems, 99, "Two")).toBe(1);
    expect(currentTrackIndex(detail.trackItems, 99, "Bonus")).toBe(-1);
  });
});

describe("trackEntryFrom", () => {
  it("builds the track entry the Add flow would, tagged with the store", () => {
    const entry = trackEntryFrom(detail, detail.trackItems[1], "KR");
    expect(entry).toMatchObject({
      id: "itrack-100-12",
      kind: "track",
      title: "Two",
      artist: "Band feat. Guest",
      albumTitle: "Album",
      artworkUrl: "https://example.com/a.jpg",
      tracksCountry: "KR",
      tracksVersion: TRACKLIST_VERSION,
    });
    // …and its id leads back to the album and the track.
    expect(loggedTrack(entry.id)).toEqual({ albumId: "itunes-100", trackId: 12 });
  });
});

describe("albumEntryFrom", () => {
  it("builds the album with its tracklist, tagged with the store", () => {
    expect(albumEntryFrom(detail, "KR")).toMatchObject({
      id: "itunes-100",
      kind: "album",
      title: "Album",
      tracks: ["One", "Two", "Three"],
      tracksCountry: "KR",
      tracksVersion: TRACKLIST_VERSION,
    });
  });

  it("leaves an album without a tracklist untagged", () => {
    const entry = albumEntryFrom({ ...detail, tracks: [], trackItems: [] }, "KR");
    expect(entry.tracksCountry).toBeUndefined();
    expect(entry.tracksVersion).toBeUndefined();
  });
});

describe("loggedTrack", () => {
  it("reads only single-track ids", () => {
    expect(loggedTrack("itrack-100-12")).toEqual({ albumId: "itunes-100", trackId: 12 });
    expect(loggedTrack("itunes-100")).toBeNull();
    expect(loggedTrack("manual-1733-ab12c")).toBeNull();
  });
});
