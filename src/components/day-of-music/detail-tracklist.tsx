// detail-tracklist.tsx — Day Detail's Tracklist tab. An album entry lists its
// saved tracks; a single track lists the album it's on, itself marked. On a
// catalog entry any other row — and, for a track, the whole album — can become
// this day's entry: picking one asks first, inline under it, and only the
// confirm switches it (lib/day-of-music/entry-switch.ts). The day, rating and
// note stay. Hand-typed albums keep a read-only list.

"use client";

import { useId, useRef, useState, type HTMLAttributes } from "react";
import { useQuery } from "@tanstack/react-query";

import { formatDisplayDate, type Album } from "@/lib/day-of-music/data";
import {
  albumEntryFrom,
  currentTrackIndex,
  trackEntryFrom,
  trackItemFor,
} from "@/lib/day-of-music/entry-switch";
import { useEscapeLayer } from "@/lib/day-of-music/escape-layers";
import { useT } from "@/lib/day-of-music/i18n";
import { loggedTrack } from "@/lib/day-of-music/music-search";
import { useCountry } from "@/lib/day-of-music/profile";
import { albumDetailQuery } from "@/lib/day-of-music/use-music-search";
import { Button } from "@/components/day-of-music/atoms";

type DetailTracklistProps = {
  album: Album;
  /** Unsaved note / info edits in Day Detail: a switch would drop them along
   *  with the entry they belong to, so the confirm waits for a save. */
  locked: boolean;
  /** Make `to` this day's entry (the caller keeps the day, rating and note). */
  onSwitch: (to: Album) => void;
  /** The tab panel's role, id and label. */
  panelProps: HTMLAttributes<HTMLElement>;
};

