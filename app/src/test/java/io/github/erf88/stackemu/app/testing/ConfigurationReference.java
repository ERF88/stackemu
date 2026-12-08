package io.github.erf88.stackemu.app.testing;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Renders the stackemu.yaml schema as the Markdown reference table in docs/<lang>/configuration.md.
 */
public final class ConfigurationReference {
  public static final String START = "<!-- generated:start -->";
  public static final String END = "<!-- generated:end -->";
  private static final Map<String, List<String>> HEADERS =
      Map.of(
          "en", List.of("Field", "Type", "Default", "Description"),
          "pt-BR", List.of("Campo", "Tipo", "Padrão", "Descrição"));

  private ConfigurationReference() {}

  public static String table(JsonNode schema, String descriptionKey, String language) {
    var header = HEADERS.get(language);
    var rows = new ArrayList<String>();
    rows.add("| " + String.join(" | ", header) + " |");
    rows.add("|---|---|---|---|");
    rows(schema, "", descriptionKey, rows);
    return String.join("\n", rows);
  }

  /** The document with the text between the markers replaced by {@code generated}. */
  public static String replaceGenerated(String document, String generated) {
    var text = document.replace("\r\n", "\n");
    var start = text.indexOf(START);
    var end = text.indexOf(END);
    if (start < 0 || end < start) throw new IllegalArgumentException("missing generated markers");
    return text.substring(0, start + START.length())
        + "\n"
        + generated
        + "\n"
        + text.substring(end);
  }

  private static void rows(JsonNode node, String prefix, String descriptionKey, List<String> rows) {
    var required = new ArrayList<String>();
    node.path("required").forEach(name -> required.add(name.asText()));
    node.path("properties")
        .properties()
        .forEach(
            entry -> {
              var path = prefix + entry.getKey();
              var field = entry.getValue();
              rows.add(
                  "| `%s`%s | %s | %s | %s |"
                      .formatted(
                          path,
                          required.contains(entry.getKey()) ? " *" : "",
                          type(field),
                          field.has("default") ? "`" + field.get("default") + "`" : "",
                          field.path(descriptionKey).asText().replace("|", "\\|")));
              rows(field, path + ".", descriptionKey, rows);
            });
  }

  private static String type(JsonNode field) {
    if (field.has("const")) return "`" + field.get("const") + "`";
    if (field.has("enum")) return "one of " + field.get("enum");
    return field.path("type").asText("any");
  }
}
