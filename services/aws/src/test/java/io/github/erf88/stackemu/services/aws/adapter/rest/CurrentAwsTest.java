package io.github.erf88.stackemu.services.aws.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.orchestration.Failure;
import io.github.erf88.stackemu.core.orchestration.FailureCause;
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
    assertThat(CurrentAws.notReadyDetail(Optional.empty()))
        .isEqualTo("AWS is not declared in stackemu.yaml");
    assertThat(CurrentAws.notReadyDetail(aws(ServiceStatus.STARTING, null)))
        .isEqualTo("AWS is starting");
    assertThat(
            CurrentAws.notReadyDetail(
                aws(
                    ServiceStatus.FAILED,
                    new Failure(FailureCause.PORT_IN_USE, "host port 4566 is already in use"))))
        .isEqualTo("AWS failed: host port 4566 is already in use");
    assertThat(CurrentAws.notReadyDetail(aws(ServiceStatus.STOPPED, null)))
        .isEqualTo("AWS is stopped");
  }
}
