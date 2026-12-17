package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.dataformat.yaml.YAMLMapper;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import io.github.erf88.stackemu.core.module.ConnectionInfo;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.module.PortSpec;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class WireMockModuleTest {
  private static final YAMLMapper YAML = new YAMLMapper();
  private final WireMockModule module = new WireMockModule();

  @Test
  void descriptorMatchesTheSpec() {
    var descriptor = module.descriptor();

    assertThat(descriptor.id()).isEqualTo("wiremock").isEqualTo(WireMockModule.ID);
    assertThat(descriptor.displayName()).isEqualTo("WireMock");
    assertThat(descriptor.color()).isEqualTo("#059669");
    var container = descriptor.container();
    assertThat(container.image())
        .isEqualTo(
            "wiremock/wiremock:3.13.3-alpine@sha256:4bba8a13dcdbd2e822f204fc3920527655db766e43758f91e5a65a2dbe5fbea2");
    assertThat(container.ports()).containsExactly(new PortSpec("http", 8080, 8089));
    assertThat(container.env()).isEmpty();
    assertThat(container.command())
        .containsExactly(
            "--root-dir=/home/wiremock", "--max-request-journal-entries=1000", "--disable-banner");
    assertThat(container.dataPath()).isEqualTo(Optional.of("/home/wiremock"));
    assertThat(descriptor.health())
        .isEqualTo(new HealthCheck.HttpCheck("http", "/__admin/health", Duration.ofSeconds(60)));
  }

  @Test
  void connectionsGiveTheBaseUrl() {
    var connection =
        new ServiceConnection(
            "wiremock",
            Map.of("http", new Endpoint("stackemu-shop-wiremock", 8080)),
            Map.of("http", new Endpoint("localhost", 38089)),
            Map.of());

    assertThat(module.connections(connection))
        .containsExactly(new ConnectionInfo("wiremock.url", "Base URL", "http://localhost:38089"));
  }

  @Test
  void schemaAcceptsTheExampleAndRefusesBadSettings() throws Exception {
    var example =
        YAML.readTree(Files.readString(repoRoot().resolve("examples/wiremock/stackemu.yaml")));

    assertThat(errors(example.at("/services/wiremock"))).isEmpty();
    assertThat(errors(yaml("{}"))).isEmpty();
    assertThat(errors(yaml("{mappings: \"\"}"))).isNotEmpty();
    assertThat(errors(yaml("{mappings: 3}"))).isNotEmpty();
    assertThat(errors(yaml("{stubs: ./x}"))).isNotEmpty();
  }

  @ParameterizedTest
  @ValueSource(strings = {"/abs", "../up", "a/../../b", ".."})
  void schemaRefusesPathsOutsideTheProject(String path) throws Exception {
    assertThat(errors(YAML.createObjectNode().put("mappings", path))).isNotEmpty();
  }

  @ParameterizedTest
  @ValueSource(strings = {"./wiremock", "mocks", "a/b..c"})
  void schemaAcceptsPathsInsideTheProject(String path) {
    assertThat(errors(YAML.createObjectNode().put("mappings", path))).isEmpty();
  }

  /** Maven runs tests from the module, an IDE often from the repository root. */
  private static Path repoRoot() {
    var dir = Path.of("").toAbsolutePath();
    while (!Files.isDirectory(dir.resolve("examples"))) dir = dir.getParent();
    return dir;
  }

  private List<String> errors(JsonNode settings) {
    var schema =
        JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012)
            .getSchema(module.configSchema());
    return schema.validate(settings).stream().map(Object::toString).toList();
  }

  private static JsonNode yaml(String text) throws Exception {
    return YAML.readTree(text);
  }
}
