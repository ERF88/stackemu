package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

@QuarkusTest
class WireMockApiTest {
  @Test
  void apiAnswersServiceNotReadyWhenWireMockIsNotRunning() {
    given()
        .get("/api/v1/services/wiremock/mocks")
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"))
        .body("detail", equalTo("WireMock is not declared in stackemu.yaml"));
  }

  @Test
  void mockRoutesExist() {
    given()
        .get("/api/v1/services/wiremock/mocks/export")
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
    var id = "00000000-0000-0000-0000-000000000001";
    given()
        .get("/api/v1/services/wiremock/mocks/" + id)
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
    given()
        .contentType("application/json")
        .body("{}")
        .put("/api/v1/services/wiremock/mocks/" + id)
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
    given()
        .delete("/api/v1/services/wiremock/mocks/" + id)
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
  }

  @Test
  void aMockThatIsNotAnObjectIsAnInvalidRequest() {
    given()
        .contentType("application/json")
        .body("[]")
        .post("/api/v1/services/wiremock/mocks")
        .then()
        .statusCode(400)
        .body("type", equalTo("urn:stackemu:problem:invalid-request"))
        .body("detail", equalTo("A mock must be a JSON object"));
  }

  @Test
  void journalRoutesExist() {
    var id = "00000000-0000-0000-0000-000000000001";
    given()
        .get("/api/v1/services/wiremock/requests/stream")
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
    given()
        .get("/api/v1/services/wiremock/requests/" + id)
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
    given()
        .delete("/api/v1/services/wiremock/requests")
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
  }
}
