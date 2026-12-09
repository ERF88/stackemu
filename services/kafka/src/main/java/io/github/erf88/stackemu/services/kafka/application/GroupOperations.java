package io.github.erf88.stackemu.services.kafka.application;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.kafka.domain.GroupDetails;
import io.github.erf88.stackemu.services.kafka.domain.GroupMember;
import io.github.erf88.stackemu.services.kafka.domain.GroupSummary;
import io.github.erf88.stackemu.services.kafka.domain.OffsetReset;
import io.github.erf88.stackemu.services.kafka.domain.PartitionOffset;
import io.github.erf88.stackemu.services.kafka.domain.TopicGroupLag;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.apache.kafka.clients.admin.ConsumerGroupDescription;
import org.apache.kafka.clients.admin.GroupListing;
import org.apache.kafka.clients.admin.ListConsumerGroupOffsetsSpec;
import org.apache.kafka.clients.admin.ListGroupsOptions;
import org.apache.kafka.clients.admin.ListOffsetsResult.ListOffsetsResultInfo;
import org.apache.kafka.clients.admin.ListTopicsOptions;
import org.apache.kafka.clients.admin.OffsetSpec;
import org.apache.kafka.clients.consumer.OffsetAndMetadata;
import org.apache.kafka.common.GroupState;
import org.apache.kafka.common.GroupType;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.errors.GroupIdNotFoundException;

/** Consumer groups: their members, lag, and offset resets, on the Kafka admin client. */
public class GroupOperations {
  private final KafkaClients kafka;

  public GroupOperations(KafkaClients kafka) {
    this.kafka = kafka;
  }

  public List<GroupSummary> groups() {
    var ids = groupIds();
    if (ids.isEmpty()) return List.of();
    var described = Futures.get(kafka.admin().describeConsumerGroups(ids).all());
    var offsets = offsetsOf(ids);
    return ids.stream()
        .map(
            id ->
                new GroupSummary(
                    id,
                    described.get(id).groupState().toString(),
                    described.get(id).members().size(),
                    offsets.get(id).stream().mapToLong(PartitionOffset::lag).sum()))
        .toList();
  }

  public GroupDetails group(String group) {
    return details(group, describe(group));
  }

  private GroupDetails details(String group, ConsumerGroupDescription description) {
    var members =
        description.members().stream()
            .map(
                m ->
                    new GroupMember(
                        m.consumerId(),
                        m.clientId(),
                        m.host(),
                        m.assignment().topicPartitions().stream()
                            .map(tp -> tp.topic() + "-" + tp.partition())
                            .sorted()
                            .toList()))
            .sorted(Comparator.comparing(GroupMember::memberId))
            .toList();
    return new GroupDetails(
        group, description.groupState().toString(), members, offsetsOf(List.of(group)).get(group));
  }

  /** The lag each group has on one topic; groups with no committed offset on it are left out. */
  public List<TopicGroupLag> lagOn(String topic) {
    var ids = groupIds();
    if (ids.isEmpty()) return List.of();
    var result = new ArrayList<TopicGroupLag>();
    offsetsOf(ids)
        .forEach(
            (id, offsets) -> {
              var onTopic = offsets.stream().filter(o -> o.topic().equals(topic)).toList();
              if (!onTopic.isEmpty()) {
                result.add(
                    new TopicGroupLag(id, onTopic.stream().mapToLong(PartitionOffset::lag).sum()));
              }
            });
    result.sort(Comparator.comparing(TopicGroupLag::group));
    return result;
  }

