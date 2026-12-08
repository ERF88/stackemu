package io.github.erf88.stackemu.runtime.docker;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class DockerMessagesTest {
  @Test
  void recognisesPortInUseOnLinux() {
    assertThat(
            DockerMessages.isPortInUse(
                "driver failed programming external connectivity: Bind for 127.0.0.1:4566"
                    + " failed: port is already allocated"))
        .isTrue();
    assertThat(
            DockerMessages.isPortInUse("listen tcp4 127.0.0.1:4566: bind: address already in use"))
        .isTrue();
  }

  @Test
  void recognisesPortInUseOnDockerDesktopForWindows() {
    assertThat(
            DockerMessages.isPortInUse(
                "Ports are not available: exposing port TCP 127.0.0.1:4566 -> 0.0.0.0:0: listen"
                    + " tcp 127.0.0.1:4566: bind: Only one usage of each socket address"
                    + " (protocol/network address/port) is normally permitted."))
        .isTrue();
    assertThat(
            DockerMessages.isPortInUse(
                "ports are not available: exposing port TCP 127.0.0.1:50000: bind: An attempt was"
                    + " made to access a socket in a way forbidden by its access permissions."))
        .isTrue();
  }

  @Test
  void otherErrorsAreNotPortInUse() {
    assertThat(DockerMessages.isPortInUse("Conflict. The container name is already in use"))
        .isFalse();
  }

  @Test
  void imageWithoutTagPullsLatestNotEveryTag() {
    assertThat(DockerMessages.pullReference("localstack/localstack"))
        .isEqualTo("localstack/localstack:latest");
    assertThat(DockerMessages.pullReference("localhost:5000/team/aws"))
        .isEqualTo("localhost:5000/team/aws:latest");
  }

  @Test
  void taggedOrDigestImagesAreUnchanged() {
    assertThat(DockerMessages.pullReference("ministackorg/ministack:1.2.3"))
        .isEqualTo("ministackorg/ministack:1.2.3");
    assertThat(DockerMessages.pullReference("localhost:5000/aws:2"))
        .isEqualTo("localhost:5000/aws:2");
    assertThat(DockerMessages.pullReference("alpine@sha256:abc")).isEqualTo("alpine@sha256:abc");
  }
}
