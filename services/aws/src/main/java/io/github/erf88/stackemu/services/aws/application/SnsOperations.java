package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.domain.MessageAttribute;
import io.github.erf88.stackemu.services.aws.domain.Publication;
import io.github.erf88.stackemu.services.aws.domain.Queue;
import io.github.erf88.stackemu.services.aws.domain.Subscription;
import io.github.erf88.stackemu.services.aws.domain.Topic;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.services.sns.SnsClient;
import software.amazon.awssdk.services.sns.model.MessageAttributeValue;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.QueueAttributeName;

/** What the console does with SNS; SDK errors are left to the REST layer's translator. */
public class SnsOperations {
  private static final ObjectMapper JSON = new ObjectMapper();

  private final SnsClient sns;
  private final SqsClient sqs;

  public SnsOperations(SnsClient sns, SqsClient sqs) {
    this.sns = sns;
    this.sqs = sqs;
  }

  public List<Topic> topics() {
    return sns.listTopicsPaginator().topics().stream().map(t -> describe(t.topicArn())).toList();
  }

  /** CreateTopic is idempotent, so an existing topic is simply returned. */
  public Topic create(String name) {
    var attributes = Queue.isFifo(name) ? Map.of("FifoTopic", "true") : Map.<String, String>of();
    return describe(
        sns.createTopic(request -> request.name(name).attributes(attributes)).topicArn());
  }

  public void delete(String name) {
    var arn = arn(name);
    sns.deleteTopic(request -> request.topicArn(arn));
  }

  public List<Subscription> subscriptions(String topic) {
    var arn = arn(topic);
    return sns
        .listSubscriptionsByTopicPaginator(request -> request.topicArn(arn))
        .subscriptions()
        .stream()
        .map(s -> new Subscription(s.subscriptionArn(), s.protocol(), s.endpoint()))
        .toList();
  }

  /** Subscribes the queue to the topic, or returns the subscription it already has. */
  public Subscription subscribeQueue(String topic, String queue) {
    var topicArn = arn(topic);
    var queueArn = queueArn(sqs, queue);
    return subscriptions(topic).stream()
        .filter(s -> queueArn.equals(s.endpoint()))
        .findFirst()
        .orElseGet(
            () ->
                new Subscription(
                    sns.subscribe(
                            request ->
                                request
                                    .topicArn(topicArn)
                                    .protocol("sqs")
                                    .endpoint(queueArn)
                                    .attributes(Map.of("RawMessageDelivery", "false")))
                        .subscriptionArn(),
                    "sqs",
                    queueArn));
  }

  public void unsubscribe(String arn) {
    sns.unsubscribe(request -> request.subscriptionArn(arn));
  }

  /** Publishes and returns the id SNS gave the message. */
  public String publish(String topic, Publication publication) {
    if (Queue.isFifo(topic) && (publication.groupId() == null || publication.groupId().isBlank())) {
      throw new StackEmuProblem("invalid-request", 400, "FIFO topics need a message group id");
    }
    if (publication.structured()) requireDefault(publication.message());
    var attributes = new HashMap<String, MessageAttributeValue>();
    publication.attributes().forEach((key, attribute) -> attributes.put(key, outgoing(attribute)));
    var arn = arn(topic);
    return sns.publish(
            request ->
                request
                    .topicArn(arn)
                    .message(publication.message())
                    .subject(publication.subject())
                    .messageStructure(publication.structured() ? "json" : null)
                    .messageAttributes(attributes)
                    .messageGroupId(publication.groupId())
                    .messageDeduplicationId(publication.deduplicationId()))
        .messageId();
  }

  /** The ARN of a queue, which an SQS subscription uses as its endpoint. */
  static String queueArn(SqsClient sqs, String queue) {
    var url = sqs.getQueueUrl(request -> request.queueName(queue)).queueUrl();
    return sqs.getQueueAttributes(
            request -> request.queueUrl(url).attributeNames(QueueAttributeName.QUEUE_ARN))
        .attributes()
        .get(QueueAttributeName.QUEUE_ARN);
  }

  private String arn(String name) {
    return sns.listTopicsPaginator().topics().stream()
        .map(t -> t.topicArn())
        .filter(arn -> arn.endsWith(":" + name))
        .findFirst()
        .orElseThrow(
            () -> new StackEmuProblem("not-found", 404, "Topic " + name + " does not exist"));
  }

  private Topic describe(String arn) {
    var name = arn.substring(arn.lastIndexOf(':') + 1);
    var confirmed =
        sns.getTopicAttributes(request -> request.topicArn(arn))
            .attributes()
            .get("SubscriptionsConfirmed");
    return new Topic(
        name, arn, Queue.isFifo(name), confirmed == null ? 0 : Integer.parseInt(confirmed));
  }

  private static void requireDefault(String message) {
    try {
      var tree = JSON.readTree(message);
      if (tree.isObject() && tree.path("default").isTextual()) return;
    } catch (JsonProcessingException e) {
      // falls through to the same refusal as a missing default
    }
    throw new StackEmuProblem(
        "invalid-request", 400, "a structured message needs a \"default\" text");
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
}
