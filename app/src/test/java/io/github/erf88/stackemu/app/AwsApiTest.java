package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.equalTo;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import io.github.erf88.stackemu.services.aws.adapter.rest.CurrentAws;
import io.github.erf88.stackemu.services.aws.application.AwsClients;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;

@QuarkusTest
class AwsApiTest {
  private static final String NO_SUCH_KEY =
      "<?xml version=\"1.0\"?><Error><Code>NoSuchKey</Code>"
          + "<Message>The specified key does not exist.</Message></Error>";

  @Test
  void apiAnswersServiceNotReadyWhenAwsIsNotRunning() {
    given()
        .get("/api/v1/services/aws/s3/buckets")
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:service-not-ready"))
        .body("detail", equalTo("AWS is not declared in stackemu.yaml"));
  }

  /** An SDK error crosses the REST layer and the module's translator, found through its index. */
  @Test
  void sdkNotFoundComesBackAsNotFoundProblem() throws Exception {
    withAws(
        exchange -> reply(exchange, 404, NO_SUCH_KEY),
        () ->
            given()
                .queryParam("key", "missing.txt")
                .get("/api/v1/services/aws/s3/buckets/uploads/objects/content")
                .then()
                .statusCode(404)
                .contentType("application/problem+json")
                .body("type", equalTo("urn:stackemu:problem:not-found")));
  }

