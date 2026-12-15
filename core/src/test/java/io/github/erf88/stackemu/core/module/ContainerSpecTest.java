package io.github.erf88.stackemu.core.module;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ContainerSpecTest {
  private static ContainerSpec spec(PortSpec... ports) {
    return new ContainerSpec("img", List.of(ports), Map.of(), List.of(), Optional.empty());
  }

  @Test
  void primaryPortMustBePublished() {
    assertThatThrownBy(() -> spec(PortSpec.unpublished("management", 15672)))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("the primary port of a service must be published");
  }

  @Test
  void laterPortsMayBeUnpublished() {
    var unpublished = PortSpec.unpublished("management", 15672);

    assertThat(spec(new PortSpec("amqp", 5672, 5672), unpublished).ports()).hasSize(2);
    assertThat(unpublished.published()).isFalse();
    assertThat(unpublished.networkPort()).isEqualTo(15672);
    assertThat(new PortSpec("amqp", 5672, 5672).published()).isTrue();
  }
}
