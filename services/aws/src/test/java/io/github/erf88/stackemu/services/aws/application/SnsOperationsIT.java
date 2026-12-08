package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.MiniStack;
import io.github.erf88.stackemu.services.aws.domain.Publication;
import io.github.erf88.stackemu.services.aws.domain.Subscription;
import io.github.erf88.stackemu.services.aws.domain.Topic;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class SnsOperationsIT {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static GenericContainer<?> container;
  private static AwsClients aws;
  private static SnsOperations sns;
  private static SqsOperations sqs;

  @BeforeAll
  static void start() {
    container = MiniStack.start();
    aws = AwsClients.connect(MiniStack.endpoint(container));
    sns = new SnsOperations(aws.sns(), aws.sqs());
    sqs = new SqsOperations(aws.sqs());
  }

  @AfterAll
  static void stop() {
    aws.close();
    container.stop();
  }

  private static Publication text(String message) {
    return new Publication(message, null, false, null, null, null);
  }

  @Test
  void topicLifecycle() {
    var created = sns.create("lifecycle");
    assertThat(created.name()).isEqualTo("lifecycle");
    assertThat(created.arn()).endsWith(":lifecycle");
    assertThat(created.fifo()).isFalse();
    assertThat(created.subscriptions()).isZero();
    assertThat(sns.create("ordered.fifo").fifo()).isTrue();
    assertThat(sns.topics()).extracting(Topic::name).contains("lifecycle", "ordered.fifo");

    sns.delete("lifecycle");

    assertThat(sns.topics()).extracting(Topic::name).doesNotContain("lifecycle");
    assertThatThrownBy(() -> sns.delete("lifecycle"))
        .isInstanceOfSatisfying(StackEmuProblem.class, e -> assertThat(e.status()).isEqualTo(404));
  }

  @Test
  void subscribeQueueIsIdempotent() {
    sns.create("idem");
    aws.sqs().createQueue(b -> b.queueName("idem-q"));

    var first = sns.subscribeQueue("idem", "idem-q");
    var second = sns.subscribeQueue("idem", "idem-q");

    assertThat(second.arn()).isEqualTo(first.arn());
    assertThat(first.protocol()).isEqualTo("sqs");
    assertThat(sns.subscriptions("idem"))
        .extracting(Subscription::arn)
        .containsExactly(first.arn());
    assertThat(
            sns.topics().stream()
                .filter(t -> t.name().equals("idem"))
                .findFirst()
                .orElseThrow()
                .subscriptions())
        .isEqualTo(1);

    sns.unsubscribe(first.arn());

    assertThat(sns.subscriptions("idem")).isEmpty();
  }

  @Test
  void publishedTextArrivesInSubscribedQueue() throws Exception {
    sns.create("news");
    aws.sqs().createQueue(b -> b.queueName("news-q"));
    sns.subscribeQueue("news", "news-q");

    var id = sns.publish("news", text("Olá 🚀"));

    assertThat(id).isNotBlank();
    var received = sqs.receive("news-q", 1, 30);
    assertThat(received).hasSize(1);
    assertThat(JSON.readTree(received.get(0).body()).get("Message").asText()).isEqualTo("Olá 🚀");
  }

  @Test
  void structuredPublishUsesDefault() throws Exception {
    sns.create("structured");
    aws.sqs().createQueue(b -> b.queueName("structured-q"));
    sns.subscribeQueue("structured", "structured-q");

    sns.publish(
        "structured",
        new Publication(
            "{\"default\":\"plain text\",\"sqs\":\"for sqs\"}", null, true, null, null, null));

    var received = sqs.receive("structured-q", 1, 30);
    assertThat(received).hasSize(1);
    assertThat(JSON.readTree(received.get(0).body()).get("Message").asText())
        .isIn("plain text", "for sqs");
  }

  @Test
  void structuredWithoutDefaultIsRefused() {
    sns.create("refused");

    for (var message :
        new String[] {"{\"sqs\":\"x\"}", "not json", "[\"default\"]", "{\"default\":1}"}) {
      assertThatThrownBy(
              () -> sns.publish("refused", new Publication(message, null, true, null, null, null)))
          .isInstanceOfSatisfying(
              StackEmuProblem.class,
              e -> {
                assertThat(e.status()).isEqualTo(400);
                assertThat(e.getMessage())
                    .isEqualTo("a structured message needs a \"default\" text");
              });
    }
  }

  @Test
  void fifoTopicNeedsGroupId() {
    sns.create("grouped.fifo");

    assertThatThrownBy(() -> sns.publish("grouped.fifo", text("x")))
        .isInstanceOfSatisfying(StackEmuProblem.class, e -> assertThat(e.status()).isEqualTo(400));
  }

  @Test
  void unknownTopicIsNotFound() {
    assertThatThrownBy(() -> sns.publish("missing", text("x")))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            e -> {
              assertThat(e.status()).isEqualTo(404);
              assertThat(e.kind()).isEqualTo("not-found");
            });
  }
}
