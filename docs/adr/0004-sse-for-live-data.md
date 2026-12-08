# 0004. Server-Sent Events for live data

- Status: accepted
- Date: 2026-12-07

## Context and problem

The console shows changes as they happen: service states, activity, and later Kafka messages and
queue statistics. Data flows from the server to the browser only.

## Options considered

- **Server-Sent Events**
- **WebSocket**
- **Polling**

## Decision

**SSE** at `/api/v1/events`, with named events (`service-state`, `image-pull`, `activity`). It is
plain HTTP, reconnects by itself, and fits a one-way stream. Each subscriber has its own buffer,
so a burst never fails a slow stream; after a reconnect the UI reloads the full state.

## Consequences

- Good: no extra protocol; works through the same local-request filter; trivial to consume.
- Bad: one direction only; actions stay REST calls (which is what we want).
- Later streams cap events per second and send batches with an "N omitted" counter.
