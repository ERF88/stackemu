package io.github.erf88.stackemu.services.kafka.adapter.rest;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.kafka.application.MessageTail;
import io.github.erf88.stackemu.services.kafka.application.TailStart;
import io.github.erf88.stackemu.services.kafka.domain.MessageBatch;
import io.smallrye.common.annotation.Blocking;
import io.smallrye.mutiny.Multi;
import io.smallrye.mutiny.subscription.MultiEmitter;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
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
 * A topic's messages, live, as Server-Sent Events: {@code messages} batches, then maybe one {@code
 * failed}. A quiet stream sends a {@code keep-alive} comment every 15 s, so a connection that is
 * gone fails a write and ends the stream.
 */
@Path("/v1/services/kafka/topics/{name}/messages/stream")
@Tag(name = "Kafka topics")
public class MessageStreamResource {
  private static final Logger LOG = Logger.getLogger(MessageStreamResource.class);
  private static final long TICK_NANOS = TimeUnit.MILLISECONDS.toNanos(250);
  private static final Duration KEEP_ALIVE = Duration.ofSeconds(15);
  private static final int READY_CHECK_TICKS = 4;

  private final CurrentKafka kafka;
  private final KafkaProblems problems;

  public MessageStreamResource(CurrentKafka kafka, KafkaProblems problems) {
    this.kafka = kafka;
    this.problems = problems;
  }

  /** Opens the tail before answering, so not-ready and not-found answer as plain problem+json. */
  @GET
  @Blocking
  @Produces(MediaType.SERVER_SENT_EVENTS)
  @APIResponse(
      responseCode = "200",
      description = "OK",
      content =
          @Content(
              mediaType = MediaType.SERVER_SENT_EVENTS,
              schema = @Schema(implementation = MessageBatch.class)))
  public Multi<OutboundSseEvent> stream(
      @PathParam("name") String name,
      @QueryParam("start") String start,
      @QueryParam("offset") Long offset,
      @QueryParam("timestamp") Long timestamp,
      @QueryParam("key") String key,
      @QueryParam("contains") String contains,
      @Context Sse sse) {
    var from = TailStart.parse(start, offset, timestamp);
    var reader = kafka.clients().newReader();
    return stream(new MessageTail(reader, name, from, key, contains), sse);
  }

  Multi<OutboundSseEvent> stream(MessageTail tail, Sse sse) {
    return stream(tail, sse, KEEP_ALIVE);
  }

  /**
   * Pumps an open tail on its own virtual thread, which alone uses and closes the tail's consumer:
   * the end of the stream only stops the tail, waking a poll up, since it may run on an event loop.
   * The pump reads only while the client asks for more, so a slow client leaves the records in
   * Kafka instead of in memory; it checks every second that Kafka is still ready.
   */
  Multi<OutboundSseEvent> stream(MessageTail tail, Sse sse, Duration keepAlive) {
    return Multi.createFrom()
        .emitter(
            emitter -> {
              emitter.onTermination(tail::stop);
              Thread.ofVirtual()
                  .name("kafka-tail")
                  .start(() -> pump(tail, sse, emitter, keepAlive.toNanos()));
            });
  }

  private void pump(
      MessageTail tail,
      Sse sse,
      MultiEmitter<? super OutboundSseEvent> emitter,
      long keepAliveNanos) {
    try {
      // a quiet stream sends its first comment at once, so the response opens without waiting
      var sent = System.nanoTime() - keepAliveNanos;
      for (long ticks = 1; !emitter.isCancelled(); ticks++) {
        var tick = System.nanoTime();
        if (ticks % READY_CHECK_TICKS == 0) kafka.clients(); // service-not-ready once Kafka is gone
        if (emitter.requested() > 0) {
          var batch = tail.next();
          if (emitter.isCancelled()) return;
          if (!batch.messages().isEmpty() || batch.omitted() > 0) {
            emitter.emit(event(sse, "messages", batch));
            sent = tick;
          } else if (tick - sent >= keepAliveNanos) {
            emitter.emit(sse.newEventBuilder().comment("keep-alive").build());
            sent = tick;
          }
        }
        var rest = TICK_NANOS - (System.nanoTime() - tick);
        if (rest > 0) TimeUnit.NANOSECONDS.sleep(rest);
      }
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    } catch (Throwable e) { // an Error too must end the stream, not leave it open and silent
      if (!emitter.isCancelled()) emitter.emit(event(sse, "failed", problem(e)));
    } finally {
      try {
        tail.close(); // the only close: this thread is the consumer's only user
      } finally {
        emitter.complete(); // even if close throws, the stream must end
      }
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
                      LOG.error("message stream failed", e);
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
