// add-flow.tsx — Add / Log Album: a 3-step modal (find → pick days → rate +
// note). Step 1 searches the music catalog through the iTunes proxy, resolves
// a pasted Apple Music album or song link (use-music-search.ts), or takes a
// manual entry for music that isn't on Apple Music. Day Detail reopens it two
// ways: Replace album (all three steps, on the entry's day) and Edit (the
// entry's album kept: days → rating + note, filled in from the entry).

"use client";

import { Fragment, useMemo, useState, type Dispatch, type SetStateAction } from "react";

import {
  addDays,
  fmtDate,
  formatDisplayDate,
  parseDate,
  startOfWeek,
  weekDays,
  type Album,
} from "@/lib/day-of-music/data";
import {
  albumFromManual,
  albumFromTrack,
  type AlbumDetail,
} from "@/lib/day-of-music/music-search";
import { dayConflict } from "@/lib/day-of-music/entry-edit";
import { readManualArtwork } from "@/lib/day-of-music/manual-artwork";
import { useCountry } from "@/lib/day-of-music/profile";
import { useJournal } from "@/lib/day-of-music/use-journal";
import { useDateNames, useT } from "@/lib/day-of-music/i18n";
import { useMusicSearch } from "@/lib/day-of-music/use-music-search";
import { Cover } from "@/components/day-of-music/cover";
import { RatingInput } from "@/components/day-of-music/rating-input";
import { Button } from "@/components/day-of-music/atoms";
import { Modal, focusUnlessPhone } from "@/components/day-of-music/modal";

export type NewEntry = {
  /** One or more days to log this album on. The same album/rating/note is
   *  written to each date (one album per day per theme). */
  dates: string[];
  rating: number;
  note: string;
  /** The picked album (a search result, pasted link, track or manual entry).
   *  Its metadata always travels with the entry — that's what lets the journal
   *  render and sync it on another device. */
  album: Album;
};

type Step = 1 | 2 | 3;

// Manual entry: music that isn't on Apple Music (e.g. found on YouTube). The
// cover is the user's own picture as a (downscaled) data URL, or null for the
// typographic tile.
type ManualFields = { title: string; artist: string; genre: string; art: string | null };
const EMPTY_MANUAL: ManualFields = { title: "", artist: "", genre: "", art: null };

type AddFlowProps = {
  onClose: () => void;
  onSave: (entry: NewEntry) => void;
  /** The day the flow opens on (YYYY-MM-DD), selected in the day picker. */
  initialDate: string;
  /** Replace album: initialDate's entry is the one being replaced, so the
   *  days step doesn't warn about it. */
  replacing?: boolean;
  /** Edit: the entry logged on initialDate. The flow opens on the days step
   *  with its album, rating and note; the caller decides what a save writes
   *  (lib/day-of-music/entry-edit.ts). Read once, on open. */
  editing?: Album;
};

