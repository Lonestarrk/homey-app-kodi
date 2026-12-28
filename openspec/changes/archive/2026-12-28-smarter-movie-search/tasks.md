# Tasks

## 1. Search

- [x] 1.1 Tolerate inexact titles without guessing, and verify with the tests for misspellings, sequels and years
- [x] 1.2 Add the movie list action, and verify that its test covers the limit, empty search and no match
- [x] 1.3 Reload the library before reporting a missing title and report an empty library, and verify with tests

## 2. Suggestions

- [x] 2.1 Read ratings from Kodi and OMDb, and verify with tests of both formats
- [x] 2.2 Add the suggest and play-suggestion actions, and verify with tests for genre, rating, repeats and errors
- [x] 2.3 Add the OMDb key setting, and verify that a test shows no lookups without a key
- [x] 2.4 Describe ratings and the OMDb key in the README, and verify that the text matches the cards

## 3. Playback

- [x] 3.1 Add the chapter action, and verify with a test of both directions and of nothing playing

## 4. Integration

- [x] 4.1 Verify that `npm test` passes and that `homey app validate` accepts the manifest
