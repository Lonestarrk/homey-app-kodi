# Design

## Context

See proposal.md for motivation. The app has no dependencies, keeps the library in memory for five minutes and polls Kodi's JSON-RPC API.

## Goals / Non-Goals

**Goals:**
- No new packages, and no cloud service unless the user opts in.

**Non-Goals:**
- Suggesting movies that are not in the library.
- Going to a chapter by number: Kodi's JSON-RPC API can only step.

## Decisions

- **Edit distance on whole titles and per word**, after the exact search has found nothing. Words that sound alike are compared with a simplified spelling. Kodi's own filter only does substring matches, and a search package would be large for this.
- **Two limits:** a title is listed at 65 % likeness, but played only at 78 % and 8 points ahead of the next. One wrong letter in a four-letter title gives 75 %, so "Heat" never starts "Beat".
- **Numbers must match exactly**, so a sequel is never mistaken for another.
- **Ratings come from Kodi first.** Which ones exist depends on the scraper; Rotten Tomatoes is usually missing. Rotten Tomatoes has no open API, so OMDb fills in, with the user's own key.
- **Lookups are few and lazy:** random candidates, five at a time, for at most five seconds, until one is good enough. Results are kept in memory. This fits the flow time limit and OMDb's daily quota.
- **All ratings are percentages** in the card, so one field works for every source.
- **The suggestion is remembered on the device**, because standard flows cannot use action tokens.
- **Chapters use `Input.ExecuteAction`** with `chapterorbigstepforward` and `chapterorbigstepback`, which Kodi's seek handler implements with a big step as fallback.

## Risks / Trade-offs

- [Only tested against a fake Kodi and fake OMDb replies] → The owner tests on real devices before release.
- [The `ratings` field needs Kodi 17 or later] → Stated in the README.
- [Few movies are good enough and most lack ratings, so five seconds may not be enough] → Results are kept, so running the card again continues the search.
- [The likeness limits are chosen by hand] → They are constants in one place, covered by tests.
