package io.github.erf88.stackemu.core.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.testing.FakeModule;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class SchemaAssemblerTest {
  @Test
  void everyPropertyHasBothDescriptions() {
    var schema =
        SchemaAssembler.assemble(new ModuleRegistry(List.of(new FakeModule("fake", 80, 18080))));
    var missing = new ArrayList<String>();

    collectMissing(schema, "", missing);

    assertThat(schema.at("/properties/services/properties/fake").isObject()).isTrue();
    assertThat(missing).isEmpty();
  }

  private static void collectMissing(JsonNode node, String path, List<String> missing) {
    var properties = node.path("properties");
    properties
        .properties()
        .forEach(
            entry -> {
              var child = entry.getValue();
              var childPath = path.isEmpty() ? entry.getKey() : path + "." + entry.getKey();
              if (!child.hasNonNull("description") || !child.hasNonNull("x-description-pt-BR"))
                missing.add(childPath);
              collectMissing(child, childPath, missing);
            });
  }
}
