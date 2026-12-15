package io.github.erf88.stackemu.services.rabbitmq.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PeekRequestTest {
  @Test
  void readsTenMessagesWhenTheCountIsLeftOut() {
    assertThat(new PeekRequest(null).count()).isEqualTo(10);
    assertThat(new PeekRequest(3).count()).isEqualTo(3);
  }
}
