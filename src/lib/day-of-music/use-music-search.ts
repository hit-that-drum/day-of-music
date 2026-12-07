// use-music-search.ts — step 1 of the Add flow: a debounced catalog search
// through /api/music/search, or a pasted Apple Music link resolved through
// /api/music/album (an album) or /api/music/track (a song), plus the "See
// all" paging and the one result whose tracklist is expanded for picking a
// single track. A new query resets both.

import { useEffect, useMemo, useState } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";

import type { Album } from "@/lib/day-of-music/data";
import {
  albumFromDetail,
  albumFromSearchResult,
  albumFromTrack,
  fetchAlbumDetail,
  fetchTrackDetail,
  parseAppleMusicLink,
  searchMusic,
  type AlbumDetail,
} from "@/lib/day-of-music/music-search";

// Compact by default (8 results); "See all" fetches a larger batch and reveals
// it PAGE results at a time as the list scrolls.
const COMPACT_COUNT = 8;
const ALL_LIMIT = 50;
const PAGE = 12;
// Catalog answers barely change within a session; refetching them only spends
// the iTunes rate limit.
const MUSIC_STALE_TIME = 5 * 60 * 1000;

/** One album's lookup (tracklist + track ids) as a query, so the Add flow's
 *  expanded result and Day Detail's Tracklist share one cache entry per album
 *  and store. Disabled without an id. A failed lookup (null) is stale at once:
 *  the next look at that album tries again instead of showing the failure for
 *  the rest of MUSIC_STALE_TIME. */
export function albumDetailQuery(id: string | null, country: string) {
  return queryOptions({
    queryKey: ["album-detail", id, country],
    queryFn: () => fetchAlbumDetail(id!, { country }),
    enabled: Boolean(id),
    staleTime: (query) => (query.state.data === null ? 0 : MUSIC_STALE_TIME),
  });
}

function useDebounced(value: string, delayMs: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export type MusicSearch = {
  query: string;
  /** A new query goes back to the compact list with nothing expanded. */
  setQuery: (query: string) => void;
  /** The results to show: the visible slice of the search, the album a pasted
   *  album link resolved to, or a pasted song link's song and then its album. */
  results: Album[];
  /** The query is an Apple Music link (or bare catalog id), not a search. */
  pastedLink: boolean;
  searching: boolean;
  /** "See all" is fetching its larger batch. */
  loadingMore: boolean;
  /** A pasted link that resolved to nothing: invalid or unavailable. */
  linkNotFound: boolean;
  noMatches: boolean;
  searchFailed: boolean;
  /** The compact search came back full, so more likely exist. */
  canSeeAll: boolean;
  seeAll: () => void;
  /** Reveal the next page of the fetched batch (infinite scroll). */
  showMore: () => void;
  expandedId: string | null;
  setExpandedId: (id: string | null) => void;
  /** The expanded album's tracklist once it loads (null while loading or when
   *  it couldn't be fetched). */
  expandedDetail: AlbumDetail | null;
  expandedLoading: boolean;
};

/** Search the listener's storefront (`country`) first; the route falls back
 *  to the common stores after it. */
export function useMusicSearch(country: string): MusicSearch {
  const [query, setQueryState] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const debouncedQuery = useDebounced(query.trim(), 300);
  // If the query is an Apple Music album or song link (or bare catalog id),
  // resolve it directly via the lookup API instead of running a text search.
  const pastedLink = parseAppleMusicLink(debouncedQuery);

  const limit = showAll ? ALL_LIMIT : COMPACT_COUNT;
  const search = useQuery({
    queryKey: ["music-search", debouncedQuery, limit, country],
    queryFn: () => searchMusic(debouncedQuery, { limit, country }),
    enabled: debouncedQuery.length >= 2 && !pastedLink,
    staleTime: MUSIC_STALE_TIME,
    retry: 1,
    // Keep the current results visible while a larger batch loads.
    placeholderData: (prev) => prev,
  });

  // Look a link up in the storefront it points at (e.g. KR), since an album
  // or song may not exist in the default US store. No retry: the fetchers
  // resolve null on failure instead of throwing.
  const urlAlbum = useQuery({
    queryKey: ["music-url", pastedLink?.id, pastedLink?.country],
    queryFn: () => fetchAlbumDetail(pastedLink!.id, { country: pastedLink!.country }),
    enabled: pastedLink?.kind === "album",
    staleTime: MUSIC_STALE_TIME,
  });
  const urlTrack = useQuery({
    queryKey: ["music-url-track", pastedLink?.id, pastedLink?.country],
    queryFn: () => fetchTrackDetail(pastedLink!.id, { country: pastedLink!.country }),
    enabled: pastedLink?.kind === "track",
    staleTime: MUSIC_STALE_TIME,
  });
  const urlLookup = pastedLink?.kind === "track" ? urlTrack : urlAlbum;

  // Tracklist of the expanded album, for picking a single track.
  const expanded = useQuery(albumDetailQuery(expandedId, country));

  const allResults = useMemo(() => {
    // Pasted-link mode: a resolved album (or nothing yet) — or for a song, the
    // song itself, then the album it's on, so either can be logged.
    if (pastedLink?.kind === "track") {
      const found = urlTrack.data;
      return found
        ? [albumFromTrack(found.album, found.track), albumFromSearchResult(found.album)]
        : [];
    }
    if (pastedLink) {
      return urlAlbum.data ? [albumFromDetail(urlAlbum.data)] : [];
    }
    // First of any repeated id only — results are keyed by id.
    const seen = new Set<string>();
    return (search.data ?? [])
      .map(albumFromSearchResult)
      .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)));
  }, [pastedLink, urlAlbum.data, urlTrack.data, search.data]);

  const results = showAll
    ? allResults.slice(0, visibleCount)
    : allResults.slice(0, COMPACT_COUNT);

  const searching =
    debouncedQuery.length >= 2 && (pastedLink ? urlLookup.isFetching : search.isFetching);

  return {
    query,
    setQuery: (next) => {
      setQueryState(next);
      setShowAll(false);
      setVisibleCount(PAGE);
      setExpandedId(null);
    },
    results,
    pastedLink: Boolean(pastedLink),
    searching,
    loadingMore: showAll && search.isFetching,
    linkNotFound: Boolean(pastedLink) && !urlLookup.isFetching && !urlLookup.data,
    noMatches: !pastedLink && Boolean(query) && !searching && !results.length,
    searchFailed: search.isError,
    canSeeAll:
      !pastedLink && !showAll && (search.data?.length ?? 0) >= COMPACT_COUNT && !searching,
    seeAll: () => {
      setShowAll(true);
      setVisibleCount(PAGE);
    },
    showMore: () => {
      if (showAll && visibleCount < allResults.length) {
        setVisibleCount((c) => Math.min(c + PAGE, allResults.length));
      }
    },
    expandedId,
    setExpandedId,
    expandedDetail: expandedId ? (expanded.data ?? null) : null,
    expandedLoading: expanded.isFetching,
  };
}
