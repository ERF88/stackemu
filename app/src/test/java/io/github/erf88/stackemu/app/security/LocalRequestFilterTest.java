package io.github.erf88.stackemu.app.security;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

@QuarkusTest
class LocalRequestFilterTest {
  private static final String PLATFORM = "/api/v1/platform";
  private static final String RELOAD = "/api/v1/platform/reload";

  @Test
  void foreignHostIsForbidden() {
    given()
        .header("Host", "evil.example")
        .get(PLATFORM)
        .then()
        .statusCode(403)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:forbidden"));
  }

  @Test
  void foreignHostIsForbiddenOutsideTheApiToo() {
    given().header("Host", "evil.example").get("/q/health").then().statusCode(403);
    given().header("Host", "evil.example").get("/schema/v1.json").then().statusCode(403);
  }

  @Test
  void localhostWithPortIsAllowed() {
    given().header("Host", "localhost:7070").get(PLATFORM).then().statusCode(200);
  }

  @Test
  void ipv6LoopbackIsAllowed() {
    given().header("Host", "[::1]:7070").get(PLATFORM).then().statusCode(200);
  }

  @Test
  void mutationWithFormBodyIsRejected() {
    given()
        .header("Host", "localhost:7070")
        .contentType("application/x-www-form-urlencoded")
        .body("a=b")
        .post(RELOAD)
        .then()
        .statusCode(415)
        .body("type", equalTo("urn:stackemu:problem:unsupported"));
  }

  @Test
  void putMayCarryRawBytesButStillNeedsTheOwnOrigin() {
    given()
        .header("Host", "localhost:7070")
        .header("Origin", "http://evil.example")
        .contentType("text/plain")
        .body("x")
        .put("/api/v1/services/aws/s3/buckets/b/objects")
        .then()
        .statusCode(403);
  }

  @Test
  void sameOriginPutWithoutJsonPassesTheFilter() {
    given()
        .header("Host", "localhost:7070")
        .header("Origin", "http://localhost:7070")
        .contentType("text/plain")
        .body("x")
        .queryParam("key", "a.txt")
        .put("/api/v1/services/aws/s3/buckets/b/objects")
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
  }

  @Test
  void crossOriginDeleteIsForbidden() {
    given()
        .header("Host", "localhost:7070")
        .header("Origin", "http://evil.example")
        .delete("/api/v1/services/aws/s3/buckets/b")
        .then()
        .statusCode(403)
        .body("type", equalTo("urn:stackemu:problem:forbidden"));
  }

  @Test
  void mutationFromForeignOriginIsForbidden() {
    given()
        .header("Host", "localhost:7070")
        .header("Origin", "http://evil.example")
        .contentType("application/json")
        .body("{}")
        .post(RELOAD)
        .then()
        .statusCode(403)
        .body("type", equalTo("urn:stackemu:problem:forbidden"));
  }

  @Test
  void mutationWithMatchingOriginIsAccepted() {
    given()
        .header("Host", "localhost:7070")
        .header("Origin", "http://localhost:7070")
        .contentType("application/json")
        .body("{}")
        .post(RELOAD)
        .then()
        .statusCode(202);
  }
}
