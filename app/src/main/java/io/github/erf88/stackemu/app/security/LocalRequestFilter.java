package io.github.erf88.stackemu.app.security;

import io.github.erf88.stackemu.app.StackEmuConfig;
import io.github.erf88.stackemu.app.api.ProblemMapper;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import org.jboss.resteasy.reactive.server.ServerRequestFilter;

/**
 * Accepts only requests addressed to a local host name, which defeats DNS rebinding; mutations must
 * be JSON from the console's own origin, which defeats cross-site requests.
 */
public class LocalRequestFilter {
  private static final Set<String> MUTATIONS = Set.of("POST", "PUT", "PATCH", "DELETE");
  private final StackEmuConfig config;

  public LocalRequestFilter(StackEmuConfig config) {
    this.config = config;
  }

  @ServerRequestFilter(preMatching = true)
  public Optional<Response> check(ContainerRequestContext request) {
    var host =
        Optional.ofNullable(request.getHeaderString(HttpHeaders.HOST))
            .orElse(request.getUriInfo().getRequestUri().getRawAuthority());
    if (host == null || !config.allowedHosts().contains(hostName(host)))
      return forbidden("host " + host + " is not allowed; set STACKEMU_ALLOWED_HOSTS to add it");
    if (!MUTATIONS.contains(request.getMethod())) return Optional.empty();
    var type = request.getMediaType();
    if (type == null || !MediaType.APPLICATION_JSON_TYPE.isCompatible(type))
      return Optional.of(ProblemMapper.response(415, "unsupported", "send application/json"));
    var origin = request.getHeaderString("Origin");
    if (origin != null && !origin.equalsIgnoreCase("http://" + host))
      return forbidden("cross-origin requests are not accepted");
    return Optional.empty();
  }

  /** The host without its port; IPv6 literals keep their brackets. */
  static String hostName(String host) {
    var end = host.startsWith("[") ? host.indexOf(']') + 1 : host.indexOf(':');
    return (end > 0 ? host.substring(0, end) : host).toLowerCase(Locale.ROOT);
  }

  private static Optional<Response> forbidden(String detail) {
    return Optional.of(ProblemMapper.response(403, "forbidden", detail));
  }
}
