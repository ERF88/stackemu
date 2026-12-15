package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.rabbitmq.client.AMQP;
import com.rabbitmq.client.Connection;
import com.rabbitmq.client.ConnectionFactory;
import io.github.erf88.stackemu.services.rabbitmq.TestRabbit;
import io.github.erf88.stackemu.services.rabbitmq.domain.Content;
import io.github.erf88.stackemu.services.rabbitmq.domain.MessageProperties;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewBinding;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewExchange;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewQueue;
import io.github.erf88.stackemu.services.rabbitmq.domain.OutgoingMessage;
import io.github.erf88.stackemu.services.rabbitmq.domain.PeekedMessage;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.rabbitmq.RabbitMQContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class MessagesIT {
  private static RabbitMQContainer container;
  private static ManagementClient management;
  private static Connection amqp;

  @BeforeAll
  static void start() throws Exception {
    container = TestRabbit.start();
    management =
        ManagementClient.connect(
            TestRabbit.management(container), RabbitModule.USER, RabbitModule.PASSWORD);
    var factory = new ConnectionFactory();
    factory.setHost(container.getHost());
    factory.setPort(container.getAmqpPort());
    amqp = factory.newConnection();
  }

  @AfterAll
  static void stop() throws Exception {
    amqp.close();
    management.close();
    container.stop();
  }

  @BeforeEach
  void clean() {
    for (var queue : QueueOperations.list(management)) {
      QueueOperations.delete(management, queue.name());
    }
  }

  private static OutgoingMessage text(String routingKey, String payload) {
    return new OutgoingMessage(routingKey, payload, null, null);
  }

  @Test
  void publishReportsWhetherAnyQueueGotIt() {
    QueueOperations.create(management, new NewQueue("jobs", null, null));
    ExchangeOperations.create(management, new NewExchange("work", "direct", null));
    ExchangeOperations.bind(management, new NewBinding("work", "jobs", "run"));

    assertThat(Messages.publish(management, "work", text("run", "x")).routed()).isTrue();
    assertThat(Messages.publish(management, "work", text("other", "x")).routed()).isFalse();
    // the default exchange routes by queue name
    assertThat(Messages.publish(management, "amq.default", text("jobs", "y")).routed()).isTrue();
    assertThat(Messages.publish(management, "amq.default", text("nowhere", "y")).routed())
        .isFalse();
  }

  @Test
  void publishingToAMissingExchangeIsNotFound() {
    assertThatThrownBy(() -> Messages.publish(management, "ghost", text("k", "x")))
        .isInstanceOf(ManagementException.class)
        .extracting(e -> ((ManagementException) e).status())
        .isEqualTo(404);
  }

  @Test
  void peekLeavesEveryMessageInTheQueue() throws Exception {
    QueueOperations.create(management, new NewQueue("jobs", null, null));
    for (var n : List.of("one", "two", "three")) {
      Messages.publish(management, "amq.default", text("jobs", n));
    }
    await(() -> QueueOperations.get(management, "jobs").summary().ready() == 3);

    var first = Messages.peek(management, "jobs", 2);

    assertThat(first).extracting(m -> m.payload().text()).containsExactly("one", "two");
    assertThat(first).extracting(PeekedMessage::redelivered).containsOnly(false);
    await(() -> QueueOperations.get(management, "jobs").summary().ready() == 3);
    assertThat(QueueOperations.get(management, "jobs").summary().unacknowledged()).isZero();

    var second = Messages.peek(management, "jobs", 3);

    assertThat(second).hasSize(3);
    assertThat(second).extracting(PeekedMessage::redelivered).startsWith(true, true);
    assertThat(second)
        .extracting(m -> m.payload().text())
        .containsExactlyInAnyOrder("one", "two", "three");
    assertThat(QueueOperations.get(management, "jobs").summary().ready()).isEqualTo(3);
  }

  @Test
  void binaryLargeAndBarePayloadsSurvive() throws Exception {
    QueueOperations.create(management, new NewQueue("raw", null, null));
    var large = "a".repeat(60_000);
    try (var channel = amqp.createChannel()) {
      channel.basicPublish("", "raw", new AMQP.BasicProperties(), new byte[] {(byte) 0xFF, 0x00});
      channel.basicPublish("", "raw", null, large.getBytes(StandardCharsets.UTF_8));
      channel.basicPublish("", "raw", null, "bare".getBytes(StandardCharsets.UTF_8));
    }
    await(() -> QueueOperations.get(management, "raw").summary().ready() == 3);

    var messages = Messages.peek(management, "raw", 3);

    assertThat(messages).hasSize(3);
    var binary = messages.get(0);
    assertThat(binary.payload()).isEqualTo(new Content("/wA=", true));
    assertThat(binary.payloadBytes()).isEqualTo(2);
    var big = messages.get(1);
    assertThat(big.truncated()).isTrue();
    assertThat(big.payloadBytes()).isEqualTo(60_000);
    assertThat(big.payload().base64()).isFalse();
    assertThat(big.payload().text()).hasSize(50_000);
    var bare = messages.get(2);
    assertThat(bare.payload()).isEqualTo(new Content("bare", false));
    assertThat(bare.truncated()).isFalse();
    assertThat(bare.headers()).isEmpty();
    assertThat(bare.properties()).isEmpty();
    assertThat(bare.exchange()).isEqualTo("amq.default");
  }

  @Test
  void headersAndPropertiesArriveAsPublished() throws Exception {
    QueueOperations.create(management, new NewQueue("props", null, null));
    var properties =
        new MessageProperties(
            "application/json", "corr-1", "msg-1", "replies", true, "60000", 5, "order", "shop");

    Messages.publish(
        management,
        "amq.default",
        new OutgoingMessage("props", "{\"a\":1}", Map.of("x-a", "1", "x-b", "two"), properties));

    try (var channel = amqp.createChannel()) {
      await(() -> QueueOperations.get(management, "props").summary().ready() == 1);
      var got = channel.basicGet("props", true);
      assertThat(new String(got.getBody(), StandardCharsets.UTF_8)).isEqualTo("{\"a\":1}");
      var p = got.getProps();
      assertThat(p.getContentType()).isEqualTo("application/json");
      assertThat(p.getCorrelationId()).isEqualTo("corr-1");
      assertThat(p.getMessageId()).isEqualTo("msg-1");
      assertThat(p.getReplyTo()).isEqualTo("replies");
      assertThat(p.getDeliveryMode()).isEqualTo(2);
      assertThat(p.getExpiration()).isEqualTo("60000");
      assertThat(p.getPriority()).isEqualTo(5);
      assertThat(p.getType()).isEqualTo("order");
      assertThat(p.getAppId()).isEqualTo("shop");
      assertThat(p.getHeaders()).hasSize(2);
      assertThat(p.getHeaders().get("x-a").toString()).isEqualTo("1");
      assertThat(p.getHeaders().get("x-b").toString()).isEqualTo("two");
    }
  }

  @Test
  void peekingAQuorumQueueNeverDropsAMessage() throws Exception {
    QueueOperations.create(management, new NewQueue("audit", "quorum", null));
    Messages.publish(management, "amq.default", text("audit", "only"));
    await(() -> QueueOperations.get(management, "audit").summary().ready() == 1);

    // well past the quorum queue's default delivery limit of 20
    for (var read = 1; read <= 60; read++) {
      assertThat(Messages.peek(management, "audit", 1)).hasSize(1);
    }

    var last = Messages.peek(management, "audit", 1);
    assertThat(last).hasSize(1);
    assertThat(last.get(0).redelivered()).isTrue();
    // the header counts the earlier reads; they are acquisitions, never as failed deliveries
    assertThat(last.get(0).headers()).containsEntry("x-acquired-count", 60);
    assertThat(last.get(0).headers()).doesNotContainKey("x-delivery-count");

    // requeueing keeps the order: the oldest message stays first
    Messages.publish(management, "amq.default", text("audit", "second"));
    await(() -> QueueOperations.get(management, "audit").summary().ready() == 2);
    for (var read = 0; read < 3; read++) {
      assertThat(Messages.peek(management, "audit", 2))
          .extracting(m -> m.payload().text())
          .containsExactly("only", "second");
    }
  }

  @Test
  void peekOfAMissingQueueIsNotFound() {
    assertThatThrownBy(() -> Messages.peek(management, "ghost", 1))
        .isInstanceOf(ManagementException.class)
        .extracting(e -> ((ManagementException) e).status())
        .isEqualTo(404);
  }

  private static void await(BooleanSupplier condition) throws InterruptedException {
    var deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
    while (!condition.getAsBoolean()) {
      if (System.nanoTime() > deadline) throw new AssertionError("Timed out waiting");
      Thread.sleep(250);
    }
  }
}
