package io.github.erf88.stackemu.services.wiremock.application;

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
 * WireMock, driven through its admin API, which shares the HTTP port under {@code /__admin}. Mocks
 * persisted by StackEmu live under the data path.
 */
@ApplicationScoped
public class WireMockModule implements ServiceModule {
  public static final String ID = "wiremock";
  public static final String HTTP = "http";
  private static final String DATA_PATH = "/home/wiremock";

  private static final ServiceDescriptor DESCRIPTOR =
      new ServiceDescriptor(
          ID,
          "WireMock",
          "#059669",
          new ContainerSpec(
              "wiremock/wiremock:3.13.3-alpine@sha256:4bba8a13dcdbd2e822f204fc3920527655db766e43758f91e5a65a2dbe5fbea2",
              List.of(new PortSpec(HTTP, 8089, 8080)),
              Map.of(),
              List.of(
                  "--root-dir=" + DATA_PATH,
                  "--max-request-journal-entries=1000",
                  "--disable-banner"),
              Optional.of(DATA_PATH)),
          new HealthCheck.HttpCheck(HTTP, "/__admin/health", Duration.ofSeconds(60)));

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
    return (connection, settings, projectDir) ->
        new ProvisionReport(List.of(), List.of(), List.of());
  }

  @Override
  public List<ConnectionInfo> connections(ServiceConnection connection) {
    var http = connection.external().get(HTTP);
    return List.of(
        new ConnectionInfo(
            "wiremock.url", "Base URL", "http://" + http.host() + ":" + http.port()));
  }

  private static JsonNode schema() {
    try (var in = WireMockModule.class.getResourceAsStream("/wiremock.schema.json")) {
      return new ObjectMapper().readTree(in);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
