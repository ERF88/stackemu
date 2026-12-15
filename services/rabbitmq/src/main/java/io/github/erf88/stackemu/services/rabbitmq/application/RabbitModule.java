package io.github.erf88.stackemu.services.rabbitmq.application;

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

/**
 * RabbitMQ with the management plugin. The management port stays on the project network: StackEmu
 * calls its API, and the plugin's own UI is never published.
 */
@ApplicationScoped
public class RabbitModule implements ServiceModule {
  public static final String ID = "rabbitmq";
  public static final String AMQP = "amqp";
  public static final String MANAGEMENT = "management";
  public static final String USER = "guest";
  public static final String PASSWORD = "guest";
  private static final String DATA_PATH = "/var/lib/rabbitmq";

  private static final ServiceDescriptor DESCRIPTOR =
      new ServiceDescriptor(
          ID,
          "RabbitMQ",
          "#d97706",
          new ContainerSpec(
              "rabbitmq:4.4.2-management-alpine@sha256:2e46d2e409a5583d74a53bb8907544279d1a1330edc6352461c15100b903d3e8",
              List.of(new PortSpec(AMQP, 5672, 5672), PortSpec.unpublished(MANAGEMENT, 15672)),
              // the data directory is keyed by node name, which defaults to the container's
              // hostname
              Map.of("RABBITMQ_NODENAME", "rabbit@localhost"),
              List.of(),
              Optional.of(DATA_PATH)),
          new HealthCheck.HttpCheck(MANAGEMENT, "/api/overview", Duration.ofSeconds(90)));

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
    // declared exchanges and queues arrive with the provisioner
    return (connection, settings) -> new ProvisionReport(List.of(), List.of(), List.of());
  }

  @Override
  public List<ConnectionInfo> connections(ServiceConnection connection) {
    var amqp = connection.external().get(AMQP);
    return List.of(
        new ConnectionInfo("rabbitmq.host", "Host", amqp.host()),
        new ConnectionInfo("rabbitmq.port", "Port", String.valueOf(amqp.port())),
        new ConnectionInfo("rabbitmq.username", "Username", USER),
        new ConnectionInfo("rabbitmq.password", "Password", PASSWORD));
  }

  private static JsonNode schema() {
    try (var in = RabbitModule.class.getResourceAsStream("/rabbitmq.schema.json")) {
      return new ObjectMapper().readTree(in);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
