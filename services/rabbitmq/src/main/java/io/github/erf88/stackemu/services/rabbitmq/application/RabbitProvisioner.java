package io.github.erf88.stackemu.services.rabbitmq.application;

import static io.github.erf88.stackemu.services.rabbitmq.application.ManagementClient.segment;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.Provisioner;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.rabbitmq.domain.RabbitSettings;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Map;

/**
 * Declares the exchanges, queues and bindings of stackemu.yaml, in that order. Anything already
 * present is left alone: a different type is reported, never applied, since RabbitMQ cannot change
 * it. Bindings are always posted, which is idempotent.
 */
public class RabbitProvisioner implements Provisioner {
  private static final ObjectMapper JSON =
      new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

  @Override
  public ProvisionReport provision(
      ServiceConnection connection, JsonNode settings, Path projectDir) {
    RabbitSettings declared;
    try {
      declared = JSON.treeToValue(settings, RabbitSettings.class);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    var endpoint = connection.internal().get(RabbitModule.MANAGEMENT);
    try (var management =
        ManagementClient.connect(endpoint, RabbitModule.USER, RabbitModule.PASSWORD)) {
      return new Run(management).provision(declared);
    }
  }

  private record Run(
      ManagementClient management,
      ArrayList<String> created,
      ArrayList<String> existing,
      ArrayList<String> failed) {
    Run(ManagementClient management) {
      this(management, new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
    }

    ProvisionReport provision(RabbitSettings declared) {
      for (var exchange : declared.exchanges()) {
        declare(
            "exchange",
            exchange.name(),
            "exchanges/%2F/" + segment(exchange.name()),
            exchange.type(),
            Map.of("type", exchange.type(), "durable", true));
      }
      for (var queue : declared.queues()) {
        declare(
            "queue",
            queue.name(),
            "queues/%2F/" + segment(queue.name()),
            queue.type(),
            Map.of("durable", true, "arguments", Map.of("x-queue-type", queue.type())));
      }
      for (var queue : declared.queues()) {
        for (var binding : queue.bindings()) {
          try {
            management.post(
                "bindings/%2F/e/" + segment(binding.exchange()) + "/q/" + segment(queue.name()),
                Map.of("routing_key", binding.routingKey()));
          } catch (ManagementException e) {
            failed.add("binding " + queue.name() + ": " + binding.exchange() + ": " + e.reason());
          }
        }
      }
      return new ProvisionReport(created, existing, failed);
    }

    private void declare(
        String kind, String name, String path, String declaredType, Map<String, Object> body) {
      var label = kind + " " + name;
      try {
        JsonNode found = find(path);
        if (found == null) {
          management.put(path, body);
          created.add(label);
          return;
        }
        existing.add(label);
        var actual = found.path("type").asText();
        if (!actual.equals(declaredType)) {
          failed.add(
              label
                  + ": is "
                  + actual
                  + ", stackemu.yaml declares "
                  + declaredType
                  + "; delete it to recreate it");
        }
      } catch (ManagementException e) {
        failed.add(label + ": " + e.reason());
      }
    }

    /** The resource, or null when RabbitMQ answers 404. */
    private JsonNode find(String path) {
      try {
        return management.get(path);
      } catch (ManagementException e) {
        if (e.status() == 404) return null;
        throw e;
      }
    }
  }
}
