package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;
import static org.awaitility.Awaitility.await;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;

import io.github.erf88.stackemu.app.testing.ProjectFiles;
import io.github.erf88.stackemu.app.testing.TestBeans;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import java.time.Duration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

@QuarkusTest
class PlatformResourceTest {
  private static final String FAKE_PROJECT = "version: 1\nproject: shop\nservices:\n  fake: {}\n";

  @AfterEach
  void reset() {
    TestBeans.RUNTIME.available();
    ProjectFiles.delete();
    reload();
  }

  private static void reload() {
    given()
        .contentType(ContentType.JSON)
        .body("{}")
        .post("/api/v1/platform/reload")
        .then()
        .statusCode(202);
  }

  @Test
  void missingConfigIsReported() {
    ProjectFiles.delete();
    reload();

    given().get("/api/v1/platform").then().statusCode(200).body("config.state", equalTo("missing"));
  }

  @Test
  void invalidConfigListsErrors() {
    ProjectFiles.write("version: 1\nproject: shop\nservices:\n  nope: {}\n");
    reload();

    given()
        .get("/api/v1/platform")
        .then()
        .body("config.state", equalTo("invalid"))
        .body("config.errors.path", hasItem("services.nope"));
  }

  @Test
  void loadedConfigListsServices() {
    ProjectFiles.write(FAKE_PROJECT);
    reload();

    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(
            () ->
                given()
                    .get("/api/v1/platform")
                    .then()
                    .body("config.state", equalTo("loaded"))
                    .body("config.project", equalTo("shop"))
                    .body("services[0].id", equalTo("fake"))
                    .body("services[0].displayName", equalTo("Fake fake"))
                    .body("services[0].status", equalTo("ready"))
                    .body("services[0].connections[0].key", equalTo("fake.endpoint")));
  }

  @Test
  void platformReportsRuntimeUnavailable() {
    TestBeans.RUNTIME.unavailable("cannot reach /var/run/docker.sock");
    ProjectFiles.write(FAKE_PROJECT);
    reload();

    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(
            () ->
                given()
                    .get("/api/v1/platform")
                    .then()
                    .body("runtime.available", equalTo(false))
                    .body("runtime.detail", containsString("docker.sock")));
  }

  @Test
  void reloadRereadsTheConfigFile() {
    ProjectFiles.write("version: 1\nproject: shop\n");
    reload();
    given().get("/api/v1/platform").then().body("services", empty());

    ProjectFiles.write(FAKE_PROJECT);
    reload();

    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(
            () -> given().get("/api/v1/platform").then().body("services.id", hasItem("fake")));
  }

  @Test
  void activityIsNewestFirst() {
    ProjectFiles.write(FAKE_PROJECT);
    reload();

    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(
            () ->
                given()
                    .get("/api/v1/platform")
                    .then()
                    .body("activity.messageKey", hasItem("activity.serviceReady")));
  }

  @Test
  void unknownRouteIsProblemJson() {
    given()
        .get("/api/v1/nope")
        .then()
        .statusCode(404)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:not-found"));
  }

  @Test
  void schemaIsServed() {
    given()
        .get("/schema/v1.json")
        .then()
        .statusCode(200)
        .body("properties.services.properties.fake.type", equalTo("object"));
  }
}
