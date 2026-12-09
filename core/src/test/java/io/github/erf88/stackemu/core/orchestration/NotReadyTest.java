package io.github.erf88.stackemu.core.orchestration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class NotReadyTest {
  private static Optional<ServiceState> kafka(ServiceStatus status, Failure failure) {
    return Optional.of(
        new ServiceState("kafka", status, Optional.ofNullable(failure), "kafka", List.of()));
  }

  @Test
  void isA409ServiceNotReady() {
    var problem = NotReady.problem("Kafka", Optional.empty());

    assertThat(problem.kind()).isEqualTo("service-not-ready");
    assertThat(problem.status()).isEqualTo(409);
  }

  @Test
  void detailNamesTheCause() {
    assertThat(NotReady.problem("Kafka", Optional.empty()))
        .hasMessage("Kafka is not declared in stackemu.yaml");
    assertThat(NotReady.problem("Kafka", kafka(ServiceStatus.STARTING, null)))
        .hasMessage("Kafka is starting");
    assertThat(
            NotReady.problem(
                "Kafka",
                kafka(
                    ServiceStatus.FAILED,
                    new Failure(FailureCause.PORT_IN_USE, "host port 9092 is already in use"))))
        .hasMessage("Kafka failed: host port 9092 is already in use");
    assertThat(NotReady.problem("Kafka", kafka(ServiceStatus.FAILED, null)))
        .hasMessage("Kafka failed: see the overview");
    assertThat(NotReady.problem("Kafka", kafka(ServiceStatus.STOPPED, null)))
        .hasMessage("Kafka is stopped");
    assertThat(NotReady.problem("Kafka", kafka(ServiceStatus.READY, null)))
        .hasMessage("Kafka is not ready yet");
  }
}
