package io.github.erf88.stackemu.services.wiremock.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.Provisioner;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.wiremock.domain.WireMockSettings;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Imports the declared mappings folder: body files first, then each mapping file with its own
 * import, so a rejected file fails alone. The import overwrites by id, so running it again changes
 * nothing, and the folder wins over edits made since.
 */
public class WireMockProvisioner implements Provisioner {
  private static final ObjectMapper JSON = new ObjectMapper();

  @Override
  public ProvisionReport provision(
      ServiceConnection connection, JsonNode settings, Path projectDir) {
    WireMockSettings declared;
    try {
      declared = JSON.treeToValue(settings, WireMockSettings.class);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    var created = new ArrayList<String>();
    var failed = new ArrayList<String>();
    if (declared.mappings() == null) return new ProvisionReport(created, List.of(), failed);

    var folder = MappingFolder.read(projectDir, declared.mappings());
    if (folder.problem() != null) {
      failed.add(folder.problem());
      return new ProvisionReport(created, List.of(), failed);
    }
    try (var admin = AdminClient.connect(connection.internal().get(WireMockModule.HTTP))) {
      for (var body : folder.bodies()) uploadBody(admin, body, failed);
      for (var file : folder.files()) importFile(admin, file, created, failed);
    }
    return new ProvisionReport(created, List.of(), failed);
  }

  private static void uploadBody(
      AdminClient admin, MappingFolder.BodyFile body, List<String> failed) {
    if (body.error() != null) {
      failed.add("__files/" + body.path() + ": " + body.error());
      return;
    }
    try {
      admin.putBytes("files/" + encoded(body.path()), Files.readAllBytes(body.file()));
    } catch (AdminException e) {
      failed.add("__files/" + body.path() + ": " + e.reason());
    } catch (IOException e) {
      failed.add("__files/" + body.path() + ": " + e.getMessage());
    }
  }

  private static void importFile(
      AdminClient admin,
      MappingFolder.MappingFile file,
      List<String> created,
      List<String> failed) {
    var label = "mappings/" + file.path();
    if (file.error() != null) {
      failed.add(label + ": " + file.error());
      return;
    }
    var request = JSON.createObjectNode();
    request.putArray("mappings").addAll(file.mappings());
    request
        .putObject("importOptions")
        .put("duplicatePolicy", "OVERWRITE")
        .put("deleteAllNotInImport", false);
    try {
      admin.post("mappings/import", request);
      created.add(label);
    } catch (AdminException e) {
      failed.add(label + ": " + e.reason());
    }
  }

  private static String encoded(String path) {
    return Arrays.stream(path.split("/"))
        .map(AdminClient::segment)
        .collect(Collectors.joining("/"));
  }
}
