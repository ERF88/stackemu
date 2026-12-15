package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.rabbitmq.client.Connection;
import com.rabbitmq.client.ConnectionFactory;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.rabbitmq.TestRabbit;
import io.github.erf88.stackemu.services.rabbitmq.domain.BindingInfo;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewBinding;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewExchange;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewQueue;
import io.github.erf88.stackemu.services.rabbitmq.domain.QueueSummary;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.rabbitmq.RabbitMQContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class QueueOperationsIT {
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

  @Test
  void listsQueuesWithCountsAndConsumers() throws Exception {
    try (var channel = amqp.createChannel()) {
      channel.queueDeclare("work", true, false, false, null);
      for (var i = 0; i < 3; i++) {
        channel.basicPublish("", "work", null, "m".getBytes(StandardCharsets.UTF_8));
      }
      // takes one message and never acknowledges it
      channel.basicQos(1);
      channel.basicConsume("work", false, (tag, delivery) -> {}, tag -> {});

      await(
          () -> {
            var work = find("work");
            return work != null && work.ready() == 2 && work.unacknowledged() == 1;
          });
      var work = find("work");
      assertThat(work.consumers()).isEqualTo(1);
      assertThat(work.type()).isEqualTo("classic");
      assertThat(work.durable()).isTrue();
    }
  }

  @Test
  void createReadDeleteAndPurge() throws Exception {
    var created = QueueOperations.create(management, new NewQueue("jobs", null, null));

    assertThat(created.summary())
        .isEqualTo(new QueueSummary("jobs", "classic", true, 0, 0, 0, 0, 0));
    assertThatThrownBy(() -> QueueOperations.create(management, new NewQueue("jobs", null, null)))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.kind()).isEqualTo("conflict");
              assertThat(problem.status()).isEqualTo(409);
              assertThat(problem.getMessage()).isEqualTo("Queue jobs already exists");
            });

    try (var channel = amqp.createChannel()) {
      for (var i = 0; i < 2; i++) {
        channel.basicPublish("", "jobs", null, "m".getBytes(StandardCharsets.UTF_8));
      }
    }
    await(() -> QueueOperations.get(management, "jobs").summary().ready() == 2);

    QueueOperations.purge(management, "jobs");
    await(() -> QueueOperations.get(management, "jobs").summary().ready() == 0);

    QueueOperations.delete(management, "jobs");
    assertThatThrownBy(() -> QueueOperations.get(management, "jobs"))
        .isInstanceOf(ManagementException.class)
        .extracting(e -> ((ManagementException) e).status())
        .isEqualTo(404);
  }

  @Test
  void quorumQueuesAreCreatedAsQuorum() {
    var created = QueueOperations.create(management, new NewQueue("safe", "quorum", null));

    assertThat(created.summary().type()).isEqualTo("quorum");
    assertThat(created.arguments()).containsEntry("x-queue-type", "quorum");
  }

  @Test
  void aQueueDetailsListsItsBindingsButNotTheImplicitOne() {
    ExchangeOperations.create(management, new NewExchange("orders", "topic", null));
    QueueOperations.create(management, new NewQueue("billing", null, null));
    ExchangeOperations.bind(management, new NewBinding("orders", "billing", "order.#"));

    assertThat(QueueOperations.get(management, "billing").bindings())
        .extracting(BindingInfo::exchange, BindingInfo::queue, BindingInfo::routingKey)
        .containsExactly(org.assertj.core.groups.Tuple.tuple("orders", "billing", "order.#"));
  }

  @Test
  void oddNamesRoundTrip() throws Exception {
    for (var name : List.of("orders/eu", "pedidos ção #1", "100%*")) {
      // one made by the developer's application, one through StackEmu
      try (var channel = amqp.createChannel()) {
        channel.queueDeclare(name + ".app", true, false, false, null);
      }
      for (var queue : List.of(name + ".app", name)) {
        if (!queue.equals(name + ".app")) {
          QueueOperations.create(management, new NewQueue(queue, null, null));
        }
        ExchangeOperations.create(management, new NewExchange("x " + queue, "direct", null));

        assertThat(QueueOperations.list(management)).extracting(QueueSummary::name).contains(queue);
        ExchangeOperations.bind(management, new NewBinding("x " + queue, queue, "k/1 #"));
        var details = QueueOperations.get(management, queue);
        assertThat(details.bindings())
            .extracting(BindingInfo::exchange, BindingInfo::routingKey)
            .containsExactly(org.assertj.core.groups.Tuple.tuple("x " + queue, "k/1 #"));

        try (var channel = amqp.createChannel()) {
          channel.basicPublish("", queue, null, "m".getBytes(StandardCharsets.UTF_8));
        }
        await(() -> QueueOperations.get(management, queue).summary().ready() == 1);
        QueueOperations.purge(management, queue);
        await(() -> QueueOperations.get(management, queue).summary().ready() == 0);

        ExchangeOperations.unbind(
            management, "x " + queue, queue, details.bindings().get(0).propertiesKey());
        assertThat(QueueOperations.get(management, queue).bindings()).isEmpty();
        QueueOperations.delete(management, queue);
        ExchangeOperations.delete(management, "x " + queue);
        assertThat(QueueOperations.list(management))
            .extracting(QueueSummary::name)
            .doesNotContain(queue);
      }
    }
  }

  @Test
  void reservedNamesAreRefused() {
    assertThatThrownBy(
            () -> QueueOperations.create(management, new NewQueue("amq.mine", null, null)))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.kind()).isEqualTo("invalid-request");
              assertThat(problem.getMessage())
                  .isEqualTo("Names starting with amq. are reserved by RabbitMQ");
            });
  }

  private static QueueSummary find(String name) {
    return QueueOperations.list(management).stream()
        .filter(queue -> queue.name().equals(name))
        .findFirst()
        .orElse(null);
  }

  // RabbitMQ refreshes queue statistics every 5 seconds.
  private static void await(BooleanSupplier condition) throws InterruptedException {
    var deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
    while (!condition.getAsBoolean()) {
      if (System.nanoTime() > deadline) throw new AssertionError("condition not met in time");
      Thread.sleep(250);
    }
  }
}
