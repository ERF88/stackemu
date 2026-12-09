package io.github.erf88.stackemu.services.aws.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.orchestration.Failure;
import io.github.erf88.stackemu.core.orchestration.FailureCause;
import io.github.erf88.stackemu.core.orchestration.NotReady;
import io.github.erf88.stackemu.core.orchestration.ServiceState;
import io.github.erf88.stackemu.core.orchestration.ServiceStatus;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class CurrentAwsTest {
  private static Optional<ServiceState> aws(ServiceStatus status, Failure failure) {
    return Optional.of(
        new ServiceState("aws", status, Optional.ofNullable(failure), "ministack", List.of()));
  }

  @Test
  void notReadyDetailNamesTheCause() {
    assertThat(NotReady.problem("AWS", Optional.empty()))
        .hasMessage("AWS is not declared in stackemu.yaml");
    assertThat(NotReady.problem("AWS", aws(ServiceStatus.STARTING, null)))
        .hasMessage("AWS is starting");
    assertThat(
            NotReady.problem(
                "AWS",
                aws(
                    ServiceStatus.FAILED,
                    new Failure(FailureCause.PORT_IN_USE, "host port 4566 is already in use"))))
        .hasMessage("AWS failed: host port 4566 is already in use");
    assertThat(NotReady.problem("AWS", aws(ServiceStatus.STOPPED, null)))
        .hasMessage("AWS is stopped");
  }
}
