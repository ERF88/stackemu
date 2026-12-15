package io.github.erf88.stackemu.core.orchestration;

import static io.github.erf88.stackemu.core.orchestration.Configs.project;
import static io.github.erf88.stackemu.core.orchestration.Configs.service;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.module.PortSpec;
import io.github.erf88.stackemu.core.testing.FakeModule;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class DesiredStateFactoryTest {
  private static DesiredStateFactory factory(String version, FakeModule... modules) {
    return new DesiredStateFactory(new ModuleRegistry(List.of(modules)), "127.0.0.1", version);
  }

  @Test
  void namesFollowTheProject() {
    var state =
        factory("1.0.0", new FakeModule("fake", 80, 18080))
            .from(project("shop", true, service("fake")));

    var request = state.services().getFirst().request();
    assertThat(state.network()).isEqualTo("stackemu-shop");
    assertThat(request.name()).isEqualTo("stackemu-shop-fake");
    assertThat(request.network()).isEqualTo("stackemu-shop");
    assertThat(request.alias()).isEqualTo("fake");
    assertThat(request.labels())
        .containsEntry(Labels.PROJECT, "shop")
        .containsEntry(Labels.SERVICE, "fake")
        .containsEntry(Labels.VERSION, "1.0.0")
        .containsKey(Labels.SPEC_HASH);
  }

  @Test
  void portOverrideMovesThePrimaryPort() {
    var state =
        factory("1.0.0", new FakeModule("fake", 80, 18080))
            .from(project("shop", true, service("fake", 19000)));

    var port = state.services().getFirst().request().ports().getFirst();
    assertThat(port.hostPort()).isEqualTo(19000);
    assertThat(port.hostIp()).isEqualTo("127.0.0.1");
    assertThat(port.containerPort()).isEqualTo(80);
  }

  @Test
  void duplicateHostPortsConflict() {
    var factory =
        factory("1.0.0", new FakeModule("alpha", 80, 18080), new FakeModule("beta", 80, 18080));

    assertThatThrownBy(() -> factory.from(project("shop", true, service("alpha"), service("beta"))))
        .isInstanceOfSatisfying(
            PortConflictException.class,
            e -> {
              assertThat(e.port()).isEqualTo(18080);
              assertThat(e.serviceIds()).containsExactlyInAnyOrder("alpha", "beta");
            })
        .hasMessageContaining("18080");
  }

  @Test
  void volumeOnlyWithPersistenceAndDataPath() {
    var factory = factory("1.0.0", FakeModule.withData("fake", 80, 18080));

    assertThat(factory.from(project("shop", true, service("fake"))).services().getFirst())
        .satisfies(
            s ->
                assertThat(s.request().volume())
                    .hasValue(new VolumeMount("stackemu-shop-fake", "/data")));
    assertThat(
            factory.from(project("shop", false, service("fake"))).services().getFirst().request())
        .satisfies(r -> assertThat(r.volume()).isEmpty());
  }

  @Test
  void hashIgnoresLabels() {
    var config = project("shop", true, service("fake"));
    var first = factory("1.0.0", new FakeModule("fake", 80, 18080)).from(config);
    var second = factory("2.0.0", new FakeModule("fake", 80, 18080)).from(config);

    assertThat(first.services().getFirst().specHash())
        .hasSize(12)
        .isEqualTo(second.services().getFirst().specHash());
  }

  @Test
  void hashChangesWithThePort() {
    var factory = factory("1.0.0", new FakeModule("fake", 80, 18080));

    assertThat(
            factory.from(project("shop", true, service("fake"))).services().getFirst().specHash())
        .isNotEqualTo(
            factory
                .from(project("shop", true, service("fake", 19000)))
                .services()
                .getFirst()
                .specHash());
  }

  @Test
  void envPlaceholderTakesTheBoundHostPort() {
    var module =
        FakeModule.withPorts(
            "fake",
            Map.of("ADV", "EXTERNAL://localhost:{hostPort:p}"),
            new PortSpec("p", 9092, 9092));
    var factory = factory("1.0.0", module);

    var moved = factory.from(project("shop", true, service("fake", 29092))).services().getFirst();
    var defaulted = factory.from(project("shop", true, service("fake"))).services().getFirst();

    assertThat(moved.request().env()).containsEntry("ADV", "EXTERNAL://localhost:29092");
    assertThat(defaulted.request().env()).containsEntry("ADV", "EXTERNAL://localhost:9092");
    assertThat(moved.specHash()).isNotEqualTo(defaulted.specHash());
  }

  @Test
  void unknownPlaceholderPortFails() {
    var module =
        FakeModule.withPorts(
            "fake", Map.of("ADV", "localhost:{hostPort:nope}"), new PortSpec("p", 9092, 9092));
    var factory = factory("1.0.0", module);

    assertThatThrownBy(() -> factory.from(project("shop", true, service("fake"))))
        .isInstanceOf(IllegalStateException.class)
        .hasMessage("env placeholder {hostPort:nope} names no port of fake");
  }

  @Test
  void unpublishedPortsGetNoHostBinding() {
    var module =
        FakeModule.withPorts(
            "rabbit",
            Map.of(),
            new PortSpec("amqp", 5672, 5672),
            PortSpec.unpublished("management", 15672));
    var other = new FakeModule("other", 15672, 15672);
    var factory = factory("1.0.0", module, other);

    var state = factory.from(project("shop", true, service("rabbit"), service("other")));

    assertThat(state.services().getFirst().request().ports())
        .singleElement()
        .satisfies(port -> assertThat(port.name()).isEqualTo("amqp"));
  }

  @Test
  void hostPortPlaceholderOfAnUnpublishedPortFails() {
    var module =
        FakeModule.withPorts(
            "rabbit",
            Map.of("X", "{hostPort:management}"),
            new PortSpec("amqp", 5672, 5672),
            PortSpec.unpublished("management", 15672));

    assertThatThrownBy(
            () -> factory("1.0.0", module).from(project("shop", true, service("rabbit"))))
        .isInstanceOf(IllegalStateException.class)
        .hasMessage("env placeholder {hostPort:management} names no port of rabbit");
  }

  @Test
  void specHashIsUnchangedForPublishedOnlyModules() {
    var state =
        factory("1.0.0", new FakeModule("fake", 80, 18080))
            .from(project("shop", true, service("fake")));

    assertThat(state.services().getFirst().specHash()).isEqualTo("6270547191d4");
  }
}
