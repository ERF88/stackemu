package io.github.erf88.stackemu.app;

import io.smallrye.config.ConfigMapping;
import java.nio.file.Path;
import java.util.List;

/** StackEmu's own settings, read from STACKEMU_* environment variables. */
@ConfigMapping(prefix = "stackemu")
public interface StackEmuConfig {
  Path projectDir();

  boolean keepServices();

  String bindAddress();

  List<String> allowedHosts();
}
