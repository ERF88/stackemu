package io.github.erf88.stackemu.services.wiremock.adapter.rest;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.wiremock.application.JournalTail;
import io.github.erf88.stackemu.services.wiremock.domain.JournalBatch;
import io.smallrye.common.annotation.Blocking;
import io.smallrye.mutiny.Multi;
import io.smallrye.mutiny.subscription.MultiEmitter;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.sse.OutboundSseEvent;
import jakarta.ws.rs.sse.Sse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jboss.logging.Logger;

/**
 * The request journal, live, as Server-Sent Events: {@code requests} batches, then maybe one {@code
 * failed}. A quiet stream sends a {@code keep-alive} comment every 15 s, so a connection that is
 * gone fails a write and ends the stream.
 */
@Path("/v1/services/wiremock/requests/stream")
@Tag(name = "WireMock requests")
public class RequestStreamResource {
  private static final Logger LOG = Logger.getLogger(RequestStreamResource.class);
  private static final long POLL_NANOS = TimeUnit.SECONDS.toNanos(1);
  private static final Duration KEEP_ALIVE = Duration.ofSeconds(15);

  private final CurrentWireMock wiremock;
  private final WireMockProblems problems;

  public RequestStreamResource(CurrentWireMock wiremock, WireMockProblems problems) {
    this.wiremock = wiremock;
    this.problems = problems;
  }

  /** Checks readiness before answering, so not-ready answers as plain problem+json. */
  @GET
  @Blocking
  @Produces(MediaType.SERVER_SENT_EVENTS)
  @APIResponse(
      responseCode = "200",
      description = "OK",
      content =
          @Content(
              mediaType = MediaType.SERVER_SENT_EVENTS,
              schema = @Schema(implementation = JournalBatch.class)))
  public Multi<OutboundSseEvent> stream(@Context Sse sse) {
    wiremock.client();
    return stream(new JournalTail(wiremock::client), sse, KEEP_ALIVE);
  }

  /** Polls on its own virtual thread, only while the client asks for more. */
  Multi<OutboundSseEvent> stream(JournalTail tail, Sse sse, Duration keepAlive) {
    return Multi.createFrom()
        .emitter(
            emitter ->
                Thread.ofVirtual()
                    .name("wiremock-journal")
                    .start(() -> pump(tail, sse, emitter, keepAlive.toNanos())));
  }

  private void pump(
      JournalTail tail,
      Sse sse,
      MultiEmitter<? super OutboundSseEvent> emitter,
      long keepAliveNanos) {
    try {
      // a quiet stream sends its first comment at once, so the response opens without waiting
      var sent = System.nanoTime() - keepAliveNanos;
      while (!emitter.isCancelled()) {
        var tick = System.nanoTime();
        if (emitter.requested() > 0) {
          var batch = tail.poll();
          if (emitter.isCancelled()) return;
          if (!batch.isEmpty()) {
            emitter.emit(event(sse, "requests", new JournalBatch(batch)));
            sent = tick;
          } else if (tick - sent >= keepAliveNanos) {
            emitter.emit(sse.newEventBuilder().comment("keep-alive").build());
            sent = tick;
          }
        }
        var rest = POLL_NANOS - (System.nanoTime() - tick);
        if (rest > 0) TimeUnit.NANOSECONDS.sleep(rest);
      }
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    } catch (Throwable e) { // an Error too must end the stream, not leave it open and silent
      if (!emitter.isCancelled()) emitter.emit(event(sse, "failed", problem(e)));
    } finally {
      emitter.complete();
    }
  }

  private Map<String, Object> problem(Throwable e) {
    var problem =
        e instanceof StackEmuProblem known
            ? known
            : problems
                .translate(e)
                .orElseGet(
                    () -> {
                      LOG.error("request stream failed", e);
                      return new StackEmuProblem(
                          "failed", 500, "unexpected failure; see the StackEmu log");
                    });
    var reason = Response.Status.fromStatusCode(problem.status());
    var body = new LinkedHashMap<String, Object>();
    body.put("type", "urn:stackemu:problem:" + problem.kind());
    body.put("title", reason == null ? problem.kind() : reason.getReasonPhrase());
    body.put("status", problem.status());
    body.put("detail", problem.getMessage());
    return body;
  }

  private static OutboundSseEvent event(Sse sse, String name, Object data) {
    return sse.newEventBuilder()
        .name(name)
        .mediaType(MediaType.APPLICATION_JSON_TYPE)
        .data(data)
        .build();
  }
}
