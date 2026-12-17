package io.github.erf88.stackemu.core.orchestration;

import static io.github.erf88.stackemu.core.orchestration.Configs.project;
import static io.github.erf88.stackemu.core.orchestration.Configs.service;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.config.ProjectConfig;
import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.module.PortSpec;
import io.github.erf88.stackemu.core.module.ServiceModule;
import io.github.erf88.stackemu.core.testing.FakeContainerRuntime;
import io.github.erf88.stackemu.core.testing.FakeHealthProbe;
import io.github.erf88.stackemu.core.testing.FakeModule;
import io.github.erf88.stackemu.core.testing.RecordingEventSink;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class OrchestratorTest {
  private final FakeContainerRuntime runtime =
      new FakeContainerRuntime().withImage(FakeModule.IMAGE);
  private final FakeHealthProbe probe = new FakeHealthProbe();
  private final RecordingEventSink events = new RecordingEventSink();
  private final FakeModule alpha = new FakeModule("alpha", 80, 18080);
  private final FakeModule beta = new FakeModule("beta", 80, 18081);

  private static OrchestratorSettings settings(boolean keepServices, Duration shutdownTimeout) {
    return new OrchestratorSettings(
        keepServices, Duration.ofSeconds(1), Duration.ofMillis(5), shutdownTimeout);
  }

  private Orchestrator orchestrator(boolean keepServices, ServiceModule... modules) {
    return orchestrator(settings(keepServices, Duration.ofSeconds(1)), modules);
  }

  private Orchestrator orchestrator(OrchestratorSettings settings, ServiceModule... modules) {
    var factory =
        new DesiredStateFactory(new ModuleRegistry(List.of(modules)), "127.0.0.1", "1.0.0");
    return new Orchestrator(runtime, probe, factory, events, Clock.systemUTC(), settings);
  }

  private static void await(Orchestrator orchestrator, ProjectConfig config) throws Exception {
    orchestrator.apply(config).get(10, TimeUnit.SECONDS);
  }

  private static ServiceState state(Orchestrator orchestrator, String id) {
    return orchestrator.states().stream()
        .filter(s -> s.serviceId().equals(id))
        .findFirst()
        .orElseThrow();
  }

  private List<ServiceStatus> statusesOf(String id) {
    return events.events().stream()
        .filter(PlatformEvent.ServiceStateChanged.class::isInstance)
        .map(e -> ((PlatformEvent.ServiceStateChanged) e).state())
        .filter(s -> s.serviceId().equals(id))
        .map(ServiceState::status)
        .toList();
  }

  @Test
  void provisionerReceivesTheProjectDirectory() throws Exception {
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(alpha.provisionedIn()).containsExactly(Configs.DIRECTORY);
  }

  @Test
  void startsDeclaredServiceAndBecomesReady() throws Exception {
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(statusesOf("alpha")).containsExactly(ServiceStatus.STARTING, ServiceStatus.READY);
    assertThat(alpha.provisioned()).hasSize(1);
    assertThat(state(orchestrator, "alpha").connections())
        .singleElement()
        .satisfies(c -> assertThat(c.value()).isEqualTo("http://localhost:18080"));
  }

  @Test
  void applyReportsDockerUnavailable() throws Exception {
    runtime.unavailable("permission denied on /var/run/docker.sock");
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(orchestrator.runtimeProblem())
        .hasValueSatisfying(d -> assertThat(d).contains("docker.sock"));
    assertThat(state(orchestrator, "alpha").status()).isEqualTo(ServiceStatus.FAILED);
    assertThat(state(orchestrator, "alpha").failure())
        .hasValueSatisfying(f -> assertThat(f.cause()).isEqualTo(FailureCause.DOCKER_UNAVAILABLE));
  }

  @Test
  void runtimeProblemClearsWhenDockerComesBack() throws Exception {
    runtime.unavailable("down");
    var orchestrator = orchestrator(false, alpha);
    await(orchestrator, project("shop", true, service("alpha")));

    runtime.available();
    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(orchestrator.runtimeProblem()).isEmpty();
    assertThat(state(orchestrator, "alpha").status()).isEqualTo(ServiceStatus.READY);
  }

  @Test
  void missingImageWithoutNetworkFails() throws Exception {
    var offline = new FakeContainerRuntime().withUnavailableImage(FakeModule.IMAGE);
    var orchestrator =
        new Orchestrator(
            offline,
            probe,
            new DesiredStateFactory(new ModuleRegistry(List.of(alpha)), "127.0.0.1", "1.0.0"),
            events,
            Clock.systemUTC(),
            settings(false, Duration.ofSeconds(1)));

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(offline.calls()).noneMatch(call -> call.startsWith("create"));
    assertThat(state(orchestrator, "alpha").failure())
        .hasValueSatisfying(
            f -> {
              assertThat(f.cause()).isEqualTo(FailureCause.IMAGE_UNAVAILABLE);
              assertThat(f.detail()).contains(FakeModule.IMAGE);
            });
  }

  @Test
  void pullsMissingImagesAndReportsProgress() throws Exception {
    var fresh = new FakeContainerRuntime();
    var orchestrator =
        new Orchestrator(
            fresh,
            probe,
            new DesiredStateFactory(new ModuleRegistry(List.of(alpha)), "127.0.0.1", "1.0.0"),
            events,
            Clock.systemUTC(),
            settings(false, Duration.ofSeconds(1)));

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(fresh.calls()).contains("pull " + FakeModule.IMAGE);
    assertThat(events.events())
        .filteredOn(PlatformEvent.ImagePullProgress.class::isInstance)
        .extracting(e -> ((PlatformEvent.ImagePullProgress) e).percent())
        .contains(100);
  }

  @Test
  void portInUseFailsOnlyThatService() throws Exception {
    runtime.withBusyPort(18080);
    var orchestrator = orchestrator(false, alpha, beta);

    await(orchestrator, project("shop", true, service("alpha"), service("beta")));

    assertThat(state(orchestrator, "alpha").failure())
        .hasValueSatisfying(
            f -> {
              assertThat(f.cause()).isEqualTo(FailureCause.PORT_IN_USE);
              assertThat(f.detail()).contains("18080").contains("port:");
            });
    assertThat(state(orchestrator, "beta").status()).isEqualTo(ServiceStatus.READY);
  }

  @Test
  void unexpectedDockerErrorFailsOnlyThatService() throws Exception {
    runtime.failingCreate(
        "stackemu-shop-alpha", new IllegalStateException("Conflict. The container name is in use"));
    var orchestrator = orchestrator(false, alpha, beta);

    await(orchestrator, project("shop", true, service("alpha"), service("beta")));

    assertThat(state(orchestrator, "alpha").failure())
        .hasValueSatisfying(
            f -> {
              assertThat(f.cause()).isEqualTo(FailureCause.RUNTIME_ERROR);
              assertThat(f.detail()).contains("container name is in use");
            });
    assertThat(state(orchestrator, "beta").status()).isEqualTo(ServiceStatus.READY);
  }

  @Test
  void networkErrorFailsEveryDeclaredService() throws Exception {
    runtime.failingNetwork(new IllegalStateException("network create refused"));
    var orchestrator = orchestrator(false, alpha, beta);

    await(orchestrator, project("shop", true, service("alpha"), service("beta")));

    for (var id : List.of("alpha", "beta"))
      assertThat(state(orchestrator, id).failure())
          .hasValueSatisfying(
              f -> {
                assertThat(f.cause()).isEqualTo(FailureCause.RUNTIME_ERROR);
                assertThat(f.detail()).contains("network create refused");
              });
  }

  @Test
  void portConflictFailsBeforeTouchingDocker() throws Exception {
    var twin = new FakeModule("twin", 80, 18080);
    var orchestrator = orchestrator(false, alpha, twin);

    await(orchestrator, project("shop", true, service("alpha"), service("twin")));

    assertThat(runtime.calls()).noneMatch(call -> call.startsWith("create"));
    assertThat(orchestrator.states())
        .extracting(s -> s.failure().orElseThrow().cause())
        .containsOnly(FailureCause.PORT_CONFLICT);
  }

  @Test
  void unhealthyAfterTimeoutFails() throws Exception {
    probe.unhealthy(18090);
    var slow = FakeModule.withStartTimeout("slow", 18090, Duration.ofMillis(50));
    var orchestrator = orchestrator(false, slow);

    await(orchestrator, project("shop", true, service("slow")));

    assertThat(state(orchestrator, "slow").failure())
        .hasValueSatisfying(f -> assertThat(f.cause()).isEqualTo(FailureCause.UNHEALTHY));
  }

  @Test
  void provisioningFailureDegrades() throws Exception {
    alpha.failProvisioning("bucket uploads");
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(state(orchestrator, "alpha").status()).isEqualTo(ServiceStatus.DEGRADED);
    assertThat(state(orchestrator, "alpha").failure())
        .hasValueSatisfying(
            f -> {
              assertThat(f.cause()).isEqualTo(FailureCause.PROVISIONING_FAILED);
              assertThat(f.detail()).contains("bucket uploads");
            });
  }

  @Test
  void adoptsExistingContainers() throws Exception {
    var config = project("shop", true, service("alpha"));
    var hash =
        new DesiredStateFactory(new ModuleRegistry(List.of(alpha)), "127.0.0.1", "1.0.0")
            .from(config)
            .services()
            .getFirst()
            .specHash();
    runtime.withContainer("existing", "shop", "alpha", hash, true);
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, config);

    assertThat(runtime.calls()).noneMatch(call -> call.startsWith("create"));
    assertThat(state(orchestrator, "alpha").status()).isEqualTo(ServiceStatus.READY);
  }

  @Test
  void removesServicesTakenOutOfTheConfig() throws Exception {
    var orchestrator = orchestrator(false, alpha, beta);
    await(orchestrator, project("shop", true, service("alpha"), service("beta")));

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(runtime.containers()).extracting(c -> c.request().alias()).containsExactly("alpha");
    assertThat(orchestrator.states()).extracting(ServiceState::serviceId).containsExactly("alpha");
  }

  @Test
  void shutdownStopsEveryService() throws Exception {
    var orchestrator = orchestrator(false, alpha, beta);
    await(orchestrator, project("shop", true, service("alpha"), service("beta")));

    orchestrator.shutdown();

    assertThat(runtime.calls().stream().filter(c -> c.startsWith("stop")).toList())
        .containsExactlyInAnyOrder("stop c1", "stop c2");
    assertThat(orchestrator.states())
        .extracting(ServiceState::status)
        .containsOnly(ServiceStatus.STOPPED);
  }

  @Test
  void keepServicesSkipsStop() throws Exception {
    var orchestrator = orchestrator(true, alpha);
    await(orchestrator, project("shop", true, service("alpha")));

    orchestrator.shutdown();

    assertThat(runtime.calls()).noneMatch(c -> c.startsWith("stop"));
  }

  @Test
  void internalEndpointUsesAliasInsideAContainer() throws Exception {
    runtime.insideContainer("self");
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(probe.probed()).contains(new Endpoint("alpha", 80));
    assertThat(runtime.calls()).contains("attach stackemu-shop");
  }

  @Test
  void internalEndpointUsesTheNetworkPortInsideAContainer() throws Exception {
    var module = FakeModule.withPorts("a", Map.of(), new PortSpec("p", 9092, 9092, 19092));
    runtime.insideContainer("self");
    var inside = orchestrator(false, module);
    await(inside, project("shop", true, service("a")));

    var connection = inside.connection("a").orElseThrow();
    assertThat(connection.internal()).containsEntry("p", new Endpoint("a", 19092));
    assertThat(connection.external()).containsEntry("p", new Endpoint("localhost", 9092));
  }

  @Test
  void internalEndpointStaysOnTheHostPortOutsideAContainer() throws Exception {
    var module = FakeModule.withPorts("a", Map.of(), new PortSpec("p", 9092, 9092, 19092));
    var outside = orchestrator(false, module);
    await(outside, project("shop", true, service("a")));

    assertThat(outside.connection("a").orElseThrow().internal())
        .containsEntry("p", new Endpoint("127.0.0.1", 9092));
  }

  private static FakeModule withManagement() {
    return FakeModule.withHealthOn(
        "a",
        "management",
        new PortSpec("amqp", 5672, 5672),
        PortSpec.unpublished("management", 15672));
  }

  @Test
  void unpublishedPortIsReachedOnTheProjectNetwork() throws Exception {
    var module =
        FakeModule.withPorts(
            "a",
            Map.of(),
            new PortSpec("amqp", 5672, 5672),
            PortSpec.unpublished("management", 15672));
    runtime.insideContainer("self");
    var inside = orchestrator(false, module);
    await(inside, project("shop", true, service("a")));

    var connection = inside.connection("a").orElseThrow();
    assertThat(connection.internal()).containsEntry("management", new Endpoint("a", 15672));
    assertThat(connection.external()).doesNotContainKey("management");
  }

  @Test
  void unpublishedPortHasNoEndpointOutsideAContainer() throws Exception {
    var module =
        FakeModule.withPorts(
            "a",
            Map.of(),
            new PortSpec("amqp", 5672, 5672),
            PortSpec.unpublished("management", 15672));
    var outside = orchestrator(false, module);
    await(outside, project("shop", true, service("a")));

    var connection = outside.connection("a").orElseThrow();
    assertThat(connection.internal()).containsOnlyKeys("amqp");
    assertThat(connection.external()).containsOnlyKeys("amqp");
  }

  @Test
  void healthCheckOnAnUnreachablePortFailsWithTheReason() throws Exception {
    var patient =
        new OrchestratorSettings(
            false, Duration.ofMinutes(5), Duration.ofMillis(5), Duration.ofSeconds(1));
    var orchestrator = orchestrator(patient, withManagement());

    await(orchestrator, project("shop", true, service("a")));

    assertThat(state(orchestrator, "a").status()).isEqualTo(ServiceStatus.FAILED);
    assertThat(state(orchestrator, "a").failure())
        .hasValueSatisfying(
            f ->
                assertThat(f.detail())
                    .isEqualTo(
                        "Fake a can be reached only when StackEmu runs in a container"
                            + " (port management is not published)"));
    assertThat(probe.probed()).isEmpty();
  }

  @Test
  void internalEndpointUsesLocalhostOutside() throws Exception {
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(probe.probed()).contains(new Endpoint("127.0.0.1", 18080));
  }

  @Test
  void removingAServicePublishesServiceRemoved() throws Exception {
    var a = new FakeModule("a", 80, 18080);
    var b = new FakeModule("b", 80, 18081);
    var orchestrator = orchestrator(false, a, b);
    await(orchestrator, project("shop", true, service("a"), service("b")));

    await(orchestrator, project("shop", true, service("a")));

    assertThat(events.events()).contains(new PlatformEvent.ServiceRemoved("b"));
    assertThat(orchestrator.states()).extracting(ServiceState::serviceId).containsExactly("a");
  }

  @Test
  void reloadOfAReadyServiceStaysReadyAndRecordsNoNewReadyActivity() throws Exception {
    var orchestrator = orchestrator(false, alpha);
    var config = project("shop", true, service("alpha"));
    await(orchestrator, config);
    var before = events.events().size();

    await(orchestrator, config);

    assertThat(events.events().subList(before, events.events().size()))
        .filteredOn(PlatformEvent.ServiceStateChanged.class::isInstance)
        .extracting(e -> ((PlatformEvent.ServiceStateChanged) e).state().status())
        .doesNotContain(ServiceStatus.STARTING);
    assertThat(events.events())
        .filteredOn(PlatformEvent.ActivityRecorded.class::isInstance)
        .extracting(e -> ((PlatformEvent.ActivityRecorded) e).activity().messageKey())
        .containsOnlyOnce("activity.serviceReady");
  }

  @Test
  void portConflictLeavesOtherServicesAsTheyWere() throws Exception {
    var a = new FakeModule("a", 80, 18080);
    var b = new FakeModule("b", 80, 9000);
    var c = new FakeModule("c", 80, 9000);
    var orchestrator = orchestrator(false, a, b, c);
    await(orchestrator, project("shop", true, service("a")));

    await(orchestrator, project("shop", true, service("a"), service("b"), service("c")));

    assertThat(state(orchestrator, "a").status()).isEqualTo(ServiceStatus.READY);
    for (var id : List.of("b", "c")) {
      assertThat(state(orchestrator, id).failure())
          .hasValueSatisfying(
              f -> {
                assertThat(f.cause()).isEqualTo(FailureCause.PORT_CONFLICT);
                assertThat(f.detail())
                    .isEqualTo(
                        "host port 9000 is declared by b and c; give one of them another port:"
                            + " under services.<id> in stackemu.yaml");
              });
    }
  }

  @Test
  void connectionIsPresentOnlyWhileReadyOrDegraded() throws Exception {
    var a = new FakeModule("a", 80, 18080);
    var b = new FakeModule("b", 80, 18081);
    var d = new FakeModule("d", 80, 18082).failProvisioning("bucket uploads");
    var orchestrator = orchestrator(false, a, b, d);
    assertThat(orchestrator.connection("a")).isEmpty();

    await(orchestrator, project("shop", true, service("a"), service("b"), service("d")));

    assertThat(orchestrator.connection("a").orElseThrow().internal()).containsKey("http");
    assertThat(state(orchestrator, "d").status()).isEqualTo(ServiceStatus.DEGRADED);
    assertThat(orchestrator.connection("d")).isPresent();

    await(orchestrator, project("shop", true, service("b")));

    assertThat(orchestrator.connection("a")).isEmpty();
  }

  @Test
  void aServiceBeingReplacedHasNoConnection() throws Exception {
    var orchestrator = orchestrator(false, alpha);
    await(orchestrator, project("shop", true, service("alpha")));
    var seenWhileStopping = new AtomicReference<Boolean>();
    runtime.onStop(() -> seenWhileStopping.set(orchestrator.connection("alpha").isPresent()));

    await(orchestrator, project("shop", true, service("alpha", 18090)));

    assertThat(seenWhileStopping.get()).isFalse();
    assertThat(orchestrator.connection("alpha").orElseThrow().external().get("http").port())
        .isEqualTo(18090);
  }

  @Test
  void readyServiceIsRecordedInTheActivity() throws Exception {
    var orchestrator = orchestrator(false, alpha);

    await(orchestrator, project("shop", true, service("alpha")));

    assertThat(events.events())
        .filteredOn(PlatformEvent.ActivityRecorded.class::isInstance)
        .extracting(e -> ((PlatformEvent.ActivityRecorded) e).activity().messageKey())
        .contains("activity.serviceReady");
  }

  private static void block(CountDownLatch latch) {
    try {
      latch.await();
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  private static void sleep(long millis) {
    try {
      Thread.sleep(millis);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  @Test
  void shutdownWaitsForAnInFlightApplyThenStopsWhatItStarted() throws Exception {
    var creating = new CountDownLatch(1);
    var release = new CountDownLatch(1);
    runtime.onCreate(
        () -> {
          creating.countDown();
          block(release);
        });
    var orchestrator = orchestrator(false, alpha);
    orchestrator.apply(project("shop", true, service("alpha")));
    assertThat(creating.await(5, TimeUnit.SECONDS)).isTrue();
    var returned = new CountDownLatch(1);
    Thread.startVirtualThread(
        () -> {
          orchestrator.shutdown();
          returned.countDown();
        });
    assertThat(returned.await(200, TimeUnit.MILLISECONDS)).isFalse();

    release.countDown();

    assertThat(returned.await(5, TimeUnit.SECONDS)).isTrue();
    assertThat(runtime.calls().indexOf("stop c1"))
        .isGreaterThan(runtime.calls().indexOf("create stackemu-shop-alpha"));
    assertThat(runtime.containers()).noneMatch(FakeContainerRuntime.Container::running);
    var creates = runtime.calls().stream().filter(c -> c.startsWith("create")).count();
    sleep(100);
    assertThat(runtime.calls().stream().filter(c -> c.startsWith("create")).count())
        .isEqualTo(creates);
  }

  @Test
  void applyAfterShutdownDoesNothing() {
    var orchestrator = orchestrator(false, alpha);
    orchestrator.shutdown();

    orchestrator.apply(project("shop", true, service("alpha"))).join();

    assertThat(runtime.calls()).noneMatch(c -> c.startsWith("create"));
  }

  @Test
  void shutdownStopsServicesInParallelWithinTheDeadline() throws Exception {
    var gamma = new FakeModule("gamma", 80, 18082);
    var orchestrator = orchestrator(settings(false, Duration.ofSeconds(1)), alpha, beta, gamma);
    await(orchestrator, project("shop", true, service("alpha"), service("beta"), service("gamma")));
    runtime.onStop(() -> sleep(300));

    var started = System.nanoTime();
    orchestrator.shutdown();

    assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofMillis(800));
    assertThat(runtime.calls().stream().filter(c -> c.startsWith("stop"))).hasSize(3);
    assertThat(runtime.containers()).noneMatch(FakeContainerRuntime.Container::running);
  }

  @Test
  void shutdownGivesUpAtTheDeadline() throws Exception {
    var orchestrator = orchestrator(settings(false, Duration.ofMillis(200)), alpha);
    await(orchestrator, project("shop", true, service("alpha")));
    var release = new CountDownLatch(1);
    runtime.onStop(() -> block(release));

    try {
      var started = System.nanoTime();
      orchestrator.shutdown();

      assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofSeconds(2));
    } finally {
      release.countDown();
    }
  }

  @Test
  void interruptedShutdownStillStopsRunningServices() throws Exception {
    var orchestrator = orchestrator(settings(false, Duration.ofSeconds(5)), alpha, beta);
    await(orchestrator, project("shop", true, service("alpha")));
    var creating = new CountDownLatch(1);
    var release = new CountDownLatch(1);
    runtime.onCreate(
        () -> {
          creating.countDown();
          block(release);
        });
    orchestrator.apply(project("shop", true, service("alpha"), service("beta")));
    assertThat(creating.await(5, TimeUnit.SECONDS)).isTrue();

    try {
      var returned = new CountDownLatch(1);
      var shutdown =
          Thread.startVirtualThread(
              () -> {
                orchestrator.shutdown();
                returned.countDown();
              });
      sleep(100);
      shutdown.interrupt();

      assertThat(returned.await(5, TimeUnit.SECONDS)).isTrue();
      assertThat(runtime.calls()).contains("stop c1");
    } finally {
      release.countDown();
    }
  }

  @Test
  void portConflictStillRemovesServicesTakenOutOfTheConfig() throws Exception {
    var a = new FakeModule("a", 80, 18080);
    var b = new FakeModule("b", 80, 18081);
    var c = new FakeModule("c", 80, 9000);
    var d = new FakeModule("d", 80, 9000);
    var orchestrator = orchestrator(false, a, b, c, d);
    await(orchestrator, project("shop", true, service("a"), service("b")));

    await(orchestrator, project("shop", true, service("a"), service("c"), service("d")));

    assertThat(runtime.containers()).extracting(x -> x.request().alias()).containsExactly("a");
    assertThat(orchestrator.connection("b")).isEmpty();
  }
}
