package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

@QuarkusTest
class RabbitApiTest {
  @Test
  void apiAnswersServiceNotReadyWhenRabbitMqIsNotRunning() {
    given()
        .get("/api/v1/services/rabbitmq/queues")
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"))
        .body("detail", equalTo("RabbitMQ is not declared in stackemu.yaml"));
  }

  // An encoded name must stay one path segment, so each of these reaches its own resource and
  // fails there, not with 404 or 405 from the router.
  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      textBlock =
          """
          GET    | /queues/orders%2Feu
          GET    | /queues/pedidos%20%C3%A7%C3%A3o%20%231
          DELETE | /queues/orders%2Feu
          DELETE | /queues/orders%2Feu/messages
          DELETE | /queues/pedidos%20%C3%A7%C3%A3o%20%231/messages
          GET    | /exchanges/orders%2Feu
          DELETE | /exchanges/pedidos%20%C3%A7%C3%A3o%20%231
          DELETE | /bindings?exchange=orders%2Feu&queue=pedidos%20%C3%A7%C3%A3o%20%231&propertiesKey=a%2Fb
          """)
  void oddNamesReachTheirRoutes(String method, String path) {
    given()
        .when()
        .request(method, "/api/v1/services/rabbitmq" + path)
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
  }

  @Test
  void creatingThroughTheApiAnswersServiceNotReady() {
    given()
        .contentType("application/json")
        .body("{\"name\":\"jobs\"}")
        .post("/api/v1/services/rabbitmq/queues")
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
    given()
        .contentType("application/json")
        .body("{\"exchange\":\"x\",\"queue\":\"q\"}")
        .post("/api/v1/services/rabbitmq/bindings")
        .then()
        .statusCode(409)
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
  }
}
