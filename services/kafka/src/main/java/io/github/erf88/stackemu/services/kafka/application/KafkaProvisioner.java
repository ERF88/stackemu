package io.github.erf88.stackemu.services.kafka.application;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.Provisioner;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.kafka.domain.KafkaSettings;
import io.github.erf88.stackemu.services.kafka.domain.KafkaSettings.TopicDecl;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.common.errors.TopicExistsException;

/**
 * Creates the topics declared in stackemu.yaml. Missing topics are created in one request; an
 * existing topic is never altered, and a partition count that differs from the declaration is
 * reported as a failure so the user can decide, since Kafka cannot reduce partitions.
 */
public class KafkaProvisioner implements Provisioner {
  private static final ObjectMapper JSON =
      new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

  @Override
  public ProvisionReport provision(
      ServiceConnection connection, JsonNode settings, Path projectDir) {
    var endpoint = connection.internal().get(KafkaModule.PORT);
    try (var kafka = KafkaClients.connect(endpoint.host() + ":" + endpoint.port())) {
      return provision(kafka, JSON.treeToValue(settings, KafkaSettings.class).topics());
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private static ProvisionReport provision(KafkaClients kafka, List<TopicDecl> declared) {
    var created = new ArrayList<String>();
    var existing = new ArrayList<String>();
    var failed = new ArrayList<String>();
    if (declared.isEmpty()) {
      return new ProvisionReport(created, existing, failed);
    }

    var names = new LinkedHashSet<String>();
    var unique = new ArrayList<TopicDecl>();
    for (var topic : declared) {
      if (names.add(topic.name())) unique.add(topic);
      else
        failed.add(
            topic.name() + ": declared more than once in stackemu.yaml; the first one is used");
    }
    var current = Futures.get(kafka.admin().listTopics().names());
    var present = names.stream().filter(current::contains).toList();
    var described = present.isEmpty() ? Map.<String, Integer>of() : partitions(kafka, present);

    var missing = new ArrayList<NewTopic>();
    for (var topic : unique) {
      if (!current.contains(topic.name())) {
        missing.add(
            new NewTopic(topic.name(), topic.partitions(), (short) 1).configs(topic.config()));
      } else {
        existing.add(topic.name());
        var actual = described.get(topic.name());
        if (actual != null) {
          mismatch(topic, actual).ifPresent(failed::add);
        }
      }
    }

    if (!missing.isEmpty()) {
      var results = kafka.admin().createTopics(missing).values();
      for (var topic : missing) {
        try {
          Futures.get(results.get(topic.name()));
          created.add(topic.name());
        } catch (TopicExistsException e) {
          existing.add(topic.name());
        } catch (RuntimeException e) {
          failed.add(topic.name() + ": " + reason(e));
        }
      }
    }
    return new ProvisionReport(created, existing, failed);
  }

  private static Map<String, Integer> partitions(KafkaClients kafka, List<String> topics) {
    var result = new HashMap<String, Integer>();
    Futures.get(kafka.admin().describeTopics(topics).allTopicNames())
        .forEach((name, description) -> result.put(name, description.partitions().size()));
    return result;
  }

  /** The failure to report when the topic has another partition count than declared. */
  static Optional<String> mismatch(TopicDecl topic, int actual) {
    if (actual == topic.partitions()) {
      return Optional.empty();
    }
    var message =
        topic.name()
            + ": has "
            + actual
            + " partitions, stackemu.yaml declares "
            + topic.partitions();
    return Optional.of(
        topic.partitions() < actual
            ? message + "; Kafka cannot reduce partitions, delete the topic to recreate it"
            : message);
  }

  private static String reason(RuntimeException e) {
    return e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
  }
}
