package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.domain.DeadLetterTarget;
import io.github.erf88.stackemu.services.aws.domain.Message;
import io.github.erf88.stackemu.services.aws.domain.MessageAttribute;
import io.github.erf88.stackemu.services.aws.domain.OutgoingMessage;
import io.github.erf88.stackemu.services.aws.domain.Queue;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.MessageAttributeValue;
import software.amazon.awssdk.services.sqs.model.MessageSystemAttributeName;
import software.amazon.awssdk.services.sqs.model.QueueAttributeName;

/** What the console does with SQS; SDK errors are left to the REST layer's translator. */
public class SqsOperations {
  private static final Set<String> CONFIGURABLE =
      Set.of(
          "VisibilityTimeout",
          "MessageRetentionPeriod",
          "DelaySeconds",
          "ReceiveMessageWaitTimeSeconds",
          "MaximumMessageSize",
          "RedrivePolicy",
          "ContentBasedDeduplication");
  private static final ObjectMapper JSON = new ObjectMapper();

  private final SqsClient sqs;

  public SqsOperations(SqsClient sqs) {
    this.sqs = sqs;
  }

  public List<Queue> queues() {
    return sqs.listQueuesPaginator().queueUrls().stream().map(this::describe).toList();
  }

  public Queue queue(String name) {
    return describe(url(name));
  }

  public Queue create(String name, Map<String, String> attributes) {
    var all = new HashMap<>(attributes == null ? Map.of() : attributes);
    if (Queue.isFifo(name)) all.put("FifoQueue", "true");
    var created = sqs.createQueue(request -> request.queueName(name).attributesWithStrings(all));
    return describe(created.queueUrl());
  }

  /** Changes only the attributes the console exposes; anything else is a 400. */
  public Queue configure(String name, Map<String, String> attributes) {
    for (var key : attributes.keySet()) {
      if (!CONFIGURABLE.contains(key)) {
        throw new StackEmuProblem("invalid-request", 400, key + " cannot be changed here");
      }
    }
    var url = url(name);
    sqs.setQueueAttributes(request -> request.queueUrl(url).attributesWithStrings(attributes));
    return describe(url);
  }

  public void purge(String name) {
    var url = url(name);
    sqs.purgeQueue(request -> request.queueUrl(url));
  }

  public void delete(String name) {
    var url = url(name);
    sqs.deleteQueue(request -> request.queueUrl(url));
  }

  /** Sends the message and returns the id the queue gave it. */
  public String send(String name, OutgoingMessage message) {
    if (Queue.isFifo(name) && (message.groupId() == null || message.groupId().isBlank())) {
      throw new StackEmuProblem("invalid-request", 400, "FIFO queues need a message group id");
    }
    var attributes = new HashMap<String, MessageAttributeValue>();
    message.attributes().forEach((key, attribute) -> attributes.put(key, outgoing(attribute)));
    var url = url(name);
    return sqs.sendMessage(
            request ->
                request
                    .queueUrl(url)
                    .messageBody(message.body())
                    .messageAttributes(attributes)
                    .messageGroupId(message.groupId())
                    .messageDeduplicationId(message.deduplicationId())
                    .delaySeconds(message.delaySeconds()))
        .messageId();
  }

  /** A visibility timeout of 0 peeks: the messages stay visible to the next receive. */
  public List<Message> receive(String name, int max, int visibilityTimeout) {
    if (max < 1 || max > 10) {
      throw new StackEmuProblem("invalid-request", 400, "max must be between 1 and 10");
    }
    if (visibilityTimeout < 0 || visibilityTimeout > 43200) {
      throw new StackEmuProblem(
          "invalid-request", 400, "visibilityTimeout must be between 0 and 43200 seconds");
    }
    var url = url(name);
    return sqs
        .receiveMessage(
            request ->
                request
                    .queueUrl(url)
                    .maxNumberOfMessages(max)
                    .visibilityTimeout(visibilityTimeout)
                    .messageAttributeNames("All")
                    .messageSystemAttributeNames(MessageSystemAttributeName.ALL))
        .messages()
        .stream()
        .map(
            message ->
                new Message(
                    message.messageId(),
                    message.receiptHandle(),
                    message.body(),
                    message.attributesAsStrings(),
                    message.messageAttributes().entrySet().stream()
                        .collect(Collectors.toMap(Map.Entry::getKey, e -> incoming(e.getValue())))))
        .toList();
  }

  public void deleteMessage(String name, String receiptHandle) {
    var url = url(name);
    sqs.deleteMessage(request -> request.queueUrl(url).receiptHandle(receiptHandle));
  }

  private String url(String name) {
    return sqs.getQueueUrl(request -> request.queueName(name)).queueUrl();
  }

  private Queue describe(String url) {
    var attributes =
        sqs.getQueueAttributes(
                request -> request.queueUrl(url).attributeNames(QueueAttributeName.ALL))
            .attributesAsStrings();
    var name = url.substring(url.lastIndexOf('/') + 1);
    return new Queue(
        name,
        url,
        Queue.isFifo(name),
        count(attributes, "ApproximateNumberOfMessages"),
        count(attributes, "ApproximateNumberOfMessagesNotVisible"),
        count(attributes, "ApproximateNumberOfMessagesDelayed"),
        deadLetter(attributes.get("RedrivePolicy")),
        attributes);
  }

  private static long count(Map<String, String> attributes, String key) {
    var value = attributes.get(key);
    return value == null ? 0 : Long.parseLong(value);
  }

  /** The target queue is the last segment of {@code deadLetterTargetArn}. */
  private static DeadLetterTarget deadLetter(String redrivePolicy) {
    if (redrivePolicy == null || redrivePolicy.isBlank()) return null;
    try {
      var policy = JSON.readTree(redrivePolicy);
      var arn = policy.path("deadLetterTargetArn").asText("");
      return new DeadLetterTarget(
          arn.substring(arn.lastIndexOf(':') + 1), policy.path("maxReceiveCount").asInt(0));
    } catch (JsonProcessingException e) {
      return null;
    }
  }

  private static MessageAttributeValue outgoing(MessageAttribute attribute) {
    var value = MessageAttributeValue.builder().dataType(attribute.type());
    if ("Binary".equals(attribute.type())) {
      try {
        value.binaryValue(SdkBytes.fromByteArray(Base64.getDecoder().decode(attribute.value())));
      } catch (IllegalArgumentException e) {
        throw new StackEmuProblem(
            "invalid-request", 400, "A Binary message attribute must be base64");
      }
    } else {
      value.stringValue(attribute.value());
    }
    return value.build();
  }

  private static MessageAttribute incoming(MessageAttributeValue value) {
    var binary = value.binaryValue();
    return new MessageAttribute(
        value.dataType(),
        binary == null
            ? value.stringValue()
            : Base64.getEncoder().encodeToString(binary.asByteArray()));
  }
}
