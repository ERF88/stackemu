package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class AwsProvisionerTest {
  @Test
  void reasonFallsBackToTheExceptionClassWhenThereIsNoMessage() {
    assertThat(AwsProvisioner.reason(new IllegalStateException("queue q does not exist")))
        .isEqualTo("queue q does not exist");
    assertThat(AwsProvisioner.reason(new NullPointerException())).isEqualTo("NullPointerException");
  }
}
