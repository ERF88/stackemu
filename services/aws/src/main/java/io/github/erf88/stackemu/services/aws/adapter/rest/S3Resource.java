package io.github.erf88.stackemu.services.aws.adapter.rest;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.application.S3Operations;
import io.github.erf88.stackemu.services.aws.domain.Bucket;
import io.github.erf88.stackemu.services.aws.domain.ObjectDetails;
import io.github.erf88.stackemu.services.aws.domain.ObjectListing;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.io.InputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

/** S3 in the AWS console. */
@Path("/v1/services/aws/s3")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "AWS S3")
public class S3Resource {
  private final CurrentAws aws;

  public S3Resource(CurrentAws aws) {
    this.aws = aws;
  }

  public record NewBucket(@Schema(required = true) String name) {}

  @GET
  @Path("buckets")
  public List<Bucket> buckets() {
    return s3().buckets();
  }

  @POST
  @Path("buckets")
  @Consumes(MediaType.APPLICATION_JSON)
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = Bucket.class)))
  public Response createBucket(NewBucket request, UriInfo uri) {
    if (request == null || request.name() == null || request.name().isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, "The bucket name is required");
    }
    var bucket = s3().createBucket(request.name());
    return Response.created(uri.getAbsolutePathBuilder().path(bucket.name()).build())
        .entity(bucket)
        .build();
  }

  @DELETE
  @Path("buckets/{bucket}")
  public void deleteBucket(@PathParam("bucket") String bucket) {
    s3().deleteBucket(bucket);
  }

  @GET
  @Path("buckets/{bucket}/objects")
  public ObjectListing list(
      @PathParam("bucket") String bucket,
      @QueryParam("prefix") @DefaultValue("") String prefix,
      @QueryParam("token") String token) {
    return s3().list(bucket, prefix, token);
  }

  /** Stores the request body as the object; needs {@code Content-Length}, so no chunked upload. */
  @PUT
  @Path("buckets/{bucket}/objects")
  public void put(
      @PathParam("bucket") String bucket,
      @Parameter(required = true) @QueryParam("key") String key,
      @HeaderParam(HttpHeaders.CONTENT_TYPE) String contentType,
      @HeaderParam(HttpHeaders.CONTENT_LENGTH) Long length,
      InputStream body) {
    if (length == null) {
      throw new StackEmuProblem(
          "invalid-request", 400, "Content-Length is required to upload an object");
    }
    s3().put(bucket, requireKey(key), contentType, length, body);
  }

  @GET
  @Path("buckets/{bucket}/objects/metadata")
  public ObjectDetails details(
      @PathParam("bucket") String bucket,
      @Parameter(required = true) @QueryParam("key") String key) {
    return s3().details(bucket, requireKey(key));
  }

  @GET
  @Path("buckets/{bucket}/objects/content")
  @Produces(MediaType.WILDCARD)
  public Response content(
      @PathParam("bucket") String bucket,
      @Parameter(required = true) @QueryParam("key") String key,
      @QueryParam("download") boolean download) {
    return contentResponse(s3().open(bucket, requireKey(key)), key, download);
  }

  @DELETE
  @Path("buckets/{bucket}/objects")
  public void delete(
      @PathParam("bucket") String bucket,
      @Parameter(required = true) @QueryParam("key") String key) {
    s3().delete(bucket, requireKey(key));
  }

  /**
   * The object's bytes with its own content type, sandboxed so that stored HTML or SVG cannot run
   * script in the console's origin.
   */
  static Response contentResponse(
      ResponseInputStream<GetObjectResponse> object, String key, boolean download) {
    var info = object.response();
    var response =
        Response.ok(object)
            .type(mediaType(info.contentType()))
            .header("Content-Security-Policy", "sandbox")
            .header("X-Content-Type-Options", "nosniff");
    if (info.contentLength() != null)
      response.header(HttpHeaders.CONTENT_LENGTH, info.contentLength());
    if (download) {
      response.header(
          HttpHeaders.CONTENT_DISPOSITION,
          "attachment; filename*=UTF-8''" + percentEncode(fileName(key)));
    }
    return response.build();
  }

  /** The stored content type, or raw bytes when there is none or it cannot be parsed. */
  private static MediaType mediaType(String contentType) {
    try {
      return contentType == null
          ? MediaType.APPLICATION_OCTET_STREAM_TYPE
          : MediaType.valueOf(contentType);
    } catch (IllegalArgumentException e) {
      return MediaType.APPLICATION_OCTET_STREAM_TYPE;
    }
  }

  /** The key's last named segment, so "reports/q4/" downloads as "q4". */
  private static String fileName(String key) {
    var segments = key.split("/");
    for (var i = segments.length - 1; i >= 0; i--) if (!segments[i].isEmpty()) return segments[i];
    return "download";
  }

  /** RFC 5987 value encoding: everything outside the unreserved set becomes UTF-8 percent bytes. */
  private static String percentEncode(String text) {
    return URLEncoder.encode(text, StandardCharsets.UTF_8).replace("+", "%20").replace("*", "%2A");
  }

  private static String requireKey(String key) {
    if (key == null || key.isEmpty()) {
      throw new StackEmuProblem("invalid-request", 400, "The key query parameter is required");
    }
    return key;
  }

  private S3Operations s3() {
    return new S3Operations(aws.clients().s3());
  }
}
