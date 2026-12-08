package io.github.erf88.stackemu.core.orchestration;

/** Docker labels on everything StackEmu creates. */
public final class Labels {
  public static final String PROJECT = "dev.stackemu.project";
  public static final String SERVICE = "dev.stackemu.service";
  public static final String VERSION = "dev.stackemu.version";
  public static final String SPEC_HASH = "dev.stackemu.spec-hash";

  private Labels() {}
}
