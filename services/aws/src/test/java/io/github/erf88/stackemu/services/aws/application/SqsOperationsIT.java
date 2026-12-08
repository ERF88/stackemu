package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.MiniStack;
import io.github.erf88.stackemu.services.aws.domain.DeadLetterTarget;
import io.github.erf88.stackemu.services.aws.domain.MessageAttribute;
import io.github.erf88.stackemu.services.aws.domain.OutgoingMessage;
import io.github.erf88.stackemu.services.aws.domain.Queue;
import java.util.Base64;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class SqsOperationsIT {
  private static GenericContainer<?> container;
  private static AwsClients aws;
  private static SqsOperations sqs;

  @BeforeAll
  static void start() {
    container = MiniStack.start();
    aws = AwsClients.connect(MiniStack.endpoint(container));
    sqs = new SqsOperations(aws.sqs());
  }

  @AfterAll
  static void stop() {
    aws.close();
    container.stop();
  }

  private static OutgoingMessage plain(String body) {
    return new OutgoingMessage(body, null, null, null, null);
  }

  @Test
  void createConfigurePurgeDelete() {
    var created = sqs.create("lifecycle", Map.of());
    assertThat(created.name()).isEqualTo("lifecycle");
    assertThat(created.fifo()).isFalse();
    assertThat(sqs.queues()).extracting(Queue::name).contains("lifecycle");

    var configured = sqs.configure("lifecycle", Map.of("VisibilityTimeout", "45"));
    assertThat(configured.attributes()).containsEntry("VisibilityTimeout", "45");

    sqs.send("lifecycle", plain("one"));
    sqs.purge("lifecycle");
    assertThat(sqs.receive("lifecycle", 10, 0)).isEmpty();

    sqs.delete("lifecycle");
    assertThat(sqs.queues()).extracting(Queue::name).doesNotContain("lifecycle");
  }

  @Test
  void sendAndReceiveKeepUtf8AndAttributes() {
    sqs.create("utf8", Map.of());
    var binary = Base64.getEncoder().encodeToString(new byte[] {1, 2, 3});
    sqs.send(
        "utf8",
        new OutgoingMessage(
            "Olá 🚀",
            Map.of(
                "text", new MessageAttribute("String", "valor"),
                "count", new MessageAttribute("Number", "42"),
                "blob", new MessageAttribute("Binary", binary)),
            null,
            null,
            null));

    var received = sqs.receive("utf8", 1, 30);

    assertThat(received).hasSize(1);
    var message = received.get(0);
    assertThat(message.body()).isEqualTo("Olá 🚀");
    assertThat(message.messageAttributes())
        .containsEntry("text", new MessageAttribute("String", "valor"))
        .containsEntry("count", new MessageAttribute("Number", "42"))
        .containsEntry("blob", new MessageAttribute("Binary", binary));
    assertThat(message.attributes()).containsKey("ApproximateReceiveCount");
  }

  @Test
  void invalidBinaryAttributeIsRefused() {
    sqs.create("badbinary", Map.of());
    var bad = Map.of("blob", new MessageAttribute("Binary", "***"));

    assertThatThrownBy(() -> sqs.send("badbinary", new OutgoingMessage("x", bad, null, null, null)))
        .isInstanceOfSatisfying(StackEmuProblem.class, e -> assertThat(e.status()).isEqualTo(400));
  }

  @Test
  void fifoNeedsGroupIdAndKeepsOrder() {
    var queue = sqs.create("ordered.fifo", Map.of("ContentBasedDeduplication", "true"));
    assertThat(queue.fifo()).isTrue();

    assertThatThrownBy(() -> sqs.send("ordered.fifo", plain("no group")))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            e -> {
              assertThat(e.status()).isEqualTo(400);
              assertThat(e.getMessage()).isEqualTo("FIFO queues need a message group id");
            });

    for (var body : new String[] {"a", "b", "c"}) {
      sqs.send("ordered.fifo", new OutgoingMessage(body, null, "g", null, null));
    }
    var received = sqs.receive("ordered.fifo", 10, 30);
    assertThat(received).extracting(m -> m.body()).containsExactly("a", "b", "c");
  }

  @Test
  void peekLeavesMessagesVisible() {
    sqs.create("peek", Map.of());
    sqs.send("peek", plain("still here"));

    var first = sqs.receive("peek", 1, 0);
    var second = sqs.receive("peek", 1, 0);

    assertThat(first).hasSize(1);
    assertThat(second).hasSize(1);
    assertThat(second.get(0).messageId()).isEqualTo(first.get(0).messageId());
  }

  @Test
  void deleteMessageRemovesIt() {
    sqs.create("removal", Map.of());
    sqs.send("removal", plain("bye"));
    var message = sqs.receive("removal", 1, 0).get(0);

    sqs.deleteMessage("removal", message.receiptHandle());

    assertThat(sqs.receive("removal", 1, 0)).isEmpty();
    assertThat(sqs.queue("removal").messages()).isZero();
  }

  @Test
  void deadLetterTargetIsVisible() {
    var dlq = sqs.create("orders-dlq", Map.of());
    sqs.create("orders", Map.of());
    var arn = dlq.attributes().get("QueueArn");

    var configured =
        sqs.configure(
            "orders",
            Map.of(
                "RedrivePolicy",
                "{\"deadLetterTargetArn\": \"" + arn + "\", \"maxReceiveCount\": \"3\"}"));

    assertThat(configured.deadLetter()).isEqualTo(new DeadLetterTarget("orders-dlq", 3));
    assertThat(sqs.queue("orders").deadLetter()).isEqualTo(new DeadLetterTarget("orders-dlq", 3));
    assertThat(sqs.queue("orders-dlq").deadLetter()).isNull();
  }

  @Test
  void configureRefusesUnknownAttribute() {
    sqs.create("locked", Map.of());

    assertThatThrownBy(() -> sqs.configure("locked", Map.of("FifoQueue", "true")))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            e -> {
              assertThat(e.status()).isEqualTo(400);
              assertThat(e.getMessage()).isEqualTo("FifoQueue cannot be changed here");
            });
  }

  @Test
  void receiveValidatesRanges() {
    sqs.create("ranges", Map.of());

    assertThatThrownBy(() -> sqs.receive("ranges", 0, 30)).isInstanceOf(StackEmuProblem.class);
    assertThatThrownBy(() -> sqs.receive("ranges", 11, 30)).isInstanceOf(StackEmuProblem.class);
    assertThatThrownBy(() -> sqs.receive("ranges", 1, -1)).isInstanceOf(StackEmuProblem.class);
    assertThatThrownBy(() -> sqs.receive("ranges", 1, 43201)).isInstanceOf(StackEmuProblem.class);
  }
}
