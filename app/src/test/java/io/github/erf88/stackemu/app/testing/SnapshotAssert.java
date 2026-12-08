package io.github.erf88.stackemu.app.testing;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** Compares a committed generated file with what the code generates now. */
public final class SnapshotAssert {
  private SnapshotAssert() {}

  public static void assertMatches(Path committed, String output) {
    var generated = output.replace("\r\n", "\n");
    try {
      if (Boolean.getBoolean("updateSnapshots")) {
        Files.createDirectories(committed.toAbsolutePath().getParent());
        Files.writeString(committed, generated);
        return;
      }
      var current = Files.exists(committed) ? Files.readString(committed) : "";
      assertThat(current.replace("\r\n", "\n"))
          .as(committed + " is out of date; run ./mvnw test -DupdateSnapshots=true")
          .isEqualTo(generated);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
