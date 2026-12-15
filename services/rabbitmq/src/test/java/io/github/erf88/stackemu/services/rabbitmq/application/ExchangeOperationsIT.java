package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.rabbitmq.TestRabbit;
import io.github.erf88.stackemu.services.rabbitmq.domain.BindingInfo;
import io.github.erf88.stackemu.services.rabbitmq.domain.ExchangeSummary;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewBinding;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewExchange;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewQueue;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.rabbitmq.RabbitMQContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class ExchangeOperationsIT {
  private static RabbitMQContainer container;
  private static ManagementClient management;

  @BeforeAll
  static void start() {
    container = TestRabbit.start();
    management =
        ManagementClient.connect(
            TestRabbit.management(container), RabbitModule.USER, RabbitModule.PASSWORD);
  }

  @AfterAll
  static void stop() {
    management.close();
    container.stop();
  }

  @BeforeEach
  void clean() {
    for (var queue : QueueOperations.list(management)) {
      QueueOperations.delete(management, queue.name());
    }
    for (var exchange : ExchangeOperations.list(management)) {
      if (!exchange.name().startsWith("amq.")) {
        ExchangeOperations.delete(management, exchange.name());
      }
    }
  }

  @Test
  void listsWithoutInternalExchangesAndNamesTheDefault() {
    ExchangeOperations.create(management, new NewExchange("orders", "topic", null));

    var names = ExchangeOperations.list(management);

    assertThat(names)
        .contains(
            new ExchangeSummary("amq.default", "direct", true),
            new ExchangeSummary("orders", "topic", true),
            new ExchangeSummary("amq.topic", "topic", true));
    assertThat(names).extracting(ExchangeSummary::name).doesNotContain("amq.rabbitmq.trace", "");
    assertThat(names).isSortedAccordingTo(java.util.Comparator.comparing(ExchangeSummary::name));
    assertThat(ExchangeOperations.get(management, "amq.default").summary().name())
        .isEqualTo("amq.default");
  }

  @Test
  void createReadAndDeleteWithConflict() {
    var created = ExchangeOperations.create(management, new NewExchange("events", "fanout", false));

    assertThat(created.summary()).isEqualTo(new ExchangeSummary("events", "fanout", false));
    assertThat(created.publishInRate()).isZero();
    assertThatThrownBy(
            () -> ExchangeOperations.create(management, new NewExchange("events", "fanout", false)))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.kind()).isEqualTo("conflict");
              assertThat(problem.getMessage()).isEqualTo("Exchange events already exists");
            });
    ExchangeOperations.delete(management, "events");
    assertThatThrownBy(() -> ExchangeOperations.get(management, "events"))
        .isInstanceOfSatisfying(
            ManagementException.class, e -> assertThat(e.status()).isEqualTo(404));
  }

  @Test
  void bindAndUnbindByPropertiesKey() {
    ExchangeOperations.create(management, new NewExchange("orders", "topic", null));
    QueueOperations.create(management, new NewQueue("billing", null, null));

    var first = ExchangeOperations.bind(management, new NewBinding("orders", "billing", "a.*"));
    var second = ExchangeOperations.bind(management, new NewBinding("orders", "billing", "b.#"));
    var bare = ExchangeOperations.bind(management, new NewBinding("orders", "billing", null));

    assertThat(first).isEqualTo(new BindingInfo("orders", "billing", "a.*", first.propertiesKey()));
    assertThat(bare.propertiesKey()).isEqualTo("~");
    assertThat(ExchangeOperations.get(management, "orders").bindings())
        .containsExactlyInAnyOrder(first, second, bare);

    ExchangeOperations.unbind(management, "orders", "billing", first.propertiesKey());

    assertThat(ExchangeOperations.get(management, "orders").bindings())
        .containsExactlyInAnyOrder(second, bare);
  }

  @Test
  void reservedNamesAreRefused() {
    assertThatThrownBy(
            () -> ExchangeOperations.create(management, new NewExchange("amq.mine", null, null)))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.kind()).isEqualTo("invalid-request");
              assertThat(problem.status()).isEqualTo(400);
            });
    assertThatThrownBy(() -> ExchangeOperations.delete(management, "amq.topic"))
        .isInstanceOfSatisfying(
            StackEmuProblem.class, problem -> assertThat(problem.status()).isEqualTo(400));
    assertThatThrownBy(() -> ExchangeOperations.delete(management, "amq.default"))
        .isInstanceOfSatisfying(
            StackEmuProblem.class, problem -> assertThat(problem.status()).isEqualTo(400));
  }

  @Test
  void theDefaultExchangeCannotBeBound() {
    QueueOperations.create(management, new NewQueue("billing", null, null));

    assertThatThrownBy(
            () ->
                ExchangeOperations.bind(management, new NewBinding("amq.default", "billing", "k")))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.status()).isEqualTo(400);
              assertThat(problem.getMessage()).isEqualTo("The default exchange cannot be bound");
            });
  }
}
