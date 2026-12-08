package io.github.erf88.stackemu.app;

import io.smallrye.config.ConfigMapping;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;

/** StackEmu's own settings, read from STACKEMU_* environment variables. */
@ConfigMapping(prefix = "stackemu")
public interface StackEmuConfig {
  Path projectDir();

  boolean keepServices();

  /** How long shutting down may take in all, covering the wait for an apply and every stop. */
  Duration shutdownTimeout();

  String bindAddress();

  List<String> allowedHosts();
}
