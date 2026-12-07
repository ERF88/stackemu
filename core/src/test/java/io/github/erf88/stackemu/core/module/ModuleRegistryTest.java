package io.github.erf88.stackemu.core.module;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.testing.FakeModule;
import java.util.List;
import org.junit.jupiter.api.Test;

class ModuleRegistryTest {
  @Test
  void rejectsDuplicateIds() {
    assertThatThrownBy(
            () ->
                new ModuleRegistry(
                    List.of(
                        new FakeModule("kafka", 80, 18080), new FakeModule("kafka", 80, 18081))))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("kafka");
  }

  @Test
  void rejectsInvalidIds() {
    assertThatThrownBy(() -> new ModuleRegistry(List.of(new FakeModule("Kafka_1", 80, 18080))))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("Kafka_1");
  }

  @Test
  void rejectsModulesWithoutPorts() {
    assertThatThrownBy(() -> new ModuleRegistry(List.of(FakeModule.withoutPorts("bare"))))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("bare");
  }

  @Test
  void findsById() {
    var registry = new ModuleRegistry(List.of(new FakeModule("fake", 80, 18080)));

    assertThat(registry.find("fake")).isPresent();
    assertThat(registry.find("nope")).isEmpty();
  }

  @Test
  void listsModulesSortedById() {
    var registry =
        new ModuleRegistry(
            List.of(new FakeModule("zeta", 80, 18080), new FakeModule("alpha", 80, 18081)));

    assertThat(registry.all())
        .extracting(m -> m.descriptor().id())
        .containsExactly("alpha", "zeta");
  }
}
