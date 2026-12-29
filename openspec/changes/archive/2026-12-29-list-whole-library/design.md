# Design

## Context

See proposal.md for motivation. An assistant connected to Homey can run flow cards and read their tokens, but cannot reach Kodi or an endpoint of the app.

## Goals / Non-Goals

**Non-Goals:**
- Listing episodes.
- A web endpoint.

## Decisions

- **Movies and series have a card each**, so a question about one does not wait for the other.
- **One line per title, with the fields in a fixed order**, which is shorter than JSON. Unknown fields are left empty.
- **The library is read anew each time**, because the caller keeps the list and wants it current.

## Risks / Trade-offs

- [A large library gives a long text, and Homey may limit the size of a token] → Only tested against a fake Kodi, with 1500 movies. The limit is not known until it is tried on the Homey.
- [A slow Kodi may not answer within the time of a card] → The action fails with an error, and works again on the next try.
