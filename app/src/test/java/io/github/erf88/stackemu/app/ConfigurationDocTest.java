package io.github.erf88.stackemu.app;

import io.github.erf88.stackemu.app.testing.ConfigurationReference;
import io.github.erf88.stackemu.app.testing.SnapshotAssert;
import io.github.erf88.stackemu.core.config.SchemaAssembler;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.module.ServiceModule;
import io.github.erf88.stackemu.core.testing.FakeModule;
import io.quarkus.arc.All;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

@QuarkusTest
class ConfigurationDocTest {
  @Inject @All List<ServiceModule> modules;

  @ParameterizedTest
  @CsvSource({"en,description", "pt-BR,x-description-pt-BR"})
  void configurationReferenceIsCurrent(String language, String descriptionKey) throws Exception {
    var production = modules.stream().filter(m -> !(m instanceof FakeModule)).toList();
    var schema = SchemaAssembler.assemble(new ModuleRegistry(production));
    var file = Path.of("..", "docs", language, "configuration.md");

    var table = ConfigurationReference.table(schema, descriptionKey, language);
    SnapshotAssert.assertMatches(
        file, ConfigurationReference.replaceGenerated(Files.readString(file), table));
  }
}
