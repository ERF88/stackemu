package io.github.erf88.stackemu.app;

import static io.restassured.RestAssured.given;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import io.github.erf88.stackemu.app.testing.SnapshotAssert;
import io.github.erf88.stackemu.core.config.SchemaAssembler;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.module.ServiceModule;
import io.github.erf88.stackemu.core.testing.FakeModule;
import io.quarkus.arc.All;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

@QuarkusTest
class SnapshotTest {
  private static final ObjectMapper JSON =
      new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);

  @Inject @All List<ServiceModule> modules;

  @Test
  void schemaFileIsCurrent() throws Exception {
    var production = modules.stream().filter(m -> !(m instanceof FakeModule)).toList();
    var schema = SchemaAssembler.assemble(new ModuleRegistry(production));

    SnapshotAssert.assertMatches(
        Path.of("..", "schema", "stackemu-v1.json"), JSON.writeValueAsString(schema) + "\n");
  }

  @Test
  void openApiFileIsCurrent() throws Exception {
    var document = JSON.readTree(given().get("/q/openapi?format=json").asString());

    SnapshotAssert.assertMatches(
        Path.of("..", "openapi", "openapi.json"), JSON.writeValueAsString(document) + "\n");
  }
}
