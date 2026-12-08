package io.github.erf88.stackemu.app.api;

import io.github.erf88.stackemu.core.config.SchemaAssembler;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.vertx.core.http.HttpHeaders;
import io.vertx.ext.web.Router;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;

/**
 * Serves the JSON Schema of stackemu.yaml, for the modules of this StackEmu, at /schema/v1.json.
 */
@ApplicationScoped
public class SchemaResource {
  private final String schema;

  public SchemaResource(ModuleRegistry modules) {
    this.schema = SchemaAssembler.assemble(modules).toPrettyString();
  }

  void routes(@Observes Router router) {
    router
        .get("/schema/v1.json")
        .handler(
            context ->
                context
                    .response()
                    .putHeader(HttpHeaders.CONTENT_TYPE, "application/schema+json")
                    .end(schema));
  }
}
