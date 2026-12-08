package io.github.erf88.stackemu.app.api;

import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;
import java.util.LinkedHashMap;
import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.server.ServerExceptionMapper;

/** Every API error as RFC 9457 problem+json; never a stack trace. */
public class ProblemMapper {
  public static final String PROBLEM_JSON = "application/problem+json";
  private static final Logger LOG = Logger.getLogger(ProblemMapper.class);

  @ServerExceptionMapper
  public Response problem(StackEmuProblem problem) {
    return response(problem.status(), problem.kind(), problem.getMessage());
  }

  @ServerExceptionMapper
  public Response web(WebApplicationException e) {
    var status = e.getResponse().getStatus();
    return response(status, kindOf(status), e.getMessage());
  }

  @ServerExceptionMapper
  public Response unexpected(RuntimeException e) {
    LOG.error("unexpected API failure", e);
    return response(500, "failed", "unexpected failure; see the StackEmu log");
  }

  public static Response response(int status, String kind, String detail) {
    var body = new LinkedHashMap<String, Object>();
    body.put("type", "urn:stackemu:problem:" + kind);
    body.put(
        "title",
        Response.Status.fromStatusCode(status) == null
            ? kind
            : Response.Status.fromStatusCode(status).getReasonPhrase());
    body.put("status", status);
    body.put("detail", detail);
    return Response.status(status).type(PROBLEM_JSON).entity(body).build();
  }

  static String kindOf(int status) {
    return switch (status) {
      case 400 -> "invalid";
      case 403 -> "forbidden";
      case 404 -> "not-found";
      case 409 -> "conflict";
      case 415, 501 -> "unsupported";
      case 503 -> "service-unavailable";
      default -> "failed";
    };
  }
}
