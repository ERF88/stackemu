package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class MappingFolderTest {
  @TempDir Path project;

  @Test
  void readsSingleAndArrayFilesRecursively() throws IOException {
    write("wiremock/mappings/a.json", "{\"request\": {\"url\": \"/a\"}}");
    write(
        "wiremock/mappings/sub/b.json",
        "{\"mappings\": [{\"request\": {\"url\": \"/b1\"}}, {\"request\": {\"url\": \"/b2\"}}]}");
    write("wiremock/mappings/notes.txt", "ignored");

    var folder = MappingFolder.read(project, "./wiremock");

    assertThat(folder.problem()).isNull();
    assertThat(folder.files())
        .extracting(MappingFolder.MappingFile::path)
        .containsExactly("a.json", "sub/b.json");
    assertThat(folder.files().stream().mapToInt(f -> f.mappings().size()).sum()).isEqualTo(3);
  }

  @Test
  void derivesStableIdsOnlyWhenMissing() throws IOException {
    write(
        "wiremock/mappings/sub/b.json",
        "{\"mappings\": [{\"request\": {\"url\": \"/b1\"}}, {\"request\": {\"url\": \"/b2\"}}]}");
    write("wiremock/mappings/own.json", "{\"id\": \"11111111-1111-1111-1111-111111111111\"}");

    var folder = MappingFolder.read(project, "wiremock");

    var own = folder.files().get(0);
    assertThat(own.path()).isEqualTo("own.json");
    assertThat(own.mappings().get(0).path("id").asText())
        .isEqualTo("11111111-1111-1111-1111-111111111111");
    var second = folder.files().get(1).mappings().get(1);
    assertThat(second.path("id").asText())
        .isEqualTo(
            UUID.nameUUIDFromBytes(
                    "stackemu-wiremock:mappings/sub/b.json#1".getBytes(StandardCharsets.UTF_8))
                .toString());
  }

  @Test
  void marksTheSourceAndKeepsOtherMetadata() throws IOException {
    write("wiremock/mappings/a.json", "{\"metadata\": {\"team\": \"x\"}}");

    var mapping = MappingFolder.read(project, "wiremock").files().get(0).mappings().get(0);

    assertThat(mapping.path("metadata").path("team").asText()).isEqualTo("x");
    assertThat(mapping.path("metadata").path("stackemu").path("source").asText())
        .isEqualTo("mappings/a.json");
  }

  @Test
  void anInvalidFileIsReportedNotThrown() throws IOException {
    write("wiremock/mappings/bad.json", "{ not json");
    write("wiremock/mappings/list.json", "[1, 2]");
    write("wiremock/mappings/good.json", "{}");

    var folder = MappingFolder.read(project, "wiremock");

    assertThat(folder.files())
        .extracting(MappingFolder.MappingFile::path)
        .containsExactly("bad.json", "good.json", "list.json");
    assertThat(folder.files().get(0).error()).isNotNull();
    assertThat(folder.files().get(1).error()).isNull();
    assertThat(folder.files().get(2).error()).isNotNull();
  }

  @Test
  void refusesAFolderOutsideTheProject(@TempDir Path elsewhere) {
    var escaping = MappingFolder.read(project, "../x");
    var absolute = MappingFolder.read(project, elsewhere.toString());

    assertThat(escaping.problem()).isEqualTo("../x: is outside the project directory");
    assertThat(absolute.problem()).endsWith(": is outside the project directory");
    assertThat(escaping.files()).isEmpty();
    assertThat(escaping.bodies()).isEmpty();
  }

  @Test
  void reportsAMissingFolder() {
    var folder = MappingFolder.read(project, "nothing");

    assertThat(folder.problem()).isEqualTo("nothing: folder not found");
    assertThat(folder.files()).isEmpty();
  }

  @Test
  void listsBodyFilesWithRelativePaths() throws IOException {
    write("wiremock/__files/sub/a.json", "{}");
    write("wiremock/__files/top.txt", "x");

    var folder = MappingFolder.read(project, "wiremock");

    assertThat(folder.problem()).isNull();
    assertThat(folder.files()).isEmpty();
    assertThat(folder.bodies())
        .extracting(MappingFolder.BodyFile::path)
        .containsExactly("sub/a.json", "top.txt");
  }

  @Test
  void symlinksPointingOutsideTheProjectAreRefused(@TempDir Path outside) throws IOException {
    Files.writeString(outside.resolve("secret.json"), "{}");
    Files.createDirectories(outside.resolve("dir/mappings"));
    Files.writeString(outside.resolve("dir/mappings/x.json"), "{}");
    write("wiremock/mappings/ok.json", "{}");
    try {
      Files.createSymbolicLink(project.resolve("linked"), outside.resolve("dir"));
      Files.createSymbolicLink(
          project.resolve("wiremock/mappings/leak.json"), outside.resolve("secret.json"));
      Files.createDirectories(project.resolve("wiremock/__files"));
      Files.createSymbolicLink(
          project.resolve("wiremock/__files/leak.txt"), outside.resolve("secret.json"));
    } catch (UnsupportedOperationException | IOException | SecurityException e) {
      Assumptions.abort("symlinks are not available here: " + e);
    }

    var linkedFolder = MappingFolder.read(project, "linked");
    var folder = MappingFolder.read(project, "wiremock");

    assertThat(linkedFolder.problem()).isEqualTo("linked: is outside the project directory");
    assertThat(folder.files())
        .extracting(MappingFolder.MappingFile::path)
        .containsExactly("leak.json", "ok.json");
    assertThat(folder.files().get(0).error()).isEqualTo("is outside the project directory");
    assertThat(folder.files().get(0).mappings()).isEmpty();
    assertThat(folder.files().get(1).error()).isNull();
    assertThat(folder.bodies().get(0).error()).isEqualTo("is outside the project directory");
  }

  private void write(String relative, String content) throws IOException {
    var file = project.resolve(relative);
    Files.createDirectories(file.getParent());
    Files.writeString(file, content);
  }
}
