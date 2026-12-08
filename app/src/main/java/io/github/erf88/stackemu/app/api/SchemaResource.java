package io.github.erf88.stackemu.app.api;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.core.config.SchemaAssembler;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

/** The JSON Schema of stackemu.yaml for the modules of this StackEmu. */
@Path("/schema/v1.json")
public class SchemaResource {
  private final JsonNode schema;

  public SchemaResource(ModuleRegistry modules) {
    this.schema = SchemaAssembler.assemble(modules);
  }

  @GET
  @Produces(MediaType.APPLICATION_JSON)
  public JsonNode schema() {
    return schema;
  }
}
