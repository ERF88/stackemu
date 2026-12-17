package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.Provisioner;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.aws.domain.AwsSettings;
import io.github.erf88.stackemu.services.aws.domain.AwsSettings.TableDecl;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import software.amazon.awssdk.awscore.exception.AwsServiceException;
import software.amazon.awssdk.services.dynamodb.model.ResourceNotFoundException;
import software.amazon.awssdk.services.s3.model.NoSuchBucketException;
import software.amazon.awssdk.services.sqs.model.QueueDoesNotExistException;

/**
 * Creates the buckets, queues, topics, subscriptions and tables declared in stackemu.yaml. Each
 * resource is attempted on its own: a failure is reported and nothing is rolled back, because
 * declared resources are wanted state that the next reload retries. The creation itself is the
 * console's; this class only probes what already exists.
 */
public class AwsProvisioner implements Provisioner {
  private static final ObjectMapper JSON =
      new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

  @Override
  public ProvisionReport provision(
      ServiceConnection connection, JsonNode settings, Path projectDir) {
    var endpoint = connection.internal().get(AwsModule.PORT);
    try (var aws =
        AwsClients.connect(URI.create("http://" + endpoint.host() + ":" + endpoint.port()))) {
      return new Run(aws, JSON.treeToValue(settings, AwsSettings.class)).execute();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  /** The reason a resource failed: AWS's own message, else the exception's, else its class. */
  static String reason(RuntimeException e) {
    var details = e instanceof AwsServiceException aws ? aws.awsErrorDetails() : null;
    if (details != null && details.errorMessage() != null) {
      return details.errorMessage();
    }
    return e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
  }

  private static final class Run {
    private final AwsClients aws;
    private final AwsSettings settings;
    private final SqsOperations sqs;
    private final SnsOperations sns;
    private final List<String> created = new ArrayList<>();
    private final List<String> existing = new ArrayList<>();
    private final List<String> failed = new ArrayList<>();

    Run(AwsClients aws, AwsSettings settings) {
      this.aws = aws;
      this.settings = settings;
      this.sqs = new SqsOperations(aws.sqs());
      this.sns = new SnsOperations(aws.sns(), aws.sqs());
    }

    ProvisionReport execute() {
      settings.s3().buckets().forEach(name -> attempt(name, () -> bucket(name)));
      settings.sqs().queues().forEach(queue -> attempt(queue.name(), () -> queue(queue.name())));
      for (var topic : settings.sns().topics()) {
        var topicOk = attempt(topic.name(), () -> topic(topic.name()));
        for (var subscription : topic.subscriptions()) {
          var name = topic.name() + "→" + subscription.queue();
          if (topicOk) attempt(name, () -> subscribe(topic.name(), subscription.queue()));
          else failed.add(name + ": topic " + topic.name() + " was not created");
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
      } catch (RuntimeException e) {
        failed.add(name + ": " + reason(e));
        return false;
      }
    }

    private boolean bucket(String name) {
      try {
        aws.s3().headBucket(b -> b.bucket(name));
        return false;
      } catch (NoSuchBucketException e) {
        new S3Operations(aws.s3()).createBucket(name);
        return true;
      }
    }

    private boolean queue(String name) {
      try {
        aws.sqs().getQueueUrl(b -> b.queueName(name));
        return false;
      } catch (QueueDoesNotExistException e) {
        sqs.create(name, Map.of());
        return true;
      }
    }

    private boolean topic(String name) {
      var exists =
          aws.sns().listTopicsPaginator().topics().stream()
              .anyMatch(t -> t.topicArn().endsWith(":" + name));
      if (exists) return false;
      sns.create(name);
      return true;
    }

    private boolean subscribe(String topic, String queue) {
      String queueArn;
      try {
        queueArn = SnsOperations.queueArn(aws.sqs(), queue);
      } catch (QueueDoesNotExistException e) {
        throw new IllegalStateException("queue " + queue + " does not exist", e);
      }
      if (sns.subscriptions(topic).stream().anyMatch(s -> queueArn.equals(s.endpoint()))) {
        return false;
      }
      sns.subscribeQueue(topic, queue);
      return true;
    }

    private boolean table(TableDecl table) {
      try {
        aws.dynamo().describeTable(b -> b.tableName(table.name()));
        return false;
      } catch (ResourceNotFoundException e) {
        new DynamoOperations(aws.dynamo())
            .create(table.name(), table.partitionKey(), table.sortKey());
        return true;
      }
    }
  }

  @FunctionalInterface
  private interface Step {
    /** Returns true when the resource was created, false when it already existed. */
    boolean run();
  }
}