  @Test
  void uploadStreamsTheBodyToTheObjectKey() throws Exception {
    var received = new ArrayList<String>();
    withAws(
        exchange -> {
          received.add(
              exchange.getRequestMethod()
                  + " "
                  + exchange.getRequestURI().getRawPath()
                  + " "
                  + new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
          reply(exchange, 200, "");
        },
        () ->
            given()
                .queryParam("key", "a b/ü+.txt")
                .contentType("text/plain")
                .body("hello")
                .put("/api/v1/services/aws/s3/buckets/uploads/objects")
                .then()
                .statusCode(204));
    assertThat(received).hasSize(1);
    assertThat(received.get(0)).startsWith("PUT /uploads/a%20b/%C3%BC%2B.txt ").contains("hello");
  }

  @Test
  void uploadWithoutKeyIsInvalidRequest() throws Exception {
    withAws(
        exchange -> reply(exchange, 200, ""),
        () ->
            given()
                .body("hello")
                .put("/api/v1/services/aws/s3/buckets/uploads/objects")
                .then()
                .statusCode(400)
                .body("type", equalTo("urn:stackemu:problem:invalid-request")));
  }

  @Test
  void bucketWithoutNameIsInvalidRequest() throws Exception {
    withAws(
        exchange -> reply(exchange, 200, ""),
        () -> {
          for (var body : new String[] {"", "{}", "{\"name\":\" \"}"}) {
            given()
                .contentType("application/json")
                .body(body)
                .post("/api/v1/services/aws/s3/buckets")
                .then()
                .statusCode(400)
                .body("type", equalTo("urn:stackemu:problem:invalid-request"));
          }
        });
  }

  @Test
  void purgeAnswersNoContent() throws Exception {
    withAws(
        AwsApiTest::sqsReply,
        () ->
            given()
                .contentType("application/json")
                .post("/api/v1/services/aws/sqs/queues/jobs/purge")
                .then()
                .statusCode(204));
  }

  private static final String BIG = "12345678901234567890.123";

  /**
   * Scan, describe and write against a DynamoDB stub whose tables are keyed by {@code id}, a number
   * in table {@code numbers} and a string elsewhere; writes are recorded in {@code puts}.
   */
  private static void dynamoReply(HttpExchange exchange, List<String> puts) throws IOException {
    var request = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
    var target = exchange.getRequestHeaders().getFirst("X-Amz-Target");
    var body =
        switch (target.substring(target.indexOf('.') + 1)) {
          case "Scan" ->
              "{\"Items\":[{\"id\":{\"S\":\"a\"},\"big\":{\"N\":\""
                  + BIG
                  + "\"},\"small\":{\"N\":\"0.0000001\"},\"set\":{\"NS\":[\"1\",\"2.50\"]}}],"
                  + "\"Count\":1}";
          case "DescribeTable" ->
              "{\"Table\":{\"TableName\":\"t\",\"KeySchema\":[{\"AttributeName\":\"id\","
                  + "\"KeyType\":\"HASH\"}],\"AttributeDefinitions\":[{\"AttributeName\":\"id\","
                  + "\"AttributeType\":\""
                  + (request.contains("\"numbers\"") ? "N" : "S")
                  + "\"}]}}";
          default -> {
            puts.add(request);
            yield "{}";
          }
        };
    exchange.getResponseHeaders().add("Content-Type", "application/x-amz-json-1.0");
    var bytes = body.getBytes(StandardCharsets.UTF_8);
    exchange.sendResponseHeaders(200, bytes.length);
    exchange.getResponseBody().write(bytes);
    exchange.close();
  }

  /** Numbers beyond double precision survive the REST layer in both directions. */
  @Test
  void itemNumbersKeepTheirExactDigitsThroughRest() throws Exception {
    var puts = new ArrayList<String>();
    withAws(
        exchange -> dynamoReply(exchange, puts),
        () -> {
          var page =
              given()
                  .get("/api/v1/services/aws/dynamodb/tables/t/items")
                  .then()
                  .statusCode(200)
                  .extract()
                  .asString();
          assertThat(page)
              .contains("\"big\":" + BIG)
              .contains("\"small\":0.0000001")
              .contains("\"$numberSet\":[1,2.50]");

          given()
              .contentType("application/json")
              .body("{\"id\":\"a\",\"big\":" + BIG + ",\"e\":1e3}")
              .put("/api/v1/services/aws/dynamodb/tables/t/items")
              .then()
              .statusCode(204);
        });
    assertThat(puts).hasSize(1);
    assertThat(puts.get(0)).contains("\"N\":\"" + BIG + "\"", "\"N\":\"1000\"");
  }

  @Test
  void invalidItemJsonIsInvalidRequest() throws Exception {
    withAws(
        exchange -> dynamoReply(exchange, new ArrayList<>()),
        () -> {
          given()
              .contentType("application/json")
              .body("{not json")
              .put("/api/v1/services/aws/dynamodb/tables/t/items")
              .then()
              .statusCode(400)
              .body("type", equalTo("urn:stackemu:problem:invalid-request"));
          given()
              .queryParam("key", "{not json")
              .delete("/api/v1/services/aws/dynamodb/tables/t/items")
              .then()
              .statusCode(400)
              .body("type", equalTo("urn:stackemu:problem:invalid-request"));
        });
  }

  @Test
  void scanLimitOutsideOneToHundredIsInvalidRequest() throws Exception {
    withAws(
        exchange -> dynamoReply(exchange, new ArrayList<>()),
        () -> {
          for (var limit : new String[] {"abc", "0", "101"}) {
            given()
                .queryParam("limit", limit)
                .get("/api/v1/services/aws/dynamodb/tables/t/items")
                .then()
                .statusCode(400)
                .contentType("application/problem+json")
                .body("type", equalTo("urn:stackemu:problem:invalid-request"));
          }
        });
  }

  @Test
  void tableKeysAndCursorsAreChecked() throws Exception {
    var writes = new ArrayList<String>();
    withAws(
        exchange -> dynamoReply(exchange, writes),
        () -> {
          invalid(
              "/api/v1/services/aws/dynamodb/tables",
              "{\"name\":\"t\",\"partitionKey\":{\"name\":\"id\",\"type\":\"X\"}}");
          var wrongKey =
              Base64.getUrlEncoder()
                  .encodeToString("{\"other\":\"a\"}".getBytes(StandardCharsets.UTF_8));
          given()
              .queryParam("cursor", wrongKey)
              .get("/api/v1/services/aws/dynamodb/tables/t/items")
              .then()
              .statusCode(400)
              .body("detail", equalTo("invalid cursor"));
          given()
              .queryParam("key", "{\"id\":" + BIG + "}")
              .delete("/api/v1/services/aws/dynamodb/tables/numbers/items")
              .then()
              .statusCode(204);
        });
    assertThat(writes).hasSize(1);
    assertThat(writes.get(0)).contains("\"N\":\"" + BIG + "\"");
  }

  /** Each request is refused before any call reaches AWS. */
  @Test
  void badMessagesAreInvalidRequests() throws Exception {
    var calls = new ArrayList<String>();
    withAws(
        exchange -> {
          calls.add(exchange.getRequestURI().toString());
          reply(exchange, 500, "");
        },
        () -> {
          var badAttribute = "\"attributes\":{\"n\":{\"type\":\"Number\",\"value\":\"x\"}}";
          invalid("/api/v1/services/aws/sqs/queues/jobs/messages", "{}");
          invalid(
              "/api/v1/services/aws/sqs/queues/jobs/messages",
              "{\"body\":\"hi\"," + badAttribute + "}");
          invalid(
              "/api/v1/services/aws/sqs/queues/jobs/messages/receive",
              "{\"max\":0,\"visibilityTimeout\":0}");
          invalid(
              "/api/v1/services/aws/sns/topics/news/messages",
              "{\"message\":\"hi\",\"structured\":false," + badAttribute + "}");
        });
    assertThat(calls).isEmpty();
  }

  private static void invalid(String path, String body) {
    given()
        .contentType("application/json")
        .body(body)
        .post(path)
        .then()
        .statusCode(400)
        .contentType("application/problem+json")
        .body("type", equalTo("urn:stackemu:problem:invalid-request"));
  }

  /** The queue url lookup and the purge both succeed; the SDK speaks JSON or query XML. */
  private static void sqsReply(HttpExchange exchange) throws IOException {
    var json =
        String.valueOf(exchange.getRequestHeaders().getFirst("Content-Type"))
            .startsWith("application/x-amz-json");
    var url = "http://localhost/000000000000/jobs";
    var body =
        json
            ? "{\"QueueUrl\":\"" + url + "\"}"
            : "<GetQueueUrlResponse><GetQueueUrlResult><QueueUrl>"
                + url
                + "</QueueUrl></GetQueueUrlResult></GetQueueUrlResponse>";
    exchange.getRequestBody().readAllBytes();
    exchange
        .getResponseHeaders()
        .add("Content-Type", json ? "application/x-amz-json-1.0" : "application/xml");
    var bytes = body.getBytes(StandardCharsets.UTF_8);
    exchange.sendResponseHeaders(200, bytes.length);
    exchange.getResponseBody().write(bytes);
    exchange.close();
  }

  private static void reply(HttpExchange exchange, int status, String body) throws IOException {
    var bytes = body.getBytes(StandardCharsets.UTF_8);
    exchange.getResponseHeaders().add("Content-Type", "application/xml");
    exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
    if (bytes.length > 0) exchange.getResponseBody().write(bytes);
    exchange.close();
  }

  /** Runs the check against REST with AWS replaced by an in-process AWS stub. */
  private static void withAws(ThrowingHandler handler, Runnable check) throws Exception {
    var s3 = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    s3.createContext("/", handler::handle);
    s3.start();
    try (var clients =
        AwsClients.connect(URI.create("http://127.0.0.1:" + s3.getAddress().getPort()))) {
      QuarkusMock.installMockForType(
          new CurrentAws(null) {
            @Override
            public AwsClients clients() {
              return clients;
            }
          },
          CurrentAws.class);
      check.run();
    } finally {
      s3.stop(0);
    }
  }

  private interface ThrowingHandler {
    void handle(HttpExchange exchange) throws IOException;
  }
}
