package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.github.erf88.stackemu.services.kafka.adapter.rest.CurrentKafka;
import io.github.erf88.stackemu.services.kafka.application.KafkaClients;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

@QuarkusTest
class KafkaApiTest {
  @Test
  void apiAnswersServiceNotReadyWhenKafkaIsNotRunning() {
    given()
        .get("/api/v1/services/kafka/topics")
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"))
        .body("detail", equalTo("Kafka is not declared in stackemu.yaml"));
  }

  @Test
  void streamAnswersServiceNotReadyBeforeOpening() {
    given()
        .get("/api/v1/services/kafka/topics/t/messages/stream")
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
  }

  @Test
  void streamRefusesAnOffsetStartWithoutAnOffset() {
    given()
        .queryParam("start", "offset")
        .get("/api/v1/services/kafka/topics/t/messages/stream")
        .then()
        .statusCode(400)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:invalid-request"));
  }

  @Test
  void createTopicValidatesBeforeKafka() {
    try (var clients = unreachableKafka()) {
      for (var body :
          new String[] {"{}", "{\"name\":\" \"}", "{\"name\":\"t\",\"partitions\":0}"}) {
        assertInvalid(body, "/api/v1/services/kafka/topics", "POST");
      }
    }
  }

  @Test
  void produceRefusesAHeaderWithoutAKeyBeforeKafka() {
    try (var clients = unreachableKafka()) {
      assertInvalid(
          "{\"headers\":[{\"key\":null,\"value\":\"v\"}]}",
          "/api/v1/services/kafka/topics/t/messages",
          "POST");
    }
  }

  @Test
  void configureRefusesAMissingValueBeforeKafka() {
    try (var clients = unreachableKafka()) {
      for (var body : new String[] {"{\"config\":{\"retention.ms\":null}}", "{\"config\":null}"}) {
        assertInvalid(body, "/api/v1/services/kafka/topics/t/config", "PATCH");
      }
    }
  }

  /** The clients connect lazily, so a closed port proves Kafka is never called. */
  private static KafkaClients unreachableKafka() {
    var clients = KafkaClients.connect("127.0.0.1:1");
    QuarkusMock.installMockForType(
        new CurrentKafka(null) {
          @Override
          public KafkaClients clients() {
            return clients;
          }
        },
        CurrentKafka.class);
    return clients;
  }

  private static void assertInvalid(String body, String path, String method) {
    given()
        .contentType("application/json")
        .body(body)
        .request(method, path)
        .then()
        .statusCode(400)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:invalid-request"));
  }
}