// Deterministic track time from index so renders are stable (no hydration drift).
function trackTime(i: number, seed: number): string {
  const base = ((i * 37 + seed * 13) % 200) + 120; // 2:00–5:20-ish, seconds
  const m = Math.floor(base / 60);
  const s = base % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function trackNumber(i: number): string {
  return String(i + 1).padStart(2, "0");
}

export function DetailTracklist(props: DetailTracklistProps) {
  const track = loggedTrack(props.album.id);
  return track ? (
    <TrackOnAlbum {...props} albumId={track.albumId} trackId={track.trackId} />
  ) : (
    <AlbumTracks {...props} />
  );
}

// An album entry: its saved tracklist. The saved names carry no track ids, so
// the album is looked up once a row is picked (the Add flow's cache entry).
function AlbumTracks({ album, locked, onSwitch, panelProps }: DetailTracklistProps) {
  const t = useT();
  const country = useCountry();
  const hintId = useId();
  // Only a catalog album can be looked up for its tracks.
  const switchable = album.kind !== "track" && album.id.startsWith("itunes-");
  const [picked, setPicked] = useState<number | null>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const lookup = useQuery({
    ...albumDetailQuery(album.id, country),
    enabled: switchable && picked !== null,
  });

  if (album.tracks.length === 0) {
    return (
      <div className="dom-addflow-empty" {...panelProps}>
        {album.kind === "track"
          ? album.albumTitle
            ? t("daydetail.singleTrackFrom", { title: album.albumTitle })
            : t("daydetail.singleTrack")
          : switchable
            ? t("daydetail.loadingTracklist")
            : t("daydetail.noTracklist")}
      </div>
    );
  }

  const seed = album.tracks.length;
  if (!switchable) {
    return (
      <ol className="dom-tracklist" {...panelProps}>
        {/* Tracklist order is fixed for a given album, so the index is a stable key. */}
        {album.tracks.map((name, i) => (
          <li key={i}>
            <span className="dom-track-num">{trackNumber(i)}</span>
            <span className="dom-track-name">{name}</span>
            <span className="dom-track-time">{trackTime(i, seed)}</span>
          </li>
        ))}
      </ol>
    );
  }

  const date = formatDisplayDate(album.date, country);
  return (
    <div className="dom-tracks" {...panelProps}>
      <p id={hintId} className="dom-tracks-hint">
        {t("daydetail.tracksHint")}
      </p>
      <ol className="dom-tracklist" data-switch="1">
        {album.tracks.map((name, i) => {
          const open = picked === i;
          const item = open && lookup.data ? trackItemFor(album.tracks, i, lookup.data) : null;
          return (
            <li key={i}>
              <button
                type="button"
                ref={(el) => {
                  rows.current[i] = el;
                }}
                className="dom-track-row"
                aria-expanded={open}
                aria-describedby={hintId}
                onClick={() => setPicked(open ? null : i)}
              >
                <span className="dom-track-num">{trackNumber(i)}</span>
                <span className="dom-track-name">{name}</span>
                <span className="dom-track-time">{trackTime(i, seed)}</span>
              </button>
              {open && (
                <SwitchConfirm
                  status={item ? "ready" : lookup.isPending || lookup.isFetching ? "loading" : "missing"}
                  question={t("daydetail.confirmTrack", { date, title: name })}
                  locked={locked}
                  onConfirm={() => {
                    if (item && lookup.data) onSwitch(trackEntryFrom(lookup.data, item, country));
                  }}
                  onRetry={() => void lookup.refetch()}
                  onCancel={() => {
                    setPicked(null);
                    rows.current[i]?.focus();
                  }}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// A single track: the album it's on, looked up as soon as the tab shows, with
// this track marked. Any other track, or the whole album, can take its place.
function TrackOnAlbum({
  album,
  albumId,
  trackId,
  locked,
  onSwitch,
  panelProps,
}: DetailTracklistProps & { albumId: string; trackId: number }) {
  const t = useT();
  const country = useCountry();
  const hintId = useId();
  const [picked, setPicked] = useState<number | "album" | null>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const albumButton = useRef<HTMLButtonElement>(null);
  const lookup = useQuery(albumDetailQuery(albumId, country));
  const detail = lookup.data;

  // Until the album is in (or when it can't be looked up), say where the
  // track is from, as this tab did before it listed the album.
  if (!detail || detail.trackItems.length === 0) {
    return (
      <div className="dom-addflow-empty" {...panelProps}>
        {lookup.isPending
          ? t("daydetail.loadingAlbumTracks")
          : album.albumTitle
            ? t("daydetail.singleTrackFrom", { title: album.albumTitle })
            : t("daydetail.singleTrack")}
      </div>
    );
  }

  const items = detail.trackItems;
  const current = currentTrackIndex(items, trackId, album.title);
  const seed = items.length;
  const date = formatDisplayDate(album.date, country);
  // Back to whatever opened the question — the row or the album button.
  function cancel() {
    const opener = picked === "album" ? albumButton.current : picked === null ? null : rows.current[picked];
    setPicked(null);
    opener?.focus();
  }

  return (
    <div className="dom-tracks" {...panelProps}>
      <div className="dom-tracks-bar">
        <p id={hintId} className="dom-tracks-hint">
          {t("daydetail.tracksHint")}
        </p>
        <Button
          ref={albumButton}
          variant="ghost"
          size="sm"
          aria-expanded={picked === "album"}
          onClick={() => setPicked(picked === "album" ? null : "album")}
        >
          {t("daydetail.switchToAlbum")}
        </Button>
      </div>
      {picked === "album" && (
        <SwitchConfirm
          status="ready"
          question={t("daydetail.confirmAlbum", { date, title: detail.title })}
          locked={locked}
          onConfirm={() => onSwitch(albumEntryFrom(detail, country))}
          onCancel={cancel}
        />
      )}
      <ol className="dom-tracklist" data-switch="1">
        {items.map((item, i) => {
          if (i === current) {
            return (
              <li key={i}>
                <div className="dom-track-row" aria-current="true">
                  <span className="dom-track-num">{trackNumber(i)}</span>
                  <span className="dom-track-name">{item.name}</span>
                  <span className="dom-track-current">{t("daydetail.currentTrack")}</span>
                </div>
              </li>
            );
          }
          const open = picked === i;
          return (
            <li key={i}>
              <button
                type="button"
                ref={(el) => {
                  rows.current[i] = el;
                }}
                className="dom-track-row"
                aria-expanded={open}
                aria-describedby={hintId}
                onClick={() => setPicked(open ? null : i)}
              >
                <span className="dom-track-num">{trackNumber(i)}</span>
                <span className="dom-track-name">{item.name}</span>
                <span className="dom-track-time">{trackTime(i, seed)}</span>
              </button>
              {open && (
                <SwitchConfirm
                  status="ready"
                  question={t("daydetail.confirmTrack", { date, title: item.name })}
                  locked={locked}
                  onConfirm={() => onSwitch(trackEntryFrom(detail, item, country))}
                  onCancel={cancel}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

type SwitchStatus = "loading" | "ready" | "missing";

// The inline "switch to …?" question under the picked row (or the album
// button). Escape cancels it rather than closing the modal.
function SwitchConfirm({
  status,
  question,
  locked,
  onConfirm,
  onCancel,
  onRetry,
}: {
  status: SwitchStatus;
  question: string;
  locked: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Look the album up again after it couldn't be (`missing`). */
  onRetry?: () => void;
}) {
  const t = useT();
  const questionId = useId();
  // One switch per question: the panel is replaced once the journal has it.
  const [sent, setSent] = useState(false);
  useEscapeLayer(onCancel);

  return (
    <div className="dom-confirm dom-switch-confirm">
      <span id={questionId} className="dom-confirm-q" role="status">
        {status === "loading"
          ? t("daydetail.loadingTrack")
          : status === "missing"
            ? t("daydetail.trackNotFound")
            : question}
      </span>
      {status === "ready" && locked && (
        <span className="dom-edit-hint">{t("daydetail.saveBeforeEdit")}</span>
      )}
      {status === "ready" && (
        <Button
          size="sm"
          aria-describedby={questionId}
          disabled={locked || sent}
          onClick={() => {
            setSent(true);
            onConfirm();
          }}
        >
          {t("action.switch")}
        </Button>
      )}
      {status === "missing" && onRetry && (
        <Button size="sm" variant="ghost" onClick={onRetry}>
          {t("action.retry")}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={onCancel}>
        {t("action.cancel")}
      </Button>
    </div>
  );
}
