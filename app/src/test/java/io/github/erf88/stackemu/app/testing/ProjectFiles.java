package io.github.erf88.stackemu.app.testing;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** Writes the stackemu.yaml the test profile reads (stackemu.project-dir=target/test-project). */
public final class ProjectFiles {
  public static final Path DIR = Path.of("target", "test-project");

  private ProjectFiles() {}

  public static void write(String yaml) {
    try {
      Files.createDirectories(DIR);
      Files.writeString(DIR.resolve("stackemu.yaml"), yaml);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  public static void delete() {
    try {
      Files.deleteIfExists(DIR.resolve("stackemu.yaml"));
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
