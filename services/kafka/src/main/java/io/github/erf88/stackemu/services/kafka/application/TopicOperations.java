package io.github.erf88.stackemu.services.kafka.application;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.kafka.domain.NewTopic;
import io.github.erf88.stackemu.services.kafka.domain.OutgoingRecord;
import io.github.erf88.stackemu.services.kafka.domain.PartitionInfo;
import io.github.erf88.stackemu.services.kafka.domain.ProducedRecord;
import io.github.erf88.stackemu.services.kafka.domain.TopicConfigEntry;
import io.github.erf88.stackemu.services.kafka.domain.TopicDetails;
import io.github.erf88.stackemu.services.kafka.domain.TopicSummary;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.apache.kafka.clients.admin.AlterConfigOp;
import org.apache.kafka.clients.admin.ConfigEntry;
import org.apache.kafka.clients.admin.ListTopicsOptions;
import org.apache.kafka.clients.admin.OffsetSpec;
import org.apache.kafka.clients.admin.TopicDescription;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.config.ConfigResource;
import org.apache.kafka.common.header.internals.RecordHeader;

/** Topic management and producing, on the Kafka admin and producer clients. */
public class TopicOperations {
  /** The only topic settings the console changes. */
  public static final Set<String> EDITABLE =
      Set.of("retention.ms", "retention.bytes", "cleanup.policy", "max.message.bytes");

  private static final Pattern NAME = Pattern.compile("^[a-zA-Z0-9._-]{1,249}$");

  private final KafkaClients kafka;

  public TopicOperations(KafkaClients kafka) {
    this.kafka = kafka;
  }

  public List<TopicSummary> topics() {
    var names =
        Futures.get(kafka.admin().listTopics(new ListTopicsOptions().listInternal(false)).names());
    if (names.isEmpty()) return List.of();
    var described = Futures.get(kafka.admin().describeTopics(names).allTopicNames());
    var partitions = partitionsOf(described.values());
    var start = offsets(partitions, OffsetSpec.earliest());
    var end = offsets(partitions, OffsetSpec.latest());
    return described.values().stream()
        .map(
            topic ->
                new TopicSummary(
                    topic.name(),
                    topic.partitions().size(),
                    topic.partitions().stream()
                        .map(p -> new TopicPartition(topic.name(), p.partition()))
                        .mapToLong(tp -> end.get(tp) - start.get(tp))
                        .sum()))
        .sorted(Comparator.comparing(TopicSummary::name))
        .toList();
  }

  public TopicDetails topic(String name) {
    var description = describe(name);
    var partitions = partitionsOf(List.of(description));
    var start = offsets(partitions, OffsetSpec.earliest());
    var end = offsets(partitions, OffsetSpec.latest());
    var infos =
        description.partitions().stream()
            .map(
                p -> {
                  var tp = new TopicPartition(name, p.partition());
                  return new PartitionInfo(
                      p.partition(),
                      start.get(tp),
                      end.get(tp),
                      p.leader() == null ? -1 : p.leader().id());
                })
            .sorted(Comparator.comparingInt(PartitionInfo::partition))
            .toList();
    var resource = new ConfigResource(ConfigResource.Type.TOPIC, name);
    var config =
        Futures.get(kafka.admin().describeConfigs(List.of(resource)).all())
            .get(resource)
            .entries()
            .stream()
            .map(
                entry ->
                    new TopicConfigEntry(
                        entry.name(),
                        entry.value() == null ? "" : entry.value(),
                        entry.source() != ConfigEntry.ConfigSource.DYNAMIC_TOPIC_CONFIG,
                        EDITABLE.contains(entry.name())))
            .sorted(Comparator.comparing(TopicConfigEntry::name))
            .toList();
    return new TopicDetails(name, infos, config, new GroupOperations(kafka).lagOn(name));
  }

  public TopicSummary create(NewTopic request) {
    if (request == null || request.name() == null || request.name().isBlank()) {
      throw invalid("The topic name is required");
    }
    var name = request.name();
    if (!NAME.matcher(name).matches() || name.equals(".") || name.equals("..")) {
      throw invalid("Topic names use letters, digits, '.', '_' and '-', up to 249 characters");
    }
    if (request.partitions() < 1) throw invalid("A topic needs at least one partition");
    var topic = new org.apache.kafka.clients.admin.NewTopic(name, request.partitions(), (short) 1);
    if (request.retentionMs() != null) {
      topic.configs(Map.of("retention.ms", request.retentionMs().toString()));
    }
    Futures.get(kafka.admin().createTopics(List.of(topic)).all());
    return new TopicSummary(name, request.partitions(), 0);
  }

  public void delete(String name) {
    Futures.get(kafka.admin().deleteTopics(List.of(name)).all());
  }

  public TopicDetails configure(String name, Map<String, String> changes) {
    if (changes == null) throw invalid("config is required");
    changes.forEach(
        (key, value) -> {
          if (!EDITABLE.contains(key)) throw invalid(key + " cannot be changed here");
          if (value == null) throw invalid(key + " needs a value");
        });
    if (!changes.isEmpty()) {
      var ops = new ArrayList<AlterConfigOp>();
      changes.forEach(
          (key, value) ->
              ops.add(new AlterConfigOp(new ConfigEntry(key, value), AlterConfigOp.OpType.SET)));
      Futures.get(
          kafka
              .admin()
              .incrementalAlterConfigs(
                  Map.of(new ConfigResource(ConfigResource.Type.TOPIC, name), ops))
              .all());
    }
    return topic(name);
  }

  public ProducedRecord produce(String topic, OutgoingRecord record) {
    if (record.headers().stream().anyMatch(h -> h.key() == null)) {
      throw invalid("Every header needs a key");
    }
    // Describing first keeps the producer from auto-creating a topic that does not exist.
    var count = describe(topic).partitions().size();
    if (record.partition() != null && (record.partition() < 0 || record.partition() >= count)) {
      throw invalid(
          "partition " + record.partition() + " does not exist; " + topic + " has " + count);
    }
    var headers =
        record.headers().stream()
            .<org.apache.kafka.common.header.Header>map(
                h -> new RecordHeader(h.key(), utf8(h.value())))
            .toList();
    var message =
        new ProducerRecord<byte[], byte[]>(
            topic, record.partition(), utf8(record.key()), utf8(record.value()), headers);
    var metadata = Futures.get(kafka.producer().send(message));
    return new ProducedRecord(
        metadata.partition(), metadata.offset(), Instant.ofEpochMilli(metadata.timestamp()));
  }

  private TopicDescription describe(String name) {
    return Futures.get(kafka.admin().describeTopics(List.of(name)).allTopicNames()).get(name);
  }

  private static List<TopicPartition> partitionsOf(Iterable<TopicDescription> topics) {
    var partitions = new ArrayList<TopicPartition>();
    topics.forEach(
        topic ->
            topic
                .partitions()
                .forEach(p -> partitions.add(new TopicPartition(topic.name(), p.partition()))));
    return partitions;
  }

  private Map<TopicPartition, Long> offsets(List<TopicPartition> partitions, OffsetSpec spec) {
    var request = partitions.stream().collect(Collectors.toMap(tp -> tp, tp -> spec));
    return Futures.get(kafka.admin().listOffsets(request).all()).entrySet().stream()
        .collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().offset()));
  }

  private static byte[] utf8(String text) {
    return text == null ? null : text.getBytes(StandardCharsets.UTF_8);
  }

  private static StackEmuProblem invalid(String detail) {
    return new StackEmuProblem("invalid-request", 400, detail);
  }
}
