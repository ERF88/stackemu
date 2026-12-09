package io.github.erf88.stackemu.services.kafka.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ConnectionInfo;
import io.github.erf88.stackemu.core.module.ContainerSpec;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.module.PortSpec;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.Provisioner;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.core.module.ServiceDescriptor;
import io.github.erf88.stackemu.core.module.ServiceModule;
import jakarta.enterprise.context.ApplicationScoped;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Apache Kafka in KRaft mode: one node that is both broker and controller. */
@ApplicationScoped
public class KafkaModule implements ServiceModule {
  public static final String ID = "kafka";
  public static final String PORT = "kafka";
  private static final String DATA_PATH = "/var/lib/kafka/data";

  private static final ServiceDescriptor DESCRIPTOR =
      new ServiceDescriptor(
          ID,
          "Kafka",
          "#7c3aed",
          new ContainerSpec(
              "apache/kafka:4.2.1@sha256:9916d60eca5d599550e2c320230808fda342124ba550bb4ac4ea8591803262a0",
              List.of(new PortSpec(PORT, 9092, 9092, 19092)),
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
                  Map.entry("KAFKA_LOG_DIRS", DATA_PATH)),
              List.of(),
              Optional.of(DATA_PATH)),
          new HealthCheck.TcpCheck(PORT, Duration.ofSeconds(60)));

  private static final JsonNode SCHEMA = schema();

  @Override
  public ServiceDescriptor descriptor() {
    return DESCRIPTOR;
  }

  @Override
  public JsonNode configSchema() {
    return SCHEMA.deepCopy();
  }

  @Override
  public Provisioner provisioner() {
    return (connection, settings) -> new ProvisionReport(List.of(), List.of(), List.of());
  }

  @Override
  public List<ConnectionInfo> connections(ServiceConnection connection) {
    var endpoint = connection.external().get(PORT);
    return List.of(
        new ConnectionInfo(
            "kafka.bootstrap-servers",
            "Bootstrap servers",
            endpoint.host() + ":" + endpoint.port()));
  }

  private static JsonNode schema() {
    try (var in = KafkaModule.class.getResourceAsStream("/kafka.schema.json")) {
      return new ObjectMapper().readTree(in);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
