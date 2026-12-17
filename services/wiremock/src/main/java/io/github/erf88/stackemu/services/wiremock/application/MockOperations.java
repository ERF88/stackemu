package io.github.erf88.stackemu.services.wiremock.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.wiremock.domain.MockSummary;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Mocks (stub mappings) through the admin API. A mapping travels as WireMock's own JSON. */
public final class MockOperations {
  private static final List<String> URL_KINDS =
      List.of("url", "urlPath", "urlPattern", "urlPathPattern");

  private MockOperations() {}

  public static List<MockSummary> list(AdminClient c) {
    var summaries = new ArrayList<MockSummary>();
    c.get("mappings").path("mappings").forEach(m -> summaries.add(summarize(m)));
    summaries.sort(Comparator.comparing(MockOperations::label, String.CASE_INSENSITIVE_ORDER));
    return summaries;
  }

  public static ObjectNode get(AdminClient c, String id) {
    try {
      return (ObjectNode) c.get(path(id));
    } catch (AdminException e) {
      throw notFound(e, id);
    }
  }

  public static ObjectNode create(AdminClient c, ObjectNode mapping) {
    var id = mapping.path("id").asText("");
    if (!id.isEmpty() && exists(c, id)) {
      throw new StackEmuProblem("conflict", 409, "Mock " + id + " already exists");
    }
    var body = mapping.deepCopy().put("persistent", true);
    return (ObjectNode) c.post("mappings", body);
  }

  public static ObjectNode update(AdminClient c, String id, ObjectNode mapping) {
    var body = mapping.deepCopy().put("id", id).put("persistent", true);
    try {
      return (ObjectNode) c.put(path(id), body);
    } catch (AdminException e) {
      throw notFound(e, id);
    }
  }

  public static void delete(AdminClient c, String id) {
    try {
      c.delete(path(id));
    } catch (AdminException e) {
      throw notFound(e, id);
    }
  }

  /** Every mock as WireMock's importable {@code {"mappings": [...]}}, without StackEmu's fields. */
  public static ObjectNode export(AdminClient c) {
    var out = JsonNodeFactory.instance.objectNode();
    var mappings = out.putArray("mappings");
    c.get("mappings").path("mappings").forEach(m -> mappings.add(forExport(m)));
    return out;
  }

  public static MockSummary summarize(JsonNode mapping) {
    var request = mapping.path("request");
    var kind = URL_KINDS.stream().filter(request::has).findFirst().orElse(null);
    var name = mapping.path("name");
    return new MockSummary(
        mapping.path("id").asText(),
        name.isTextual() ? name.asText() : null,
        request.path("method").asText("ANY"),
        kind == null ? "" : request.path(kind).asText(),
        kind == null ? "any" : kind,
        mapping.path("response").path("status").asInt(200),
        mapping.path("metadata").has("stackemu"));
  }

  public static ObjectNode forExport(JsonNode mapping) {
    var out = mapping.deepCopy();
    if (out instanceof ObjectNode copy) {
      copy.remove("uuid");
      copy.remove("persistent");
      if (copy.path("metadata") instanceof ObjectNode metadata) {
        metadata.remove("stackemu");
        if (metadata.isEmpty()) copy.remove("metadata");
      }
      return copy;
    }
    throw new IllegalArgumentException("A mock must be a JSON object");
  }

  private static boolean exists(AdminClient c, String id) {
    try {
      c.get(path(id));
      return true;
    } catch (AdminException e) {
      if (e.status() == 404) return false;
      throw e;
    }
  }

  private static String label(MockSummary m) {
    return m.name() != null ? m.name() : m.method() + " " + m.url();
  }

  private static String path(String id) {
    return "mappings/" + AdminClient.segment(id);
  }

  private static RuntimeException notFound(AdminException e, String id) {
    if (e.status() != 404) return e;
    return new StackEmuProblem("not-found", 404, "Mock " + id + " does not exist");
  }
}
