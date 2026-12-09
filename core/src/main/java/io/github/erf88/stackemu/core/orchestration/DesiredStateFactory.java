package io.github.erf88.stackemu.core.orchestration;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.MapperFeature;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jdk8.Jdk8Module;
import io.github.erf88.stackemu.core.config.ProjectConfig;
import io.github.erf88.stackemu.core.config.ServiceSettings;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.module.ServiceModule;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/** Turns a project configuration into the containers it needs. */
public final class DesiredStateFactory {
  private static final Pattern HOST_PORT = Pattern.compile("\\{hostPort:([a-z0-9-]+)}");
  private static final JsonMapper CANONICAL =
      JsonMapper.builder()
          .addModule(new Jdk8Module())
          .enable(MapperFeature.SORT_PROPERTIES_ALPHABETICALLY)
          .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS)
          .build();

  private final ModuleRegistry modules;
  private final String bindAddress;
  private final String stackemuVersion;

  public DesiredStateFactory(ModuleRegistry modules, String bindAddress, String stackemuVersion) {
    this.modules = modules;
    this.bindAddress = bindAddress;
    this.stackemuVersion = stackemuVersion;
  }

  public DesiredState from(ProjectConfig config) {
    var network = "stackemu-" + config.project();
    var services = new ArrayList<DesiredService>();
    var owners = new HashMap<Integer, String>();
    for (var settings : config.services().values()) {
      var module =
          modules
              .find(settings.serviceId())
              .orElseThrow(
                  () -> new IllegalStateException("unknown service " + settings.serviceId()));
      var request = request(config, network, module, settings);
      for (var port : request.ports()) {
        var previous = owners.putIfAbsent(port.hostPort(), settings.serviceId());
        if (previous != null) {
          var ids = new HashSet<String>();
          ids.add(previous);
          ids.add(settings.serviceId());
          throw new PortConflictException(port.hostPort(), ids);
        }
      }
      var hash = hash(request);
      var labels = new HashMap<>(request.labels());
      labels.put(Labels.SPEC_HASH, hash);
      services.add(
          new DesiredService(
              module,
              settings,
              new ContainerRequest(
                  request.name(),
                  request.image(),
                  request.network(),
                  request.alias(),
                  request.env(),
                  request.command(),
                  request.ports(),
                  request.volume(),
                  labels),
              hash));
    }
    return new DesiredState(config.project(), network, services);
  }

  private ContainerRequest request(
      ProjectConfig config, String network, ServiceModule module, ServiceSettings settings) {
    var descriptor = module.descriptor();
    var spec = descriptor.container();
    var name = "stackemu-" + config.project() + "-" + descriptor.id();
    var ports = new ArrayList<PortBinding>();
    for (int i = 0; i < spec.ports().size(); i++) {
      var port = spec.ports().get(i);
      var host = i == 0 ? settings.port().orElse(port.defaultHostPort()) : port.defaultHostPort();
      ports.add(new PortBinding(port.name(), port.containerPort(), bindAddress, host));
    }
    var volume =
        config.persistence()
            ? spec.dataPath().map(path -> new VolumeMount(name, path))
            : Optional.<VolumeMount>empty();
    return new ContainerRequest(
        name,
        settings.image().orElse(spec.image()),
        network,
        descriptor.id(),
        env(descriptor.id(), spec.env(), ports),
        spec.command(),
        ports,
        volume,
        Map.of(
            Labels.PROJECT, config.project(),
            Labels.SERVICE, descriptor.id(),
            Labels.VERSION, stackemuVersion));
  }

  /** Replaces each {@code {hostPort:<name>}} with the bound host port of that port. */
  private static Map<String, String> env(
      String serviceId, Map<String, String> env, List<PortBinding> ports) {
    var resolved = new HashMap<String, String>();
    env.forEach(
        (key, value) ->
            resolved.put(
                key,
                HOST_PORT
                    .matcher(value)
                    .replaceAll(
                        match ->
                            ports.stream()
                                .filter(port -> port.name().equals(match.group(1)))
                                .findFirst()
                                .map(port -> String.valueOf(port.hostPort()))
                                .orElseThrow(
                                    () ->
                                        new IllegalStateException(
                                            "env placeholder {hostPort:"
                                                + match.group(1)
                                                + "} names no port of "
                                                + serviceId)))));
    return resolved;
  }

  /** First 12 hex characters of SHA-256 over the request without its labels. */
  static String hash(ContainerRequest request) {
    try {
      var unlabeled =
          new ContainerRequest(
              request.name(),
              request.image(),
              request.network(),
              request.alias(),
              request.env(),
              request.command(),
              request.ports(),
              request.volume(),
              Map.of());
      var digest =
          MessageDigest.getInstance("SHA-256")
              .digest(CANONICAL.writeValueAsString(unlabeled).getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest).substring(0, 12);
    } catch (JsonProcessingException | NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
