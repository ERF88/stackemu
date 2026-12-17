package io.github.erf88.stackemu.core.testing;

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
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CopyOnWriteArrayList;

/** A service module for tests: a tiny HTTP container with one port named {@code http}. */
public final class FakeModule implements ServiceModule {
  public static final String IMAGE = "traefik/whoami:v1.10";
  private static final ObjectMapper JSON = new ObjectMapper();

  private final String primaryPort;
  private final ServiceDescriptor descriptor;
  private final List<ServiceConnection> provisioned = new CopyOnWriteArrayList<>();
  private final List<Path> provisionedIn = new CopyOnWriteArrayList<>();
  private volatile ProvisionReport report = new ProvisionReport(List.of(), List.of(), List.of());

  public FakeModule(String id, int containerPort, int hostPort) {
    this(
        id,
        List.of(new PortSpec("http", containerPort, hostPort)),
        Optional.empty(),
        Duration.ofSeconds(30));
  }

  private FakeModule(String id, List<PortSpec> ports, Optional<String> dataPath) {
    this(id, ports, dataPath, Duration.ofSeconds(30));
  }

  private FakeModule(
      String id, List<PortSpec> ports, Optional<String> dataPath, Duration startTimeout) {
    this(id, ports, Map.of(), dataPath, startTimeout);
  }

  private FakeModule(
      String id,
      List<PortSpec> ports,
      Map<String, String> env,
      Optional<String> dataPath,
      Duration startTimeout) {
    this(
        id, ports, env, dataPath, startTimeout, ports.isEmpty() ? "http" : ports.getFirst().name());
  }

  private FakeModule(
      String id,
      List<PortSpec> ports,
      Map<String, String> env,
      Optional<String> dataPath,
      Duration startTimeout,
      String healthPort) {
    primaryPort = ports.isEmpty() ? "http" : ports.getFirst().name();
    descriptor =
        new ServiceDescriptor(
            id,
            "Fake " + id,
            "#4f46e5",
            new ContainerSpec(IMAGE, ports, env, List.of(), dataPath),
            new HealthCheck.HttpCheck(healthPort, "/", startTimeout));
  }

  /** A module with the given ports and env; the first port is the one probed and advertised. */
  public static FakeModule withPorts(String id, Map<String, String> env, PortSpec... ports) {
    return new FakeModule(id, List.of(ports), env, Optional.empty(), Duration.ofSeconds(30));
  }

  /** A module whose health check probes {@code healthPort} instead of the first port. */
  public static FakeModule withHealthOn(String id, String healthPort, PortSpec... ports) {
    return new FakeModule(
        id, List.of(ports), Map.of(), Optional.empty(), Duration.ofSeconds(30), healthPort);
  }

  public static FakeModule withStartTimeout(String id, int hostPort, Duration startTimeout) {
    return new FakeModule(
        id, List.of(new PortSpec("http", 80, hostPort)), Optional.empty(), startTimeout);
  }

  public static FakeModule withoutPorts(String id) {
    return new FakeModule(id, List.of(), Optional.empty());
  }

  public static FakeModule withData(String id, int containerPort, int hostPort) {
    return new FakeModule(
        id, List.of(new PortSpec("http", containerPort, hostPort)), Optional.of("/data"));
  }

  public FakeModule failProvisioning(String resource) {
    report = new ProvisionReport(List.of(), List.of(), List.of(resource));
    return this;
  }

  public List<ServiceConnection> provisioned() {
    return provisioned;
  }

  /** The project directory each provisioning received. */
  public List<Path> provisionedIn() {
    return provisionedIn;
  }

  @Override
  public ServiceDescriptor descriptor() {
    return descriptor;
  }

  @Override
  public JsonNode configSchema() {
    var schema = JSON.createObjectNode();
    schema.put("type", "object");
    schema.put("description", "Fake service used in tests.");
    schema.put("x-description-pt-BR", "Serviço falso usado nos testes.");
    schema.putObject("properties");
    schema.put("additionalProperties", false);
    return schema;
  }

  @Override
  public Provisioner provisioner() {
    return (connection, settings, projectDir) -> {
      provisioned.add(connection);
      provisionedIn.add(projectDir);
      return report;
    };
  }

  @Override
  public List<ConnectionInfo> connections(ServiceConnection connection) {
    var http = connection.external().get(primaryPort);
    return List.of(
        new ConnectionInfo(
            descriptor.id() + ".endpoint",
            descriptor.displayName() + " endpoint",
            "http://" + http.host() + ":" + http.port()));
  }
}
