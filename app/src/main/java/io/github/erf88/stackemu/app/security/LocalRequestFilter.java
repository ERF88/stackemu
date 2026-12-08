package io.github.erf88.stackemu.app.security;

import io.github.erf88.stackemu.app.StackEmuConfig;
import io.github.erf88.stackemu.app.api.ProblemMapper;
import io.quarkus.vertx.http.runtime.filters.Filters;
import io.vertx.core.http.HttpHeaders;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import java.util.Locale;
import java.util.Set;

/**
 * Runs before every route, the UI included. Accepts only requests addressed to a local host name,
 * which defeats DNS rebinding; mutations must be JSON from the console's own origin, which defeats
 * cross-site requests.
 */
@ApplicationScoped
public class LocalRequestFilter {
  private static final Set<String> MUTATIONS = Set.of("POST", "PUT", "PATCH", "DELETE");
  private final StackEmuConfig config;

  public LocalRequestFilter(StackEmuConfig config) {
    this.config = config;
  }

  void register(@Observes Filters filters) {
    filters.register(this::check, 1000);
  }

  void check(RoutingContext context) {
    var request = context.request();
    var host = request.authority() == null ? null : request.authority().toString();
    if (host == null || !config.allowedHosts().contains(hostName(host))) {
      reject(
          context,
          403,
          "forbidden",
          "host " + host + " is not allowed; set STACKEMU_ALLOWED_HOSTS to add it");
      return;
    }
    if (MUTATIONS.contains(request.method().name())) {
      var type = request.getHeader(HttpHeaders.CONTENT_TYPE);
      if (type == null || !type.toLowerCase(Locale.ROOT).startsWith("application/json")) {
        reject(context, 415, "unsupported", "send application/json");
        return;
      }
      var origin = request.getHeader(HttpHeaders.ORIGIN);
      if (origin != null && !origin.equalsIgnoreCase("http://" + host)) {
        reject(context, 403, "forbidden", "cross-origin requests are not accepted");
        return;
      }
    }
    context.next();
  }

  /** The host without its port; IPv6 literals keep their brackets. */
  static String hostName(String host) {
    var end = host.startsWith("[") ? host.indexOf(']') + 1 : host.indexOf(':');
    return (end > 0 ? host.substring(0, end) : host).toLowerCase(Locale.ROOT);
  }

  private static void reject(RoutingContext context, int status, String kind, String detail) {
    context
        .response()
        .setStatusCode(status)
        .putHeader(HttpHeaders.CONTENT_TYPE, ProblemMapper.PROBLEM_JSON)
        .end(ProblemMapper.json(status, kind, detail));
  }
}
