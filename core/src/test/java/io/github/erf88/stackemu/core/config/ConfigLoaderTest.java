package io.github.erf88.stackemu.core.config;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.testing.FakeModule;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ConfigLoaderTest {
  @TempDir Path dir;

  private final ConfigLoader loader =
      new ConfigLoader(
          SchemaAssembler.assemble(new ModuleRegistry(List.of(new FakeModule("fake", 80, 18080)))));

  private ConfigResult load(String yaml) throws IOException {
    Files.writeString(dir.resolve("stackemu.yaml"), yaml);
    return loader.load(dir);
  }

  private static List<ConfigError> errors(ConfigResult result) {
    assertThat(result).isInstanceOf(ConfigResult.Invalid.class);
    return ((ConfigResult.Invalid) result).errors();
  }

  @Test
  void missingFileIsMissing() {
    var result = loader.load(dir);

    assertThat(result).isInstanceOf(ConfigResult.Missing.class);
    assertThat(((ConfigResult.Missing) result).expected()).hasFileName("stackemu.yaml");
  }

  @Test
  void ymlExtensionIsRejectedWithHint() throws IOException {
    Files.writeString(dir.resolve("stackemu.yml"), "version: 1\nproject: shop\n");

    assertThat(errors(loader.load(dir)))
        .singleElement()
        .satisfies(e -> assertThat(e.message()).contains("rename it to stackemu.yaml"));
  }

  @Test
  void loadsMinimalProject() throws IOException {
    var result = load("version: 1\nproject: shop\n");

    assertThat(result).isInstanceOf(ConfigResult.Loaded.class);
    var config = ((ConfigResult.Loaded) result).config();
    assertThat(config.project()).isEqualTo("shop");
    assertThat(config.services()).isEmpty();
    assertThat(config.persistence()).isTrue();
  }

  @Test
  void unknownServiceIsInvalid() throws IOException {
    assertThat(errors(load("version: 1\nproject: shop\nservices:\n  nope: {}\n")))
        .extracting(ConfigError::path)
        .contains("services.nope");
  }

  @Test
  void badProjectNameIsInvalid() throws IOException {
    assertThat(errors(load("version: 1\nproject: Shop!\n")))
        .extracting(ConfigError::path)
        .contains("project");
  }

  @Test
  void syntaxErrorReportsLine() throws IOException {
    var errors = errors(load("version: 1\nproject: shop\n\tservices: {}\n"));

    assertThat(errors)
        .singleElement()
        .satisfies(e -> assertThat(e.line()).as(e.message()).hasValue(3));
  }

  @Test
  void unclosedQuoteReportsTheLineItOpensOn() throws IOException {
    var errors = errors(load("version: 1\nproject: \"shop\nservices: {}\n\n"));

    assertThat(errors)
        .singleElement()
        .satisfies(e -> assertThat(e.line()).as(e.message()).hasValue(2));
  }

  @Test
  void fileThatIsNotUtf8IsInvalidNotACrash() throws IOException {
    // "# configuração" saved as Windows-1252, as some Windows editors do.
    Files.write(
        dir.resolve("stackemu.yaml"),
        "# configuração\nversion: 1\nproject: shop\n"
            .getBytes(java.nio.charset.Charset.forName("windows-1252")));

    assertThat(errors(loader.load(dir)))
        .singleElement()
        .satisfies(e -> assertThat(e.message()).contains("UTF-8"));
  }

  @Test
  void imageAndPortAreLiftedOutOfTheBody() throws IOException {
    var result =
        load(
            "version: 1\nproject: shop\nservices:\n  fake:\n    image: \"x:1\"\n    port: 19000\n");

    var settings = ((ConfigResult.Loaded) result).config().services().get("fake");
    assertThat(settings.image()).hasValue("x:1");
    assertThat(settings.port()).hasValue(19000);
    assertThat(settings.body().isEmpty()).isTrue();
  }

  @Test
  void configKnowsItsDirectory() throws IOException {
    // both folders exist, because Linux resolves "a/.." on disk while Windows drops it by name
    Files.createDirectories(dir.resolve("a"));
    Files.writeString(
        Files.createDirectories(dir.resolve("p")).resolve("stackemu.yaml"),
        "version: 1\nproject: shop\n");

    var result = loader.load(dir.resolve("a").resolve("..").resolve("p"));

    assertThat(((ConfigResult.Loaded) result).config().directory())
        .isEqualTo(dir.resolve("p").toAbsolutePath().normalize());
  }

  @Test
  void crlfFilesLoad() throws IOException {
    assertThat(load("version: 1\r\nproject: shop\r\n")).isInstanceOf(ConfigResult.Loaded.class);
  }

  @Test
  void persistenceCanBeTurnedOff() throws IOException {
    var result = load("version: 1\nproject: shop\npersistence: false\n");

    assertThat(((ConfigResult.Loaded) result).config().persistence()).isFalse();
  }
}
