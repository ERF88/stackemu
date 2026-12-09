package io.github.erf88.stackemu.services.kafka.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.kafka.TestKafka;
import io.github.erf88.stackemu.services.kafka.application.KafkaClients;
import io.github.erf88.stackemu.services.kafka.domain.NewTopic;
import io.github.erf88.stackemu.services.kafka.domain.TopicSummary;
import jakarta.ws.rs.core.UriBuilder;
import jakarta.ws.rs.core.UriInfo;
import java.lang.reflect.Proxy;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.kafka.KafkaContainer;

/** The status codes the topic endpoints answer, against a real Kafka. */
@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class TopicResourceIT {
  private static final String BASE = "http://localhost/api/v1/services/kafka/topics";
  private static final UriInfo URI =
      (UriInfo)
          Proxy.newProxyInstance(
              UriInfo.class.getClassLoader(),
              new Class<?>[] {UriInfo.class},
              (proxy, method, args) -> {
                if (method.getName().equals("getAbsolutePathBuilder")) {
                  return UriBuilder.fromUri(BASE);
                }
                throw new UnsupportedOperationException(method.getName());
              });

  private static KafkaContainer container;
  private static KafkaClients kafka;
  private static TopicResource topics;
  private static final KafkaProblems problems = new KafkaProblems();

  @BeforeAll
  static void start() {
    container = TestKafka.start();
    kafka = KafkaClients.connect(TestKafka.bootstrap(container));
    topics =
        new TopicResource(
            new CurrentKafka(null) {
              @Override
              public KafkaClients clients() {
                return kafka;
              }
            });
  }

  @AfterAll
  static void stop() {
    kafka.close();
    container.stop();
  }

  @Test
  void createAnswers201WithTheTopicsLocation() {
    var response = topics.create(new NewTopic("located", 2, null), URI);

    assertThat(response.getStatus()).isEqualTo(201);
    assertThat(response.getLocation()).hasToString(BASE + "/located");
    assertThat(response.getEntity()).isEqualTo(new TopicSummary("located", 2, 0));
  }

  @Test
  void deleteAnswers204() {
    topics.create(new NewTopic("doomed", 1, null), URI);

    assertThat(topics.delete("doomed").getStatus()).isEqualTo(204);
  }

  @Test
  void anUnknownTopicIs404() {
    assertThat(statusOf(catchThrowable(() -> topics.topic("missing")))).isEqualTo(404);
  }

  @Test
  void creatingAnExistingTopicIs409() {
    topics.create(new NewTopic("taken", 1, null), URI);

    assertThat(statusOf(catchThrowable(() -> topics.create(new NewTopic("taken", 1, null), URI))))
        .isEqualTo(409);
  }

  /** The status ProblemMapper answers for this error. */
  private static int statusOf(Throwable error) {
    return error instanceof StackEmuProblem problem
        ? problem.status()
        : problems.translate(error).orElseThrow(() -> new AssertionError(error)).status();
  }
}
