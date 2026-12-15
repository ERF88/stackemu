package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.dataformat.yaml.YAMLMapper;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import io.github.erf88.stackemu.core.module.ConnectionInfo;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.module.PortSpec;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class RabbitModuleTest {
  private static final YAMLMapper YAML = new YAMLMapper();
  private final RabbitModule module = new RabbitModule();

  @Test
  void descriptorMatchesTheSpec() {
    var descriptor = module.descriptor();

    assertThat(descriptor.id()).isEqualTo("rabbitmq").isEqualTo(RabbitModule.ID);
    assertThat(descriptor.displayName()).isEqualTo("RabbitMQ");
    assertThat(descriptor.color()).isEqualTo("#d97706");
    var container = descriptor.container();
    assertThat(container.image())
        .isEqualTo(
            "rabbitmq:4.4.2-management-alpine@sha256:2e46d2e409a5583d74a53bb8907544279d1a1330edc6352461c15100b903d3e8");
    assertThat(container.ports())
        .containsExactly(
            new PortSpec("amqp", 5672, 5672), PortSpec.unpublished("management", 15672));
    assertThat(container.env()).isEqualTo(Map.of("RABBITMQ_NODENAME", "rabbit@localhost"));
    assertThat(container.dataPath()).isEqualTo(Optional.of("/var/lib/rabbitmq"));
    assertThat(descriptor.health())
        .isEqualTo(
            new HealthCheck.HttpCheck("management", "/api/overview", Duration.ofSeconds(90)));
  }

  @Test
  void connectionsGiveHostPortAndCredentials() {
    var connection =
        new ServiceConnection(
            "rabbitmq",
            Map.of("management", new Endpoint("stackemu-shop-rabbitmq", 15672)),
            Map.of("amqp", new Endpoint("localhost", 35672)),
            Map.of());

    assertThat(module.connections(connection))
        .extracting(ConnectionInfo::key, ConnectionInfo::label, ConnectionInfo::value)
        .containsExactly(
            tuple("rabbitmq.host", "Host", "localhost"),
            tuple("rabbitmq.port", "Port", "35672"),
            tuple("rabbitmq.username", "Username", "guest"),
            tuple("rabbitmq.password", "Password", "guest"));
  }

  @Test
  void schemaAcceptsTheExampleAndRefusesBadDeclarations() throws Exception {
    var example =
        YAML.readTree(Files.readString(repoRoot().resolve("examples/rabbitmq/stackemu.yaml")));

    assertThat(errors(example.at("/services/rabbitmq"))).isEmpty();
    assertThat(errors(yaml("{exchanges: [{name: x, type: lol}]}"))).isNotEmpty();
    assertThat(errors(yaml("{queues: [{name: \"\"}]}"))).isNotEmpty();
    assertThat(errors(yaml("{queues: [{name: amq.q}]}"))).isNotEmpty();
    assertThat(errors(yaml("{queues: [{name: q, bindings: [{routingKey: k}]}]}"))).isNotEmpty();
    assertThat(errors(yaml("{queues: [{name: q, durable: false}]}"))).isNotEmpty();
  }

  /** Maven runs tests from the module, an IDE often from the repository root. */
  private static Path repoRoot() {
    var dir = Path.of("").toAbsolutePath();
    while (!Files.isDirectory(dir.resolve("examples"))) dir = dir.getParent();
    return dir;
  }

  private List<String> errors(JsonNode settings) {
    var schema =
        JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012)
            .getSchema(module.configSchema());
    return schema.validate(settings).stream().map(Object::toString).toList();
  }

  private static JsonNode yaml(String text) throws Exception {
    return YAML.readTree(text);
  }
}