export function AddFlow({ onClose, onSave, initialDate, replacing, editing }: AddFlowProps) {
  const t = useT();
  const names = useDateNames();
  const { albumsByDate } = useJournal();
  // Editing skips the album step: it shows as step 1 of 2.
  const firstStep: Step = editing ? 2 : 1;
  const [step, setStep] = useState<Step>(firstStep);
  const [picked, setPicked] = useState<Album | null>(editing ?? null);
  // Days to log on. Multiple days can be selected so the same album is logged
  // across several dates at once.
  const [selectedDates, setSelectedDates] = useState<Set<string>>(
    () => new Set([initialDate]),
  );
  // The day whose week is currently shown in the picker. Independent of the
  // selection so the user can navigate weeks and pick days across them.
  const [weekAnchor, setWeekAnchor] = useState(initialDate);
  const [rating, setRating] = useState(editing?.rating ?? 0);
  const [note, setNote] = useState(editing?.note ?? "");
  // What a save would overwrite on the picked days: the entry this flow is
  // about (edited or replaced) never counts.
  const conflict = dayConflict(selectedDates, albumsByDate, {
    ownDate: editing || replacing ? initialDate : undefined,
    editing: Boolean(editing),
  });

  function toggleDate(k: string) {
    setSelectedDates((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  const [manualMode, setManualMode] = useState(false);
  const [manual, setManual] = useState<ManualFields>(EMPTY_MANUAL);
  // Stable id for the manual album, created once per modal open.
  const [manualId] = useState(
    () => `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );

  // Search the user's preferred storefront first (server falls back to the
  // common stores after it).
  const country = useCountry();
  const music = useMusicSearch(country);

  // Infinite scroll: reveal more of the already-fetched batch near the bottom.
  function handleResultsScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) music.showMore();
  }

  // Show the week containing the currently-selected day, so a day picked from
  // the month view (outside the viewed week) still appears and stays selected.
  const weekStart = useMemo(() => startOfWeek(parseDate(weekAnchor)), [weekAnchor]);
  const pickerDays = useMemo(() => weekDays(weekStart), [weekStart]);

  // The step as the header counts it: an edit has no album step.
  const shownStep = step - firstStep + 1;
  const totalSteps = 3 - firstStep + 1;

  return (
    <Modal label={t(editing ? "addflow.editModalLabel" : "addflow.modalLabel")} onClose={onClose}>
      <div className="dom-modal-panel dom-addflow">
        <div className="dom-addflow-eyebrow">
          {t(editing ? "addflow.editEyebrow" : "addflow.eyebrow")}
        </div>
        <h1 className="dom-addflow-title">
          {t("addflow.step", { step: shownStep, total: totalSteps })}
        </h1>

        <div className="dom-addflow-progress">
          <div
            className="dom-addflow-progress-fill"
            style={{ width: `${(shownStep / totalSteps) * 100}%` }}
          />
        </div>

        {step === 1 && !manualMode && (
          <div className="dom-addflow-body">
            <label className="dom-addflow-label">{t("addflow.findLabel")}</label>
            <input
              className="dom-input"
              ref={focusUnlessPhone}
              placeholder={t("addflow.searchPlaceholder")}
              value={music.query}
              onChange={(e) => music.setQuery(e.target.value)}
            />
            <div className="dom-addflow-results" onScroll={handleResultsScroll}>
              {music.results.map((a) => {
                const expandable = a.id.startsWith("itunes-");
                return (
                  <Fragment key={a.id}>
                    <button
                      className="dom-addflow-result"
                      data-active={picked?.id === a.id ? "1" : "0"}
                      aria-pressed={picked?.id === a.id}
                      onClick={() => {
                        setPicked(a);
                        music.setExpandedId(expandable ? a.id : null);
                      }}
                    >
                      <Cover album={a} size={56} />
                      <div className="dom-addflow-result-info">
                        <div className="dom-addflow-result-title">{a.title}</div>
                        <div className="dom-addflow-result-artist">
                          {/* A song (from a pasted song link) names its album,
                              which is listed right below it. */}
                          {a.artist} ·{" "}
                          {a.kind === "track" && a.albumTitle
                            ? t("common.fromAlbum", { title: a.albumTitle })
                            : a.year}
                        </div>
                      </div>
                      {picked?.id === a.id && <span className="dom-addflow-check">✓</span>}
                    </button>
                    {music.expandedId === a.id && (
                      <TrackPanel
                        detail={music.expandedDetail}
                        loading={music.expandedLoading}
                        picked={picked}
                        onPick={setPicked}
                      />
                    )}
                  </Fragment>
                );
              })}
              {music.canSeeAll && (
                <button
                  type="button"
                  className="dom-addflow-seeall"
                  onClick={music.seeAll}
                >
                  {t("addflow.seeAll")}
                </button>
              )}
              {music.loadingMore && (
                <div className="dom-addflow-empty">{t("addflow.loadingMore")}</div>
              )}
              {music.searching && !music.results.length && (
                <div className="dom-addflow-empty">
                  {music.pastedLink ? t("addflow.readingLink") : t("addflow.searching")}
                </div>
              )}
              {music.linkNotFound && (
                <div className="dom-addflow-empty">{t("addflow.linkError")}</div>
              )}
              {music.noMatches && (
                <div className="dom-addflow-empty">{t("addflow.noMatches")}</div>
              )}
              {music.searchFailed && (
                <div className="dom-addflow-empty">{t("addflow.searchUnavailable")}</div>
              )}
            </div>
            <button
              type="button"
              className="dom-addflow-manual-link"
              onClick={() => setManualMode(true)}
            >
              {t("addflow.manualLink")}
            </button>
          </div>
        )}

        {step === 1 && manualMode && (
          <ManualEntryForm value={manual} onChange={setManual} onBack={() => setManualMode(false)} />
        )}

        {step === 2 && (
          <div className="dom-addflow-body">
            <label className="dom-addflow-label">{t("addflow.pickDays")}</label>
            <div className="dom-addflow-weeknav">
              <button
                type="button"
                className="dom-addflow-weeknav-btn"
                aria-label={t("aria.prevWeek")}
                onClick={() => setWeekAnchor(fmtDate(addDays(weekStart, -7)))}
              >
                ←
              </button>
              <span className="dom-addflow-weeknav-label">
                {formatDisplayDate(weekStart, country, "short")} – {formatDisplayDate(addDays(weekStart, 6), country, "short")}
              </span>
              <button
                type="button"
                className="dom-addflow-weeknav-btn"
                aria-label={t("aria.nextWeek")}
                onClick={() => setWeekAnchor(fmtDate(addDays(weekStart, 7)))}
              >
                →
              </button>
            </div>
            <div className="dom-addflow-datestack">
              {pickerDays.map((d) => {
                const k = fmtDate(d);
                // A dot marks a day that already holds an entry, as in the
                // detail's date picker; the full date names it for AT.
                const logged = albumsByDate[k];
                const label = `${names.monthDayShort(d)}, ${names.weekdayShort(d)}`;
                return (
                  <button
                    key={k}
                    className="dom-addflow-date"
                    data-active={selectedDates.has(k) ? "1" : "0"}
                    data-logged={logged ? "1" : "0"}
                    aria-pressed={selectedDates.has(k)}
                    aria-label={logged ? t("aria.dayLogged", { date: label, title: logged.title }) : label}
                    onClick={() => toggleDate(k)}
                  >
                    <span className="dom-addflow-date-num">{d.getDate()}</span>
                    <span className="dom-addflow-date-dow">{names.weekdayShort(d)}</span>
                  </button>
                );
              })}
            </div>
            {selectedDates.size > 0 && (
              <div className="dom-addflow-selected">
                {selectedDates.size === 1
                  ? t("addflow.daySelected", {
                      date: formatDisplayDate([...selectedDates][0], country),
                    })
                  : t("addflow.daysSelected", { count: selectedDates.size })}
              </div>
            )}
            {conflict && (
              <div className="dom-addflow-warn" role="status">
                {conflict.kind === "swap"
                  ? t("addflow.willSwap", {
                      title: conflict.day.title,
                      date: formatDisplayDate(conflict.day.date, country),
                    })
                  : conflict.days.length === 1
                    ? t("addflow.willReplaceOne", {
                        title: conflict.days[0].title,
                        date: formatDisplayDate(conflict.days[0].date, country),
                      })
                    : t("addflow.willReplaceMany", { count: conflict.days.length })}
              </div>
            )}
            {picked && (
              <div className="dom-addflow-preview">
                <Cover album={picked} size={88} />
                <div>
                  <div className="dom-addflow-preview-title">{picked.title}</div>
                  <div className="dom-addflow-preview-artist">{picked.artist}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="dom-addflow-body">
            <label className="dom-addflow-label">{t("addflow.yourRating")}</label>
            <RatingInput
              value={rating}
              onChange={setRating}
              label={t("addflow.yourRating")}
              size="lg"
            />
            <label className="dom-addflow-label" style={{ marginTop: 14 }}>
              {t("field.note")}
            </label>
            <textarea
              className="dom-input dom-textarea"
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("addflow.notePlaceholder")}
            />
          </div>
        )}

        <div className="dom-addflow-actions">
          {step > firstStep ? (
            <Button variant="ghost" onClick={() => setStep(step === 3 ? 2 : 1)}>
              ← {t("action.back")}
            </Button>
          ) : (
            <div />
          )}
          {step < 3 ? (
            <Button
              disabled={
                (step === 1 && (manualMode ? !manual.title.trim() || !manual.genre.trim() : !picked)) ||
                (step === 2 && selectedDates.size === 0)
              }
              onClick={() => {
                // Leaving step 1 in manual mode: turn the typed fields into the
                // picked album so steps 2–3 (and Save) work unchanged.
                if (step === 1 && manualMode) {
                  setPicked(
                    albumFromManual({
                      id: manualId,
                      title: manual.title,
                      artist: manual.artist,
                      genre: manual.genre,
                      artworkUrl: manual.art ?? undefined,
                    }),
                  );
                }
                setStep(step === 1 ? 2 : 3);
              }}
            >
              {t("action.continue")} →
            </Button>
          ) : (
            <Button
              onClick={() => {
                const dates = [...selectedDates].sort();
                if (picked && dates.length) {
                  onSave({ dates, rating, note, album: picked });
                }
                onClose();
              }}
            >
              {t(editing ? "addflow.saveChanges" : "addflow.saveEntry")}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

// Step 1's manual-entry fields. Controlled: AddFlow keeps the values and turns
// them into the picked album when the user continues.
function ManualEntryForm({
  value,
  onChange,
  onBack,
}: {
  value: ManualFields;
  onChange: Dispatch<SetStateAction<ManualFields>>;
  onBack: () => void;
}) {
  const t = useT();
  const set = (patch: Partial<ManualFields>) => onChange((m) => ({ ...m, ...patch }));

  function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file later
    if (!file) return;
    void readManualArtwork(file).then((art) => set({ art }));
  }

  return (
    <div className="dom-addflow-body">
      <button type="button" className="dom-addflow-manual-back" onClick={onBack}>
        ← {t("addflow.manualBack")}
      </button>

      <label className="dom-addflow-label">{t("addflow.coverImage")}</label>
      <div className="dom-addflow-manual-cover">
        <label className="dom-addflow-imagedrop">
          {value.art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value.art} alt={t("addflow.coverPreview")} />
          ) : (
            <span>＋ {t("addflow.addPicture")}</span>
          )}
          <input type="file" accept="image/*" hidden onChange={handlePickImage} />
        </label>
        {value.art && (
          <button
            type="button"
            className="dom-addflow-manual-removeimg"
            onClick={() => set({ art: null })}
          >
            {t("addflow.removePicture")}
          </button>
        )}
      </div>

      <label className="dom-addflow-label">{t("field.title")}</label>
      <input
        className="dom-input"
        ref={focusUnlessPhone}
        placeholder={t("addflow.titlePlaceholder")}
        value={value.title}
        onChange={(e) => set({ title: e.target.value })}
      />

      <label className="dom-addflow-label" style={{ marginTop: 4 }}>
        {t("field.artist")}
      </label>
      <input
        className="dom-input"
        placeholder={t("addflow.artistPlaceholder")}
        value={value.artist}
        onChange={(e) => set({ artist: e.target.value })}
      />

      <label className="dom-addflow-label" style={{ marginTop: 4 }}>
        {t("field.genre")}
      </label>
      <input
        className="dom-input"
        placeholder={t("addflow.genrePlaceholder")}
        value={value.genre}
        onChange={(e) => set({ genre: e.target.value })}
      />
    </div>
  );
}

// The expandable tracklist under a search result. Lets the user log the whole
// album or pick a single track. Rendered only while a result is expanded.
function TrackPanel({
  detail,
  loading,
  picked,
  onPick,
}: {
  detail: AlbumDetail | null;
  loading: boolean;
  picked: Album | null;
  onPick: (album: Album) => void;
}) {
  const t = useT();
  // Bail before `detail` resolves — this also narrows it for albumFromTrack
  // below, so no non-null assertion is needed.
  if (!detail) {
    return (
      <div className="dom-addflow-tracks">
        <div className="dom-addflow-tracks-label">{t("addflow.pickTrack")}</div>
        <div className="dom-addflow-empty">
          {loading ? t("addflow.loadingTracks") : t("addflow.tracksError")}
        </div>
      </div>
    );
  }

  return (
    <div className="dom-addflow-tracks">
      <div className="dom-addflow-tracks-label">{t("addflow.pickTrack")}</div>
      {detail.trackItems.length > 0 ? (
        detail.trackItems.map((track) => {
          // Build the track album once so the compared id and the picked id
          // always match — the resolved detail's collection id may differ from
          // the row's id (the route falls back to an edition with tracks).
          const trackAlbum = albumFromTrack(detail, track);
          return (
            <button
              key={track.trackId}
              className="dom-addflow-track"
              data-active={picked?.id === trackAlbum.id ? "1" : "0"}
              aria-pressed={picked?.id === trackAlbum.id}
              onClick={() => onPick(trackAlbum)}
            >
              <span className="dom-addflow-track-name">{track.name}</span>
              <span className="dom-addflow-track-artist">{track.artist}</span>
              {picked?.id === trackAlbum.id && (
                <span className="dom-addflow-check">✓</span>
              )}
            </button>
          );
        })
      ) : (
        <div className="dom-addflow-empty">{t("addflow.tracksError")}</div>
      )}
    </div>
  );
}
