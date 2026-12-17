package io.github.erf88.stackemu.services.wiremock.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * The mappings folder of stackemu.yaml: {@code mappings/} holds WireMock mapping files, {@code
 * __files/} the bodies they point to. Reading never fails: a folder that cannot be used sets {@link
 * #problem}, and a file that cannot be read carries its error.
 */
public final class MappingFolder {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final String OUTSIDE = ": is outside the project directory";

  /** One mapping file. {@code error} is null when it was readable. */
  public record MappingFile(String path, List<ObjectNode> mappings, String error) {}

  /** One body file, {@code path} relative to {@code __files}. */
  public record BodyFile(String path, Path file, String error) {}

  private final String problem;
  private final List<MappingFile> files;
  private final List<BodyFile> bodies;

  private MappingFolder(String problem, List<MappingFile> files, List<BodyFile> bodies) {
    this.problem = problem;
    this.files = files;
    this.bodies = bodies;
  }

  public static MappingFolder read(Path projectDir, String mappings) {
    var root = projectDir.toAbsolutePath().normalize();
    Path folder;
    try {
      var declared = Path.of(mappings);
      folder = declared.isAbsolute() ? declared.normalize() : root.resolve(declared).normalize();
    } catch (InvalidPathException e) {
      return failed(mappings + ": is not a valid path");
    }
    if (!folder.startsWith(root)) {
      return failed(mappings + OUTSIDE);
    }
    if (!Files.isDirectory(folder)) return failed(mappings + ": folder not found");
    Path realRoot;
    Path realFolder;
    try {
      realRoot = root.toRealPath();
      realFolder = folder.toRealPath();
    } catch (IOException e) {
      return failed(mappings + ": folder not found");
    }
    if (!realFolder.startsWith(realRoot)) return failed(mappings + OUTSIDE);
    var files = new ArrayList<MappingFile>();
    var mappingsDir = folder.resolve("mappings");
    for (var file : regularFiles(mappingsDir)) {
      var relative = relative(mappingsDir, file);
      if (!relative.endsWith(".json")) continue;
      files.add(
          inside(file, realRoot)
              ? readFile(relative, file)
              : new MappingFile(relative, List.of(), OUTSIDE.substring(2)));
    }
    var bodies = new ArrayList<BodyFile>();
    var filesDir = folder.resolve("__files");
    for (var file : regularFiles(filesDir)) {
      bodies.add(
          new BodyFile(
              relative(filesDir, file),
              file,
              inside(file, realRoot) ? null : OUTSIDE.substring(2)));
    }
    return new MappingFolder(null, files, bodies);
  }

  /** Non-null when the folder is outside the project or missing; the lists are then empty. */
  public String problem() {
    return problem;
  }

  public List<MappingFile> files() {
    return files;
  }

  public List<BodyFile> bodies() {
    return bodies;
  }

  /** Whether the file, with symlinks resolved, is inside the project. */
  private static boolean inside(Path file, Path realRoot) {
    try {
      return file.toRealPath().startsWith(realRoot);
    } catch (IOException e) {
      return false;
    }
  }

  private static MappingFolder failed(String problem) {
    return new MappingFolder(problem, List.of(), List.of());
  }

  private static MappingFile readFile(String path, Path file) {
    JsonNode root;
    try {
      root = JSON.readTree(file.toFile());
    } catch (IOException e) {
      return new MappingFile(path, List.of(), "not valid JSON");
    }
    List<JsonNode> found;
    if (root != null && root.path("mappings").isArray()) {
      found = new ArrayList<>();
      root.path("mappings").forEach(found::add);
    } else if (root != null && root.isObject()) {
      found = List.of(root);
    } else {
      return new MappingFile(path, List.of(), "not valid JSON");
    }
    var mappings = new ArrayList<ObjectNode>();
    for (var i = 0; i < found.size(); i++) {
      if (!(found.get(i) instanceof ObjectNode mapping)) {
        return new MappingFile(path, List.of(), "not valid JSON");
      }
      mappings.add(prepared(mapping.deepCopy(), "mappings/" + path, i));
    }
    return new MappingFile(path, mappings, null);
  }

  /** Gives the mapping its derived id when it has none, and marks where it came from. */
  private static ObjectNode prepared(ObjectNode mapping, String source, int index) {
    if (!mapping.hasNonNull("id")) {
      var seed = "stackemu-wiremock:" + source + "#" + index;
      mapping.put("id", UUID.nameUUIDFromBytes(seed.getBytes(StandardCharsets.UTF_8)).toString());
    }
    var metadata =
        mapping.get("metadata") instanceof ObjectNode existing
            ? existing
            : mapping.putObject("metadata");
    metadata.putObject("stackemu").put("source", source);
    return mapping;
  }

  private static List<Path> regularFiles(Path dir) {
    if (!Files.isDirectory(dir)) return List.of();
    try (Stream<Path> walk = Files.walk(dir)) {
      return walk.filter(Files::isRegularFile)
          .sorted((a, b) -> relative(dir, a).compareTo(relative(dir, b)))
          .toList();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private static String relative(Path base, Path file) {
    return base.relativize(file).toString().replace('\\', '/');
  }
}
