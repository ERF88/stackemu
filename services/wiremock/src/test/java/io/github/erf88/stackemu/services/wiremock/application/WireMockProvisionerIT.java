package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.wiremock.TestWireMock;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;
import org.testcontainers.containers.GenericContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class WireMockProvisionerIT {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final Path EXAMPLE =
      Path.of("../../examples/wiremock").toAbsolutePath().normalize();

  private static GenericContainer<?> container;
  private static Endpoint endpoint;
  private static AdminClient admin;
  private static ServiceConnection connection;
  private static final HttpClient HTTP = HttpClient.newHttpClient();

  @TempDir Path project;

  @BeforeAll
  static void start() {
    container = TestWireMock.start();
    endpoint = TestWireMock.http(container);
    admin = AdminClient.connect(endpoint);
    connection =
        new ServiceConnection(
            "wiremock", Map.of(WireMockModule.HTTP, endpoint), Map.of(), Map.of());
  }

  @AfterAll
  static void stop() {
    admin.close();
    container.stop();
  }

  @BeforeEach
  void clean() {
    admin.post("mappings/reset", JsonNodeFactory.instance.objectNode());
  }

  @Test
  void importsMappingsAndBodyFiles() throws Exception {
    var report = provision(EXAMPLE, "./wiremock");

    assertThat(report.failed()).isEmpty();
    assertThat(report.created()).contains("mappings/hello.json");
    var answer = get("/hello");
    assertThat(answer.statusCode()).isEqualTo(200);
    assertThat(JSON.readTree(answer.body()).path("message").asText())
        .isEqualTo("Hello from WireMock");
  }

  @Test
  void importIsIdempotentAndTheFolderWins() throws Exception {
    provision(EXAMPLE, "./wiremock");
    var first = ids();
    provision(EXAMPLE, "./wiremock");
    assertThat(ids()).hasSameSizeAs(first).containsExactlyInAnyOrderElementsOf(first);

    var id = first.get(0);
    var edited = admin.get("mappings/" + id);
    ((com.fasterxml.jackson.databind.node.ObjectNode) edited.path("response")).put("status", 500);
    admin.put("mappings/" + id, edited);
    assertThat(get("/hello").statusCode()).isEqualTo(500);

    provision(EXAMPLE, "./wiremock");

    assertThat(get("/hello").statusCode()).isEqualTo(200);
    assertThat(ids()).hasSameSizeAs(first);
  }

  @Test
  void oneBadFileFailsAlone() throws Exception {
    write("w/mappings/bad.json", "{\"request\": {\"foo\": 1}, \"response\": {\"status\": 200}}");
    write(
        "w/mappings/good.json",
        "{\"request\": {\"urlPath\": \"/good\"}, \"response\": {\"status\": 201}}");
    write("w/mappings/broken.json", "{ nope");

    var report = provision(project, "w");

    assertThat(report.created()).containsExactly("mappings/good.json");
    assertThat(report.failed()).hasSize(2);
    assertThat(report.failed().get(0)).startsWith("mappings/bad.json: ");
    assertThat(report.failed().get(1)).isEqualTo("mappings/broken.json: not valid JSON");
    assertThat(get("/good").statusCode()).isEqualTo(201);
  }

  @Test
  void nestedBodyFilesServe() throws Exception {
    write("w/__files/sub/a.json", "{\"nested\": true}");
    write(
        "w/mappings/n.json",
        "{\"request\": {\"urlPath\": \"/nested\"}, \"response\": {\"status\": 200,"
            + " \"bodyFileName\": \"sub/a.json\"}}");

    var report = provision(project, "w");

    assertThat(report.failed()).isEmpty();
    assertThat(get("/nested").body()).contains("\"nested\": true");
  }

  @Test
  void aFolderOutsideTheProjectIsOneFailure() throws Exception {
    var report = provision(project, "../x");

    assertThat(report.created()).isEmpty();
    assertThat(report.failed()).containsExactly("../x: is outside the project directory");
  }

  @Test
  void noMappingsDeclaredIsAnEmptyReport() throws Exception {
    var report = new WireMockProvisioner().provision(connection, JSON.createObjectNode(), project);

    assertThat(report).isEqualTo(new ProvisionReport(List.of(), List.of(), List.of()));
  }

  private static ProvisionReport provision(Path projectDir, String mappings) {
    var settings = JSON.createObjectNode().put("mappings", mappings);
    return new WireMockProvisioner().provision(connection, settings, projectDir);
  }

  private static List<String> ids() {
    var ids = new ArrayList<String>();
    for (var m : admin.get("mappings").path("mappings")) ids.add(m.path("id").asText());
    return ids;
  }

  private static HttpResponse<String> get(String path) throws IOException, InterruptedException {
    return HTTP.send(
        HttpRequest.newBuilder(
                URI.create("http://" + endpoint.host() + ":" + endpoint.port() + path))
            .build(),
        HttpResponse.BodyHandlers.ofString());
  }

  private void write(String relative, String content) throws IOException {
    var file = project.resolve(relative);
    Files.createDirectories(file.getParent());
    Files.writeString(file, content);
  }
}
