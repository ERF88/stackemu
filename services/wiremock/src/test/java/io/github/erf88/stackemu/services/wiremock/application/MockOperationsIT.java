package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.wiremock.TestWireMock;
import io.github.erf88.stackemu.services.wiremock.adapter.rest.WireMockProblems;
import java.io.IOException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class MockOperationsIT {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static GenericContainer<?> container;
  private static AdminClient admin;

  @BeforeAll
  static void start() {
    container = TestWireMock.start();
    admin = AdminClient.connect(TestWireMock.http(container));
  }

  @AfterAll
  static void stop() {
    admin.close();
    container.stop();
  }

  @BeforeEach
  void clean() {
    admin.delete("mappings");
  }

  private static ObjectNode mapping(String text) {
    try {
      return (ObjectNode) JSON.readTree(text);
    } catch (IOException e) {
      throw new IllegalArgumentException(e);
    }
  }

  @Test
  void createReadUpdateDelete() {
    var created =
        MockOperations.create(
            admin,
            mapping(
                "{\"request\":{\"method\":\"GET\",\"url\":\"/a\",\"bodyPatterns\":[{\"contains\":\"x\"}]},"
                    + "\"response\":{\"status\":200}}"));
    var id = created.path("id").asText();
    assertThat(id).isNotEmpty();
    assertThat(created.path("persistent").asBoolean()).isTrue();
    assertThat(MockOperations.get(admin, id).path("request").path("url").asText()).isEqualTo("/a");

    var body = MockOperations.get(admin, id);
    body.put("id", "ignored");
    ((ObjectNode) body.path("response")).put("status", 201);
    var updated = MockOperations.update(admin, id, body);
    assertThat(updated.path("id").asText()).isEqualTo(id);
    assertThat(updated.path("response").path("status").asInt()).isEqualTo(201);
    assertThat(updated.path("request").path("bodyPatterns")).hasSize(1);
    assertThat(updated.path("persistent").asBoolean()).isTrue();
    assertThat(MockOperations.list(admin)).extracting("id").containsExactly(id);

    MockOperations.delete(admin, id);
    assertThat(MockOperations.list(admin)).isEmpty();
  }

  @Test
  void createWithAnExistingIdConflicts() {
    var created = MockOperations.create(admin, mapping("{\"request\":{\"url\":\"/a\"}}"));
    var id = created.path("id").asText();
    assertThatThrownBy(
            () ->
                MockOperations.create(
                    admin, mapping("{\"id\":\"" + id + "\",\"request\":{\"url\":\"/b\"}}")))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            p -> {
              assertThat(p.status()).isEqualTo(409);
              assertThat(p.getMessage()).isEqualTo("Mock " + id + " already exists");
            });
  }

  @Test
  void aRejectedMappingIsAnInvalidRequest() {
    var bad = mapping("{\"request\":{\"foo\":\"bar\"}}");
    try {
      MockOperations.create(admin, bad);
      throw new AssertionError("expected AdminException");
    } catch (AdminException e) {
      assertThat(e.status()).isEqualTo(422);
      var problem = new WireMockProblems().translate(e).orElseThrow();
      assertThat(problem.status()).isEqualTo(400);
      assertThat(problem.getMessage()).startsWith("Error parsing JSON at /request/foo: ");
    }
  }

  @Test
  void missingMocksAreNotFound() {
    var id = "00000000-0000-0000-0000-000000000001";
    var expected = "Mock " + id + " does not exist";
    assertThatThrownBy(() -> MockOperations.get(admin, id))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            p -> {
              assertThat(p.status()).isEqualTo(404);
              assertThat(p.getMessage()).isEqualTo(expected);
            });
    assertThatThrownBy(() -> MockOperations.update(admin, id, mapping("{\"request\":{}}")))
        .isInstanceOf(StackEmuProblem.class)
        .hasMessage(expected);
    assertThatThrownBy(() -> MockOperations.delete(admin, id))
        .isInstanceOf(StackEmuProblem.class)
        .hasMessage(expected);
  }

  @Test
  void exportListsEveryMock() {
    MockOperations.create(admin, mapping("{\"request\":{\"url\":\"/a\"}}"));
    MockOperations.create(admin, mapping("{\"request\":{\"url\":\"/b\"}}"));
    var out = MockOperations.export(admin);
    assertThat(out.path("mappings")).hasSize(2);
    out.path("mappings")
        .forEach(
            m -> {
              assertThat(m.has("uuid")).isFalse();
              assertThat(m.has("persistent")).isFalse();
            });
  }
}
