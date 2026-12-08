package io.github.erf88.stackemu.runtime.docker;

import java.util.List;
import java.util.Locale;

/** Rules for reading Docker's error messages and image references. */
final class DockerMessages {
  /** Linux engines, then Docker Desktop for Windows (taken port, Hyper-V reserved range). */
  private static final List<String> PORT_IN_USE =
      List.of(
          "port is already allocated",
          "address already in use",
          "ports are not available",
          "only one usage of each socket address");

  private DockerMessages() {}

  /** Whether Docker refused to start a container because a host port is taken. */
  static boolean isPortInUse(String message) {
    var lower = message.toLowerCase(Locale.ROOT);
    return PORT_IN_USE.stream().anyMatch(lower::contains);
  }

  /** The reference to pull: an untagged image means its latest tag, never every tag. */
  static String pullReference(String image) {
    if (image.contains("@")) return image;
    var name = image.substring(image.lastIndexOf('/') + 1);
    return name.contains(":") ? image : image + ":latest";
  }
}
