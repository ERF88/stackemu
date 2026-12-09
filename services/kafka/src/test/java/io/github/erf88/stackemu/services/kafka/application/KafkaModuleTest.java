package io.github.erf88.stackemu.services.kafka.application;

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

class KafkaModuleTest {
  private static final YAMLMapper YAML = new YAMLMapper();
  private final KafkaModule module = new KafkaModule();

  @Test
  void descriptorMatchesTheSpec() {
    var descriptor = module.descriptor();

    assertThat(descriptor.id()).isEqualTo("kafka").isEqualTo(KafkaModule.ID);
    assertThat(descriptor.displayName()).isEqualTo("Kafka");
    assertThat(descriptor.color()).isEqualTo("#7c3aed");
    var container = descriptor.container();
    assertThat(container.image())
        .isEqualTo(
            "apache/kafka:4.2.1@sha256:9916d60eca5d599550e2c320230808fda342124ba550bb4ac4ea8591803262a0");
    assertThat(container.ports()).containsExactly(new PortSpec("kafka", 9092, 9092, 19092));
    assertThat(container.env())
        .isEqualTo(
            Map.ofEntries(
                Map.entry("CLUSTER_ID", "5L6g3nShT-eMCtK--X86sw"),
                Map.entry("KAFKA_NODE_ID", "1"),
                Map.entry("KAFKA_PROCESS_ROLES", "broker,controller"),
                Map.entry("KAFKA_CONTROLLER_QUORUM_VOTERS", "1@localhost:9093"),
                Map.entry(
                    "KAFKA_LISTENERS", "INTERNAL://:19092,EXTERNAL://:9092,CONTROLLER://:9093"),
                Map.entry(
                    "KAFKA_ADVERTISED_LISTENERS",
                    "INTERNAL://kafka:19092,EXTERNAL://localhost:{hostPort:kafka}"),
                Map.entry(
                    "KAFKA_LISTENER_SECURITY_PROTOCOL_MAP",
                    "INTERNAL:PLAINTEXT,EXTERNAL:PLAINTEXT,CONTROLLER:PLAINTEXT"),
                Map.entry("KAFKA_INTER_BROKER_LISTENER_NAME", "INTERNAL"),
                Map.entry("KAFKA_CONTROLLER_LISTENER_NAMES", "CONTROLLER"),
                Map.entry("KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR", "1"),
                Map.entry("KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR", "1"),
                Map.entry("KAFKA_TRANSACTION_STATE_LOG_MIN_ISR", "1"),
                Map.entry("KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS", "0"),
                Map.entry("KAFKA_LOG_DIRS", "/var/lib/kafka/data")));
    assertThat(container.dataPath()).isEqualTo(Optional.of("/var/lib/kafka/data"));
    assertThat(descriptor.health())
        .isEqualTo(new HealthCheck.TcpCheck("kafka", Duration.ofSeconds(60)));
  }

  @Test
  void connectionsGiveTheBootstrapServers() {
    var connection =
        new ServiceConnection(
            "kafka",
            Map.of("kafka", new Endpoint("stackemu-shop-kafka", 19092)),
            Map.of("kafka", new Endpoint("localhost", 29092)),
            Map.of());

    assertThat(module.connections(connection))
        .extracting(ConnectionInfo::key, ConnectionInfo::label, ConnectionInfo::value)
        .containsExactly(tuple("kafka.bootstrap-servers", "Bootstrap servers", "localhost:29092"));
  }

  @Test
  void schemaAcceptsTheExampleAndRefusesBadTopics() throws Exception {
    var example =
        YAML.readTree(Files.readString(repoRoot().resolve("examples/kafka/stackemu.yaml")));

    assertThat(errors(example.at("/services/kafka"))).isEmpty();
    assertThat(errors(yaml("topics: [{ name: 'a b' }]"))).isNotEmpty();
    assertThat(errors(yaml("topics: [{ name: '..' }]"))).isNotEmpty();
    assertThat(errors(yaml("topics: [{ name: t, partitions: 0 }]"))).isNotEmpty();
    assertThat(errors(yaml("topics: [{ name: t, replicas: 3 }]"))).isNotEmpty();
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
