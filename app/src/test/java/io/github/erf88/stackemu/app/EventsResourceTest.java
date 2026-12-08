package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.app.testing.ProjectFiles;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

@QuarkusTest
class EventsResourceTest {
  @TestHTTPResource("/api/v1/events")
  URI events;

  @AfterEach
  void reset() {
    ProjectFiles.delete();
  }

  @Test
  void streamsServiceStateChanges() throws Exception {
    var client = HttpClient.newHttpClient();
    var found = new CompletableFuture<String>();
    client
        .sendAsync(
            HttpRequest.newBuilder(events).header("Accept", "text/event-stream").build(),
            HttpResponse.BodyHandlers.ofLines())
        .thenAccept(
            response ->
                response
                    .body()
                    .filter(line -> line.startsWith("event:") && line.contains("service-state"))
                    .findFirst()
                    .ifPresent(found::complete));
    Thread.sleep(300);

    ProjectFiles.write("version: 1\nproject: events\nservices:\n  fake: {}\n");
    given().contentType(ContentType.JSON).body("{}").post("/api/v1/platform/reload");

    assertThat(found.get(10, TimeUnit.SECONDS)).contains("service-state");
  }
}
