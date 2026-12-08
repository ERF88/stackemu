package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

@QuarkusTest
class AwsApiTest {
  @Test
  void apiAnswersServiceNotReadyWhenAwsIsNotRunning() {
    given()
        .get("/api/v1/services/aws/s3/buckets")
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"));
  }
}
