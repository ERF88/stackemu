package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.Provisioner;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.aws.domain.AwsSettings;
import io.github.erf88.stackemu.services.aws.domain.AwsSettings.TableDecl;
import io.github.erf88.stackemu.services.aws.domain.KeyAttribute;
import io.github.erf88.stackemu.services.aws.domain.Queue;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import software.amazon.awssdk.awscore.exception.AwsServiceException;
import software.amazon.awssdk.services.dynamodb.model.AttributeDefinition;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;
import software.amazon.awssdk.services.dynamodb.model.KeyType;
import software.amazon.awssdk.services.dynamodb.model.ResourceNotFoundException;
import software.amazon.awssdk.services.s3.model.NoSuchBucketException;
import software.amazon.awssdk.services.sqs.model.QueueAttributeName;
import software.amazon.awssdk.services.sqs.model.QueueDoesNotExistException;

/**
 * Creates the buckets, queues, topics, subscriptions and tables declared in stackemu.yaml. Each
 * resource is attempted on its own: a failure is reported and nothing is rolled back, because
 * declared resources are wanted state that the next reload retries.
 */
public class AwsProvisioner implements Provisioner {
  private static final ObjectMapper JSON =
      new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

  @Override
  public ProvisionReport provision(ServiceConnection connection, JsonNode settings) {
    var endpoint = connection.internal().get(AwsModule.PORT);
    try (var aws =
        AwsClients.connect(URI.create("http://" + endpoint.host() + ":" + endpoint.port()))) {
      return new Run(aws, JSON.treeToValue(settings, AwsSettings.class)).execute();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private static final class Run {
    private final AwsClients aws;
    private final AwsSettings settings;
    private final List<String> created = new ArrayList<>();
    private final List<String> existing = new ArrayList<>();
    private final List<String> failed = new ArrayList<>();

    Run(AwsClients aws, AwsSettings settings) {
      this.aws = aws;
      this.settings = settings;
    }

    ProvisionReport execute() {
      settings.s3().buckets().forEach(name -> attempt(name, () -> bucket(name)));
      settings.sqs().queues().forEach(queue -> attempt(queue.name(), () -> queue(queue.name())));
      for (var topic : settings.sns().topics()) {
        if (!attempt(topic.name(), () -> topic(topic.name()))) {
          continue;
        }
        for (var subscription : topic.subscriptions()) {
          var name = topic.name() + "→" + subscription.queue();
          attempt(name, () -> subscribe(topic.name(), subscription.queue()));
        }
      }
      settings.dynamodb().tables().forEach(table -> attempt(table.name(), () -> table(table)));
      return new ProvisionReport(created, existing, failed);
    }

    /** Runs one resource; true when it was created or already there. */
    private boolean attempt(String name, Step step) {
      try {
        (step.run() ? created : existing).add(name);
        return true;
      } catch (AwsServiceException e) {
        var details = e.awsErrorDetails();
        failed.add(name + ": " + (details == null ? e.getMessage() : details.errorMessage()));
      } catch (RuntimeException e) {
        failed.add(name + ": " + e.getMessage());
      }
      return false;
    }

    private boolean bucket(String name) {
      try {
        aws.s3().headBucket(b -> b.bucket(name));
        return false;
      } catch (NoSuchBucketException e) {
        aws.s3().createBucket(b -> b.bucket(name));
        return true;
      }
    }

    private boolean queue(String name) {
      try {
        aws.sqs().getQueueUrl(b -> b.queueName(name));
        return false;
      } catch (QueueDoesNotExistException e) {
        var attributes =
            Queue.isFifo(name)
                ? Map.of(QueueAttributeName.FIFO_QUEUE, "true")
                : Map.<QueueAttributeName, String>of();
        aws.sqs().createQueue(b -> b.queueName(name).attributes(attributes));
        return true;
      }
    }

    private boolean topic(String name) {
      var exists =
          aws.sns().listTopicsPaginator().topics().stream()
              .anyMatch(t -> t.topicArn().endsWith(":" + name));
      topicArn(name);
      return !exists;
    }

    /** CreateTopic is idempotent, so it also answers the ARN of an existing topic. */
    private String topicArn(String name) {
      var attributes = Queue.isFifo(name) ? Map.of("FifoTopic", "true") : Map.<String, String>of();
      return aws.sns().createTopic(b -> b.name(name).attributes(attributes)).topicArn();
    }

    private boolean subscribe(String topic, String queue) {
      var topicArn = topicArn(topic);
      String queueArn;
      try {
        var url = aws.sqs().getQueueUrl(b -> b.queueName(queue)).queueUrl();
        queueArn =
            aws.sqs()
                .getQueueAttributes(
                    b -> b.queueUrl(url).attributeNames(QueueAttributeName.QUEUE_ARN))
                .attributes()
                .get(QueueAttributeName.QUEUE_ARN);
      } catch (QueueDoesNotExistException e) {
        throw new IllegalStateException("queue " + queue + " does not exist", e);
      }
      var subscribed =
          aws
              .sns()
              .listSubscriptionsByTopicPaginator(b -> b.topicArn(topicArn))
              .subscriptions()
              .stream()
              .anyMatch(s -> queueArn.equals(s.endpoint()));
      if (subscribed) {
        return false;
      }
      aws.sns()
          .subscribe(
              b ->
                  b.topicArn(topicArn)
                      .protocol("sqs")
                      .endpoint(queueArn)
                      .attributes(Map.of("RawMessageDelivery", "false")));
      return true;
    }

    private boolean table(TableDecl table) {
      try {
        aws.dynamo().describeTable(b -> b.tableName(table.name()));
        return false;
      } catch (ResourceNotFoundException e) {
        var keys = new ArrayList<KeyAttribute>();
        keys.add(table.partitionKey());
        if (table.sortKey() != null) {
          keys.add(table.sortKey());
        }
        var schema = new ArrayList<KeySchemaElement>();
        schema.add(key(table.partitionKey(), KeyType.HASH));
        if (table.sortKey() != null) {
          schema.add(key(table.sortKey(), KeyType.RANGE));
        }
        aws.dynamo()
            .createTable(
                b ->
                    b.tableName(table.name())
                        .billingMode(BillingMode.PAY_PER_REQUEST)
                        .attributeDefinitions(
                            keys.stream()
                                .map(
                                    k ->
                                        AttributeDefinition.builder()
                                            .attributeName(k.name())
                                            .attributeType(k.type())
                                            .build())
                                .toList())
                        .keySchema(schema));
        return true;
      }
    }
  }

  private static KeySchemaElement key(KeyAttribute attribute, KeyType type) {
    return KeySchemaElement.builder().attributeName(attribute.name()).keyType(type).build();
  }

  @FunctionalInterface
  private interface Step {
    /** Returns true when the resource was created, false when it already existed. */
    boolean run();
  }
}