  public GroupDetails reset(String group, OffsetReset reset) {
    if (reset == null || reset.topic() == null || reset.topic().isBlank()) {
      throw invalid("The topic is required");
    }
    var to = reset.to() == null ? "" : reset.to();
    var spec =
        switch (to) {
          case "earliest" -> OffsetSpec.earliest();
          case "latest" -> OffsetSpec.latest();
          case "timestamp" -> {
            if (reset.timestamp() == null) throw invalid("A timestamp reset needs a timestamp");
            yield OffsetSpec.forTimestamp(reset.timestamp());
          }
          default -> throw invalid("to must be earliest, latest or timestamp");
        };
    var description = describe(group);
    if (!description.members().isEmpty()) throw busy();
    var topic = reset.topic();
    var partitions =
        Futures.get(kafka.admin().describeTopics(List.of(topic)).allTopicNames())
            .get(topic)
            .partitions()
            .stream()
            .map(p -> new TopicPartition(topic, p.partition()))
            .toList();
    var request = new HashMap<TopicPartition, OffsetSpec>();
    var ends = new HashMap<TopicPartition, OffsetSpec>();
    partitions.forEach(
        tp -> {
          request.put(tp, spec);
          ends.put(tp, OffsetSpec.latest());
        });
    var target = Futures.get(kafka.admin().listOffsets(request).all());
    var end = Futures.get(kafka.admin().listOffsets(ends).all());
    var committed = new HashMap<TopicPartition, OffsetAndMetadata>();
    // A timestamp past the last record has no offset (-1): the group then starts at the end.
    partitions.forEach(
        tp -> {
          var offset = target.get(tp).offset();
          committed.put(tp, new OffsetAndMetadata(offset < 0 ? end.get(tp).offset() : offset));
        });
    Futures.get(kafka.admin().alterConsumerGroupOffsets(group, committed).all());
    return details(group, description); // still without members, as checked above
  }

  private List<String> groupIds() {
    var options = new ListGroupsOptions().withTypes(Set.of(GroupType.CLASSIC, GroupType.CONSUMER));
    return Futures.get(kafka.admin().listGroups(options).all()).stream()
        .map(GroupListing::groupId)
        .sorted()
        .toList();
  }

  private ConsumerGroupDescription describe(String group) {
    var description =
        Futures.get(kafka.admin().describeConsumerGroups(List.of(group)).all()).get(group);
    if (description.groupState() == GroupState.DEAD) {
      throw new GroupIdNotFoundException("Group " + group + " does not exist");
    }
    return description;
  }

  /**
   * Committed offsets with their end offsets and lag, per group; partitions never committed are
   * left out.
   */
  private Map<String, List<PartitionOffset>> offsetsOf(Collection<String> ids) {
    var specs = new HashMap<String, ListConsumerGroupOffsetsSpec>();
    ids.forEach(id -> specs.put(id, new ListConsumerGroupOffsetsSpec()));
    var committed = Futures.get(kafka.admin().listConsumerGroupOffsets(specs).all());
    // Offsets left on a topic that was deleted have no end offset to compare with.
    var existing =
        Futures.get(kafka.admin().listTopics(new ListTopicsOptions().listInternal(true)).names());
    var wanted = new HashSet<TopicPartition>();
    committed
        .values()
        .forEach(
            offsets ->
                offsets.keySet().stream()
                    .filter(tp -> existing.contains(tp.topic()))
                    .forEach(wanted::add));
    var request = new HashMap<TopicPartition, OffsetSpec>();
    wanted.forEach(tp -> request.put(tp, OffsetSpec.latest()));
    var end =
        request.isEmpty()
            ? Map.<TopicPartition, ListOffsetsResultInfo>of()
            : Futures.get(kafka.admin().listOffsets(request).all());
    var result = new HashMap<String, List<PartitionOffset>>();
    for (var id : ids) {
      result.put(
          id,
          committed.getOrDefault(id, Map.of()).entrySet().stream()
              .filter(entry -> entry.getValue() != null && wanted.contains(entry.getKey()))
              .map(
                  entry -> {
                    var tp = entry.getKey();
                    var offset = entry.getValue().offset();
                    var last = end.get(tp).offset();
                    return new PartitionOffset(
                        tp.topic(), tp.partition(), offset, last, Math.max(0, last - offset));
                  })
              .sorted(
                  Comparator.comparing(PartitionOffset::topic)
                      .thenComparingInt(PartitionOffset::partition))
              .toList());
    }
    return result;
  }

  private static StackEmuProblem invalid(String detail) {
    return new StackEmuProblem("invalid-request", 400, detail);
  }

  private static StackEmuProblem busy() {
    return new StackEmuProblem(
        "conflict", 409, "Stop the group's consumers before resetting its offsets");
  }
}
