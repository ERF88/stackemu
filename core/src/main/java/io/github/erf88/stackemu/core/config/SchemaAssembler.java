package io.github.erf88.stackemu.core.config;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import java.io.IOException;
import java.io.UncheckedIOException;

/** Builds the stackemu.yaml schema from the base schema and each module's part. */
public final class SchemaAssembler {
  private static final ObjectMapper JSON = new ObjectMapper();

  private SchemaAssembler() {}

  public static JsonNode assemble(ModuleRegistry modules) {
    var schema = base();
    var services = (ObjectNode) schema.at("/properties/services/properties");
    for (var module : modules.all()) {
      var part = module.configSchema().deepCopy();
      var properties = ((ObjectNode) part).withObject("properties");
      properties.set(
          "image",
          property(
              "string",
              "Container image to use instead of the tested default.",
              "Imagem de contêiner a usar no lugar da padrão testada."));
      var port =
          property(
              "integer",
              "Host port for the service's main endpoint.",
              "Porta no host para o endpoint principal do serviço.");
      port.put("minimum", 1024).put("maximum", 65535);
      properties.set("port", port);
      services.set(module.descriptor().id(), part);
    }
    return schema;
  }

  private static ObjectNode property(String type, String description, String portuguese) {
    return JSON.createObjectNode()
        .put("type", type)
        .put("description", description)
        .put("x-description-pt-BR", portuguese);
  }

  private static ObjectNode base() {
    try (var in = SchemaAssembler.class.getResourceAsStream("/stackemu-v1.base.json")) {
      return (ObjectNode) JSON.readTree(in);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
