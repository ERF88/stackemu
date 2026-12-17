package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.rabbitmq.TestRabbit;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.rabbitmq.RabbitMQContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class RabbitProvisionerIT {
  private static final ObjectMapper JSON = new ObjectMapper();

  private static RabbitMQContainer container;
  private static ManagementClient management;
  private static ServiceConnection connection;

  @BeforeAll
  static void start() {
    container = TestRabbit.start();
    var endpoint = TestRabbit.management(container);
    management = ManagementClient.connect(endpoint, RabbitModule.USER, RabbitModule.PASSWORD);
    connection =
        new ServiceConnection(
            "rabbitmq", Map.of(RabbitModule.MANAGEMENT, endpoint), Map.of(), Map.of());
  }

  @AfterAll
  static void stop() {
    management.close();
    container.stop();
  }

  @BeforeEach
  void clean() {
    // every test declares its own resources from scratch
    for (var queue : management.get("queues/%2F"))
      management.delete("queues/%2F/" + queue.path("name").asText());
    for (var exchange : management.get("exchanges/%2F")) {
      var name = exchange.path("name").asText();
      if (!name.isEmpty() && !name.startsWith("amq.")) management.delete("exchanges/%2F/" + name);
    }
  }

  @Test
  void createsExchangesQueuesAndBindings() throws Exception {
    var report =
        provision(
            """
            { "exchanges": [{ "name": "orders", "type": "topic" }],
              "queues": [{ "name": "orders.process",
                           "bindings": [{ "exchange": "orders", "routingKey": "order.*.created" }] }],
              "image": "ignored" }
            """);

    assertThat(report.failed()).isEmpty();
    assertThat(report.created()).containsExactly("exchange orders", "queue orders.process");
    var published =
        management.post(
            "exchanges/%2F/orders/publish",
            Map.of(
                "properties", Map.of(),
                "routing_key", "order.br.created",
                "payload", "x",
                "payload_encoding", "string"));
    assertThat(published.path("routed").asBoolean()).isTrue();
  }

  @Test
  void secondRunReportsExistingAndChangesNothing() throws Exception {
    var settings =
        """
        { "exchanges": [{ "name": "stable.x", "type": "fanout" }],
          "queues": [{ "name": "stable.q",
                       "bindings": [{ "exchange": "stable.x" }] }] }
        """;
    provision(settings);

    var report = provision(settings);

    assertThat(report.created()).isEmpty();
    assertThat(report.existing()).containsExactly("exchange stable.x", "queue stable.q");
    assertThat(report.failed()).isEmpty();
    assertThat(management.get("exchanges/%2F/stable.x/bindings/source")).hasSize(1);
  }

  @Test
  void aTypeMismatchIsReportedNotApplied() throws Exception {
    management.put("exchanges/%2F/payments", Map.of("type", "fanout", "durable", true));

    var report = provision("{ \"exchanges\": [{ \"name\": \"payments\", \"type\": \"topic\" }] }");

    assertThat(report.created()).isEmpty();
    assertThat(report.existing()).containsExactly("exchange payments");
    assertThat(report.failed())
        .containsExactly(
            "exchange payments: is fanout, stackemu.yaml declares topic; delete it to recreate it");
    var after = management.get("exchanges/%2F/payments");
    assertThat(after.path("type").asText()).isEqualTo("fanout");
  }

  @Test
  void aQueueTypeMismatchIsReportedNotApplied() throws Exception {
    management.put(
        "queues/%2F/ledger",
        Map.of("durable", true, "arguments", Map.of("x-queue-type", "classic")));

    var report = provision("{ \"queues\": [{ \"name\": \"ledger\", \"type\": \"quorum\" }] }");

    assertThat(report.existing()).containsExactly("queue ledger");
    assertThat(report.failed())
        .containsExactly(
            "queue ledger: is classic, stackemu.yaml declares quorum; delete it to recreate it");
  }

  @Test
  void oneBadBindingFailsAlone() throws Exception {
    var report =
        provision(
            """
            { "queues": [{ "name": "orders.process",
                           "bindings": [{ "exchange": "nope", "routingKey": "k" }] }] }
            """);

    assertThat(report.created()).containsExactly("queue orders.process");
    assertThat(report.failed()).hasSize(1).allMatch(f -> f.startsWith("binding orders.process"));
  }

  private static ProvisionReport provision(String json) throws Exception {
    JsonNode settings = JSON.readTree(json);
    return new RabbitProvisioner().provision(connection, settings, Path.of("."));
  }
}
