package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.aws.MiniStack;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.DescribeTableRequest;
import software.amazon.awssdk.services.dynamodb.model.KeyType;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.sns.model.ListSubscriptionsByTopicRequest;
import software.amazon.awssdk.services.sns.model.Subscription;
import software.amazon.awssdk.services.sqs.model.GetQueueAttributesRequest;
import software.amazon.awssdk.services.sqs.model.QueueAttributeName;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class AwsProvisionerIT {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final String EXAMPLE =
      """
      { "s3": { "buckets": ["uploads"] },
        "sqs": { "queues": [{ "name": "orders.fifo", "fifo": true }, { "name": "events" }] },
        "sns": { "topics": [{ "name": "notifications", "subscriptions": [{ "queue": "events" }] }] },
        "dynamodb": { "tables": [
          { "name": "customers", "partitionKey": { "name": "id", "type": "S" },
            "sortKey": { "name": "createdAt", "type": "N" } }] },
        "image": "ignored", "port": 4566 }
      """;

  private static GenericContainer<?> container;
  private static AwsClients aws;
  private static ServiceConnection connection;

  @BeforeAll
  static void start() {
    container = MiniStack.start();
    aws = AwsClients.connect(MiniStack.endpoint(container));
    connection =
        new ServiceConnection(
            "aws",
            Map.of("aws", new Endpoint(container.getHost(), container.getMappedPort(4566))),
            Map.of(),
            Map.of());
  }

  @AfterAll
  static void stop() {
    aws.close();
    container.stop();
  }

  @Test
  void createsEveryDeclaredResource() throws Exception {
    var report = new AwsProvisioner().provision(connection, JSON.readTree(EXAMPLE), Path.of("."));

    assertThat(report.failed()).isEmpty();
    assertThat(report.created())
        .containsExactlyInAnyOrder(
            "uploads",
            "orders.fifo",
            "events",
            "notifications",
            "notifications→events",
            "customers");
    aws.s3().headBucket(HeadBucketRequest.builder().bucket("uploads").build());
    var queueUrl = aws.sqs().getQueueUrl(b -> b.queueName("orders.fifo")).queueUrl();
    var attributes =
        aws.sqs()
            .getQueueAttributes(
                GetQueueAttributesRequest.builder()
                    .queueUrl(queueUrl)
                    .attributeNames(QueueAttributeName.ALL)
                    .build())
            .attributesAsStrings();
    assertThat(attributes).containsEntry("FifoQueue", "true");
    assertThat(subscriptions("notifications")).hasSize(1);
    var subscription = subscriptions("notifications").get(0).subscriptionArn();
    assertThat(
            aws.sns()
                .getSubscriptionAttributes(b -> b.subscriptionArn(subscription))
                .attributes()
                .getOrDefault("RawMessageDelivery", "false"))
        .isEqualTo("false");
    var table =
        aws.dynamo()
            .describeTable(DescribeTableRequest.builder().tableName("customers").build())
            .table();
    assertThat(table.keySchema())
        .extracting(k -> k.attributeName() + ":" + k.keyType())
        .containsExactlyInAnyOrder("id:" + KeyType.HASH, "createdAt:" + KeyType.RANGE);
    assertThat(table.attributeDefinitions())
        .extracting(a -> a.attributeName() + ":" + a.attributeTypeAsString())
        .containsExactlyInAnyOrder("id:S", "createdAt:N");
    assertThat(table.billingModeSummary().billingMode()).isEqualTo(BillingMode.PAY_PER_REQUEST);
  }

  @Test
  void secondRunReportsEverythingExistingAndDuplicatesNothing() throws Exception {
    var provisioner = new AwsProvisioner();
    var settings =
        JSON.readTree(
            EXAMPLE
                .replace("notifications", "alarms")
                .replace("uploads", "files")
                .replace("orders.fifo", "jobs.fifo")
                .replace("events", "signals")
                .replace("customers", "clients"));
    provisioner.provision(connection, settings, Path.of("."));

    var report = provisioner.provision(connection, settings, Path.of("."));

    assertThat(report.failed()).isEmpty();
    assertThat(report.created()).isEmpty();
    assertThat(report.existing())
        .containsExactlyInAnyOrder(
            "files", "jobs.fifo", "signals", "alarms", "alarms→signals", "clients");
    assertThat(subscriptions("alarms")).hasSize(1);
  }

  @Test
  void subscriptionToMissingQueueFailsOnlyThatResource() throws Exception {
    JsonNode settings =
        JSON.readTree(
            """
            { "s3": { "buckets": ["isolated"] },
              "sns": { "topics": [{ "name": "alerts", "subscriptions": [{ "queue": "ghost" }] }] } }
            """);

    var report = new AwsProvisioner().provision(connection, settings, Path.of("."));

    assertThat(report.failed()).containsExactly("alerts→ghost: queue ghost does not exist");
    assertThat(report.created()).containsExactlyInAnyOrder("isolated", "alerts");
  }

  private List<Subscription> subscriptions(String topic) {
    var arn = aws.sns().createTopic(b -> b.name(topic)).topicArn();
    return aws.sns()
        .listSubscriptionsByTopic(ListSubscriptionsByTopicRequest.builder().topicArn(arn).build())
        .subscriptions();
  }
}
