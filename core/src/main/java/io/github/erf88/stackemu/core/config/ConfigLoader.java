package io.github.erf88.stackemu.core.config;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.dataformat.yaml.YAMLMapper;
import com.networknt.schema.JsonSchema;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import com.networknt.schema.ValidationMessage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import org.yaml.snakeyaml.error.MarkedYAMLException;

/** Reads and validates {@code <project dir>/stackemu.yaml}. */
public final class ConfigLoader {
  static final String FILE = "stackemu.yaml";
  private static final YAMLMapper YAML = new YAMLMapper();
  private final JsonSchema schema;

  public ConfigLoader(JsonNode schema) {
    this.schema = JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012).getSchema(schema);
  }

  public ConfigResult load(Path projectDir) {
    var file = projectDir.resolve(FILE);
    if (!Files.isRegularFile(file)) {
      if (Files.isRegularFile(projectDir.resolve("stackemu.yml")))
        return invalid("", "found stackemu.yml: rename it to stackemu.yaml", OptionalInt.empty());
      return new ConfigResult.Missing(file);
    }
    JsonNode document;
    try {
      document = YAML.readTree(Files.readString(file));
    } catch (JsonProcessingException e) {
      var line = line(e);
      return invalid(
          "", e.getOriginalMessage(), line > 0 ? OptionalInt.of(line) : OptionalInt.empty());
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    if (document == null || document.isMissingNode() || !document.isObject())
      return invalid("", "stackemu.yaml must be a mapping", OptionalInt.empty());
    var problems = schema.validate(document);
    if (!problems.isEmpty())
      return new ConfigResult.Invalid(
          problems.stream()
              .map(ConfigLoader::error)
              .sorted(Comparator.comparing(ConfigError::path))
              .toList());
    return new ConfigResult.Loaded(config((ObjectNode) document));
  }

  /** SnakeYAML's problem mark is the line the developer has to fix; Jackson reports another. */
  private static int line(JsonProcessingException e) {
    if (e.getCause() instanceof MarkedYAMLException marked && marked.getProblemMark() != null)
      return marked.getProblemMark().getLine() + 1;
    return e.getLocation() == null ? -1 : e.getLocation().getLineNr();
  }

  private static ConfigResult invalid(String path, String message, OptionalInt line) {
    return new ConfigResult.Invalid(List.of(new ConfigError(path, message, line)));
  }

  private static ConfigError error(ValidationMessage message) {
    var path = dotted(message.getInstanceLocation().toString());
    if ("additionalProperties".equals(message.getType()) && message.getProperty() != null)
      path = path.isEmpty() ? message.getProperty() : path + "." + message.getProperty();
    return new ConfigError(path, message.getError(), OptionalInt.empty());
  }

  private static String dotted(String location) {
    if (location.equals("$")) return "";
    return location.startsWith("$.") ? location.substring(2) : location;
  }

  private static ProjectConfig config(ObjectNode document) {
    var services = new LinkedHashMap<String, ServiceSettings>();
    document
        .path("services")
        .properties()
        .forEach(
            entry -> {
              var body = ((ObjectNode) entry.getValue()).deepCopy();
              var image = Optional.ofNullable(body.remove("image")).map(JsonNode::asText);
              var port = body.remove("port");
              services.put(
                  entry.getKey(),
                  new ServiceSettings(
                      entry.getKey(),
                      image,
                      port == null ? OptionalInt.empty() : OptionalInt.of(port.asInt()),
                      body));
            });
    return new ProjectConfig(
        document.get("version").asInt(),
        document.get("project").asText(),
        services,
        document.path("persistence").asBoolean(true));
  }
}
